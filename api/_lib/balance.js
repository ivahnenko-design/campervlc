// Card payment of what is left on a site booking. The link in the email or chat never
// expires: each opening makes a fresh Stripe page for the balance of that moment.
import { createHmac, timingSafeEqual } from "node:crypto";
import { amountPaidOf, balanceDueOf, hasOpenPendingChange, paymentsOf } from "../../shared/booking-changes.js";
import { refundLockedByOther } from "./manage.js";
import { StoreConflictError } from "./store.js";

const HALF_HOUR = 30 * 60_000;
const cents = (n) => Math.round(n * 100);
const euros = (c) => Math.round(c) / 100;

const sign = (booking, secret) =>
  createHmac("sha256", secret).update(`pay:${booking.id}:${booking.bookingRef}`).digest("base64url").slice(0, 32);

export function payUrl(booking, { secret, siteUrl }) {
  if (!secret || !booking?.bookingRef) return null;
  return `${siteUrl()}/api/manage-booking-change?pay=${encodeURIComponent(`${booking.bookingRef}.${sign(booking, secret)}`)}`;
}

/** What the guest may pay by card now. A change being paid already includes the balance. */
export function payableNow(booking, nowMs) {
  if (booking.status === "cancelled" || hasOpenPendingChange(booking, nowMs) || refundLockedByOther(booking, null, nowMs)) return 0;
  return balanceDueOf(booking);
}

/** GET ?pay=<reference>.<signature>: to Stripe, or to "my booking" when nothing is due. */
export function createPayHandler({ store, stripe, tokenSecret, siteUrl, now }) {
  return async function pay(req, res) {
    res.setHeader?.("Cache-Control", "no-store");
    const [ref, given = ""] = String(req.query?.pay || "").split(".");
    const page = `${siteUrl()}/manage-booking`;
    const booking = tokenSecret && ref ? (await store.listBookings()).find((b) => b.bookingRef === ref) : null;
    const want = booking ? sign(booking, tokenSecret) : "";
    if (!want || given.length !== want.length || !timingSafeEqual(Buffer.from(given), Buffer.from(want)))
      return res.redirect(303, page);
    const back = `${page}?ref=${encodeURIComponent(ref)}`;
    const nowMs = now();
    const amount = payableNow(booking, nowMs);
    if (!(amount > 0)) return res.redirect(303, back);
    // Opened twice (or by a link preview) within half an hour: the same Stripe page.
    const slot = Math.floor(nowMs / HALF_HOUR);
    try {
      const session = await stripe.checkout.sessions.create(
        {
          payment_method_types: ["card"],
          mode: "payment",
          customer_email: booking.guestEmail,
          expires_at: Math.floor(((slot + 2) * HALF_HOUR + 60_000) / 1000), // Stripe needs 30 min or more
          line_items: [
            {
              price_data: {
                currency: "eur",
                product_data: {
                  name: `Camper Retreat VLC: balance of booking ${booking.bookingRef}`,
                  description: `${booking.startDate} → ${booking.endDate}`,
                },
                unit_amount: cents(amount),
              },
              quantity: 1,
            },
          ],
          success_url: `${back}&change=paid`,
          cancel_url: back,
          metadata: { kind: "booking_balance", bookingId: booking.id, bookingRef: booking.bookingRef },
        },
        { idempotencyKey: `booking-balance-${booking.id}-${cents(amount)}-${paymentsOf(booking).length}-${booking.startDate}-${booking.endDate}-${slot}` },
      );
      return res.redirect(303, session.url);
    } catch (err) {
      console.error("balance checkout failed for", booking.bookingRef, "-", err.message);
      return res.redirect(303, back);
    }
  };
}

/**
 * Webhook side. The payment is recorded up to what is still due; anything above it
 * (paid in cash meanwhile, booking cancelled) goes back to the card. Throws when it
 * must be tried again: Stripe repeats the event.
 */
export async function completeBalancePayment(session, { store, stripe, sendEmails, sendOwnerAlert, now }) {
  const { bookingId } = session.metadata || {};
  const pi = session.payment_intent;
  if (session.payment_status && session.payment_status !== "paid") return { status: "not_paid" };
  let booking;
  let entry;
  let fresh = false;
  for (let round = 0; ; round += 1) {
    const found = await store.getBooking(bookingId);
    if (!found) {
      await sendOwnerAlert?.(`Пришла доплата ${euros(session.amount_total)} € (${pi}), но брони для нее нет. Проверьте в Stripe.`);
      return { status: "unknown_booking" };
    }
    booking = found.booking;
    entry = (booking.payments || []).find((p) => p.paymentIntentId === pi);
    if (entry) break;
    if (refundLockedByOther(booking, null, now())) throw new Error("a refund is in progress, try again");
    const applied = Math.min(session.amount_total, cents(payableNow(booking, now())));
    let original = paymentsOf(booking);
    if (!original.length && booking.stripeSessionId && amountPaidOf(booking) > 0) {
      // Very old bookings may lack paymentIntentId: without it the first payment would be lost to refunds.
      const first = await stripe.checkout.sessions.retrieve(booking.stripeSessionId);
      original = [{ paymentIntentId: first.payment_intent, amount: amountPaidOf(booking), changeId: null }];
    }
    entry = { paymentIntentId: pi, amount: euros(applied), changeId: null, kind: "balance", at: new Date(now()).toISOString(), excess: euros(session.amount_total - applied) };
    const paid = euros(cents(amountPaidOf(booking)) + applied);
    const next = {
      ...booking,
      payments: [...original, entry],
      amountPaid: paid,
      depositAmount: paid, // the cancellation flow counts from it
      remainingAmount: euros(cents(booking.remainingAmount || 0) - applied),
      updatedAt: entry.at,
    };
    try {
      await store.saveBooking(next, { etag: found.etag });
      booking = next;
      fresh = true;
      break;
    } catch (err) {
      if (!(err instanceof StoreConflictError) || round >= 4) throw err;
    }
  }
  if (entry.excess > 0 && !entry.excessRefundId) {
    const refund = await stripe.refunds.create(
      { payment_intent: pi, amount: cents(entry.excess), metadata: { bookingRef: booking.bookingRef, bookingId, reason: "balance_excess" } },
      { idempotencyKey: `booking-balance-${session.id}-excess` },
    );
    for (let round = 0; ; round += 1) {
      const found = await store.getBooking(bookingId);
      const payments = found.booking.payments.map((p) => (p.paymentIntentId === pi ? { ...p, excessRefundId: refund.id } : p));
      try {
        await store.saveBooking({ ...found.booking, payments }, { etag: found.etag });
        break;
      } catch (err) {
        if (!(err instanceof StoreConflictError) || round >= 4) throw err;
      }
    }
  }
  if (!fresh) return { status: "duplicate" };
  await sendEmails(booking, entry);
  return { status: "applied", booking };
}
