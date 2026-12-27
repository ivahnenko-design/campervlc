// «Автодом вернулся раньше»: the owner's mark on a started booking with a signed contract.
// Only the calendar changes (lastTakenDay): dates, contract, money and emails stay as they are.
import { occupiedDays, occupiedDaysOf } from "../../shared/booking-changes.js";
import { todayInZone } from "../../shared/dates.js";
import { vehicleOf } from "../../shared/vehicles.js";
import { pendingChangeDays } from "./availability.js";
import { contractOfBooking } from "./booking-contract.js";
import { ContractError } from "./contracts.js";
import { refundLockedByOther } from "./manage.js";
import { StoreConflictError } from "./store.js";

const isDay = (v) => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};

/** By the booking number; a contract entered by hand has none: same e-mail and start, as in the admin. */
const contractFor = (booking, list) =>
  contractOfBooking(booking, list) ||
  list.find(
    (c) =>
      c.status !== "cancelled" &&
      vehicleOf(c) === vehicleOf(booking) &&
      !!booking.guestEmail &&
      String(c.email || "").toLowerCase() === booking.guestEmail.toLowerCase() &&
      c.startDate === booking.startDate,
  );

/**
 * Sets (`returnedOn` "YYYY-MM-DD") or removes (null) the mark.
 * @returns { booking, stillClosed, calendarOk } saved, or { dates } taken by somebody else:
 * nothing is written then. `stillClosed` = freed days that Yescapa (it may echo this very
 * booking back) or a day closed by hand still keeps from being sold.
 */
export async function markReturned(
  { bookingId, returnedOn, by },
  { bookings, contracts, listBookings, loadBlocked, heldDays, nowMs },
) {
  const found = await bookings.getBooking(bookingId);
  if (!found) throw new ContractError("not_found", "Not found", 404);
  const { booking, etag } = found;
  const today = todayInZone(nowMs);
  // Asked after the mark is saved, so a calendar that can not be read is only reported.
  const closedAfter = async (marked) => {
    const own = new Set(occupiedDaysOf(marked));
    const freed = occupiedDays(marked.startDate, marked.endDate).filter(
      (d) => !own.has(d) && d >= today,
    );
    if (!freed.length) return { stillClosed: [], calendarOk: true };
    try {
      const { dates, yescapaOk } = await loadBlocked({
        bookings: await listBookings(),
        exceptBookingId: marked.id,
        vehicleId: vehicleOf(marked),
      });
      return { stillClosed: freed.filter((d) => dates.has(d)), calendarOk: yescapaOk };
    } catch (err) {
      console.error("early return: the calendar could not be read -", err.message);
      return { stillClosed: [], calendarOk: false };
    }
  };
  if (booking.status === "cancelled")
    throw new ContractError("booking_cancelled", "The booking is cancelled", 409);
  if (booking.startDate > today)
    throw new ContractError("not_started", "The rental has not started", 409);
  if (contractFor(booking, await contracts.list())?.status !== "signed") {
    throw new ContractError("not_signed", "The contract is not signed", 409);
  }
  if (
    returnedOn !== null &&
    !(
      isDay(returnedOn) &&
      returnedOn >= booking.startDate &&
      returnedOn < booking.endDate &&
      returnedOn <= today
    )
  ) {
    throw new ContractError("return_date", "Wrong return day", 400);
  }
  if ((booking.returnedOn || null) === returnedOn)
    return { booking, ...(await closedAfter(booking)) };
  if (refundLockedByOther(booking, null, nowMs))
    throw new ContractError("busy", "A refund is in progress", 409);

  const next = {
    ...booking,
    returnedOn,
    returnedOnSetAt: new Date(nowMs).toISOString(),
    returnedOnBy: by,
  };
  // Days taken back must still be free: the same checks as for a new booking.
  const held = new Set(occupiedDaysOf(booking));
  const added = occupiedDaysOf(next).filter((d) => !held.has(d));
  if (added.length) {
    const vehicleId = vehicleOf(booking);
    const all = await listBookings({ strict: true });
    const { dates, yescapaOk } = await loadBlocked({
      bookings: all,
      exceptBookingId: booking.id,
      vehicleId,
    });
    for (const day of pendingChangeDays(
      all.filter((b) => b.id !== booking.id),
      vehicleId,
      nowMs,
    ))
      dates.add(day);
    for (const day of await heldDays(vehicleId)) dates.add(day);
    const clash = added.filter((d) => dates.has(d));
    if (clash.length) return { dates: clash };
    // A calendar that can not be read is not a free one.
    if (!yescapaOk)
      throw new ContractError("availability_unavailable", "The calendar can not be checked", 503);
  }
  try {
    await bookings.saveBooking(next, { etag });
  } catch (err) {
    if (err instanceof StoreConflictError)
      throw new ContractError("conflict", "The booking changed, try again", 409);
    throw err;
  }
  return { booking: next, ...(await closedAfter(next)) };
}
