// The contract of a site booking follows the booking: dates, times, price and extras.
import { pickupTimeOf, returnTimeOf } from "../../shared/booking-changes.js";
import { EXTRA_LABELS } from "../../shared/acta.js";
import { LINK_TTL_MS } from "./contracts.js";
import { bookingOfContract } from "./staff.js";

const FIELDS = ["startDate", "endDate", "pickupTime", "returnTime", "priceTotal", "extras"];
const DATE_FIELDS = FIELDS.slice(0, 4);

/** Signed by the guest (or by both): the text can not change any more. */
export const contractLocked = (contract) => ["guest_signed", "signed"].includes(contract?.status);

/** The live contract of this booking, if any. */
export const contractOfBooking = (booking, contracts) =>
  contracts.find((c) => c.status !== "cancelled" && bookingOfContract(c, [booking])) || null;

/** The contract with the booking's data; the same object when nothing differs. */
export function followBooking(contract, booking, { now = Date.now(), by = "" } = {}) {
  if (contract.source !== "web" || contractLocked(contract)) return contract;
  const want = {
    startDate: booking.startDate,
    endDate: booking.endDate,
    pickupTime: pickupTimeOf(booking),
    returnTime: returnTimeOf(booking),
    priceTotal: Number.isFinite(booking.totalWithIva) ? booking.totalWithIva : contract.priceTotal,
    extras: (booking.extraIds || []).filter((id) => id in EXTRA_LABELS),
  };
  const same = (k) => JSON.stringify(contract[k] ?? null) === JSON.stringify(want[k] ?? null);
  if (FIELDS.every(same)) return contract;
  const moved = !DATE_FIELDS.every(same);
  return {
    ...contract,
    ...want,
    ...(moved ? { expiresAt: Math.max(contract.expiresAt || 0, now + LINK_TTL_MS) } : {}),
    audit: [...(contract.audit || []), { t: now, ev: moved ? "booking_moved" : "booking_changed", ...(by ? { by } : {}) }],
  };
}

/**
 * After a booking change. A contract already checked by staff goes back to "check the
 * data": the licence and document dates were checked against the old trip.
 * @returns "none" | "same" | "updated" | "signed"
 */
export async function syncContract(booking, { store, cancelAlert = async () => {}, now = Date.now(), by = "" }) {
  const listed = contractOfBooking(booking, await store.list());
  if (!listed) return "none";
  for (let round = 0; ; round += 1) {
    const found = await store.get(listed.id);
    if (!found) return "none";
    if (contractLocked(found.contract)) return "signed";
    let next = followBooking(found.contract, booking, { now, by });
    if (next === found.contract) return "same";
    if (next.status === "verified") next = { ...next, status: "submitted", kiosk: null, otp: null };
    try {
      await store.save(next, { etag: found.etag });
    } catch (err) {
      if (round >= 4 || !/precondition|conflict/i.test(`${err?.name} ${err?.constructor?.name} ${err?.message}`)) throw err;
      continue;
    }
    if (next.audit.at(-1).ev === "booking_moved") await cancelAlert(found.contract).catch(() => {});
    return "updated";
  }
}
