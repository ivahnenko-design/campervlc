// Card money that was not due any more goes back to the card, each part once.
import { StoreConflictError } from "./store.js";

/**
 * Makes the refunds in `booking.excessRefunds` caused by the payment `cause` and still
 * without a refundId. Returns true when any was made now. Throws: Stripe repeats the event.
 */
export async function refundExcess(bookingId, cause, { store, stripe }) {
  const found = await store.getBooking(bookingId);
  const waiting = (found?.booking.excessRefunds || []).filter((r) => r.cause === cause && !r.refundId);
  for (const part of waiting) {
    const refund = await stripe.refunds.create(
      { payment_intent: part.paymentIntentId, amount: Math.round(part.amount * 100), metadata: { bookingRef: found.booking.bookingRef, bookingId, reason: "excess" } },
      { idempotencyKey: `excess-${cause}-${part.paymentIntentId}` },
    );
    await markRefunded(store, bookingId, part, refund.id);
  }
  return waiting.length > 0;
}

async function markRefunded(store, bookingId, part, refundId) {
  for (let round = 0; ; round += 1) {
    const { booking, etag } = await store.getBooking(bookingId);
    const excessRefunds = booking.excessRefunds.map((r) =>
      r.cause === part.cause && r.paymentIntentId === part.paymentIntentId ? { ...r, refundId } : r,
    );
    try {
      return await store.saveBooking({ ...booking, excessRefunds }, { etag });
    } catch (err) {
      if (!(err instanceof StoreConflictError) || round >= 4) throw err;
    }
  }
}
