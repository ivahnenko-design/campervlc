// Money of a site booking received outside Stripe (cash, card terminal, transfer,
// Bizum), marked by staff. Kept apart from amountPaid/payments on purpose: refunds
// to the card are computed from those and must never include cash.
import { balanceDueOf } from "../../shared/booking-changes.js";
import { ContractError } from "./contracts.js";
import { refundLockedByOther } from "./manage.js";
import { StoreConflictError } from "./store.js";

export const RECEIVED_METHODS = ["cash", "card", "transfer", "bizum"];

export function cleanReceived(body) {
  const id = String(body.paymentId ?? "");
  const amount = Number(body.amount);
  const note = String(body.note ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);
  if (!/^[\w-]{16,64}$/.test(id))
    throw new ContractError("bad_payment_id", "paymentId is required");
  if (!(amount > 0) || Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-6)
    throw new ContractError("bad_amount", "Wrong amount");
  if (!RECEIVED_METHODS.includes(body.method))
    throw new ContractError("bad_method", "Unknown method");
  return { id, amount: Math.round(amount * 100) / 100, method: body.method, note };
}

/**
 * The booking with one more entry; the same request twice changes nothing (returns
 * the same object). The same id with other content is a correction typed after a
 * lost answer: it must not look saved.
 */
export function addReceived(booking, entry, { by, now }) {
  const list = booking.received || [];
  const saved = list.find((r) => r.id === entry.id);
  if (saved) {
    if (["amount", "method", "note"].every((k) => saved[k] === entry[k])) return booking;
    throw new ContractError("already_saved", "Already saved with other details", 409);
  }
  if (booking.status === "cancelled")
    throw new ContractError("booking_cancelled", "The booking is cancelled", 409);
  if (entry.amount > balanceDueOf(booking))
    throw new ContractError("too_much", "More than the balance due", 409);
  return { ...booking, received: [...list, { ...entry, at: new Date(now).toISOString(), by }] };
}

/** A wrong entry is crossed out, never deleted. */
export function voidReceived(booking, id, { by, now }) {
  const list = booking.received || [];
  const entry = list.find((r) => r.id === id);
  if (!entry) throw new ContractError("not_found", "No such entry", 404);
  if (entry.voidedAt) return booking;
  return {
    ...booking,
    received: list.map((r) =>
      r.id === id ? { ...r, voidedAt: new Date(now).toISOString(), voidedBy: by } : r,
    ),
  };
}

/** Applies `change` to the latest version; a conflicting save is read and tried again. */
export async function updateBooking(store, id, change, nowMs = Date.now()) {
  for (let round = 0; ; round += 1) {
    const found = await store.getBooking(id);
    if (!found) throw new ContractError("not_found", "Not found", 404);
    // A cancellation or refund in progress ends with an unguarded write of its own
    // copy: anything saved meanwhile would be lost.
    if (refundLockedByOther(found.booking, null, nowMs)) throw new ContractError("busy", "A refund is in progress", 409);
    const next = change(found.booking);
    if (next === found.booking) return next;
    try {
      await store.saveBooking(next, { etag: found.etag });
      return next;
    } catch (err) {
      if (!(err instanceof StoreConflictError)) throw err;
      if (round >= 4) throw new ContractError("conflict", "The booking changed, try again", 409);
    }
  }
}
