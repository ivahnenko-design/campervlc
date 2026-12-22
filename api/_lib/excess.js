// Part of a card payment that was not due any more: it goes back to the card, once.
import { StoreConflictError } from "./store.js";

/**
 * The payment `pi` of the booking carries `excess` (euros). Returns true when the refund
 * was made now, false when there was nothing to do. Throws: Stripe repeats the event.
 */
export async function refundExcess(bookingId, pi, { store, stripe, key }) {
  const entryOf = (booking) => (booking.payments || []).find((p) => p.paymentIntentId === pi);
  const first = await store.getBooking(bookingId);
  const entry = first && entryOf(first.booking);
  if (!(entry?.excess > 0) || entry.excessRefundId) return false;
  const refund = await stripe.refunds.create(
    { payment_intent: pi, amount: Math.round(entry.excess * 100), metadata: { bookingRef: first.booking.bookingRef, bookingId, reason: "excess" } },
    { idempotencyKey: key },
  );
  for (let round = 0; ; round += 1) {
    const found = await store.getBooking(bookingId);
    const payments = found.booking.payments.map((p) => (p.paymentIntentId === pi ? { ...p, excessRefundId: refund.id } : p));
    try {
      await store.saveBooking({ ...found.booking, payments }, { etag: found.etag });
      return true;
    } catch (err) {
      if (!(err instanceof StoreConflictError) || round >= 4) throw err;
    }
  }
}
