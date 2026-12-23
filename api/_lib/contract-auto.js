// Automatic side of the contract flow:
//  - a site booking paid through Stripe gets its contract and signing link
//    right away (no admin step);
//  - a daily job reminds guests who have not signed yet (7, 2 and 1 days before
//    pickup) and tells the owner which pickups in the next 2 days are unsigned.
import { createContract, reissueToken, LANGS } from "./contracts.js";
import { vehicleOf } from "../../shared/vehicles.js";

const DAY = 86_400_000;

/** Today's date in Valencia, as YYYY-MM-DD. */
export function madridToday(nowMs = Date.now()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date(nowMs));
}

/** "2026-12-04" + "14:00" in Madrid -> ms (UTC). */
export function madridInstant(date, time = "00:00") {
  const guess = Date.parse(`${date}T${time || "00:00"}:00Z`);
  // Offset of Madrid at that moment (+1 h winter, +2 h summer).
  const wall = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(guess));
  const g = Object.fromEntries(wall.map((x) => [x.type, x.value]));
  const asUtc = Date.parse(`${g.year}-${g.month}-${g.day}T${g.hour}:${g.minute}:00Z`);
  return guess - (asUtc - guess);
}

/** Whole days from `today` to `date` (both YYYY-MM-DD). */
export function daysBetween(today, date) {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY);
}

export function contractInputFromBooking(booking) {
  return {
    guestName: [booking.guestFirstName, booking.guestLastName].filter(Boolean).join(" "),
    guestSurname: booking.guestLastName || "",
    email: booking.guestEmail,
    phone: booking.guestPhone || "",
    startDate: booking.startDate,
    endDate: booking.endDate,
    pickupTime: booking.pickupTime || undefined,
    returnTime: booking.returnTime || undefined,
    source: "web",
    language: LANGS.includes(booking.language) ? booking.language : "es",
    priceTotal: Number.isFinite(booking.totalWithIva) ? booking.totalWithIva : null,
    bookingRef: booking.bookingRef || "",
    vehicleId: vehicleOf(booking),
    extras: booking.extraIds || [],
  };
}

/**
 * Creates and sends the contract of a new site booking, unless one already
 * exists for the same booking reference (e.g. the owner made it by hand).
 * Returns { id, created } or { skipped: reason }.
 */
export async function autoCreateContract(booking, { store, provider, now = Date.now() }) {
  if (!booking?.bookingRef || !booking.guestEmail) return { skipped: "no_ref_or_email" };
  const ref = booking.bookingRef.trim().toUpperCase();
  const existing = (await store.list()).find(
    (c) => c.status !== "cancelled" && String(c.bookingRef || "").trim().toUpperCase() === ref,
  );
  if (existing) return { skipped: "exists", id: existing.id };
  const { contract, token } = createContract(contractInputFromBooking(booking), { now, provider: provider.name, others: await store.list() });
  const withNote = { ...contract, audit: [...contract.audit, { t: now, ev: "auto_from_booking" }] };
  await store.save(withNote);
  await provider.invite(withNote, token);
  return { id: withNote.id, created: true };
}

export const REMINDER_DAYS = [7, 2, 1];

/**
 * Daily: a new link + reminder for unfilled contracts whose pickup is exactly
 * 7, 2 or 1 days away, and one owner email listing unsigned pickups within 2 days.
 */
const HOUR = 3_600_000;

/** The history since the dates last changed: reminders of the old dates do not count. */
const sinceMoved = (c) => (c.audit || []).slice((c.audit || []).findLastIndex((a) => a.ev === "booking_moved") + 1);

export async function runContractReminders({ store, provider, sendOwner, schedulePickupAlert = null, nowMs = Date.now() }) {
  const today = madridToday(nowMs);
  const pending = (await store.list()).filter((c) => c.status === "pending");
  const reminded = [];
  const soon = [];
  for (const c of pending) {
    const days = daysBetween(today, c.startDate);
    if (days >= 0 && days <= 2) soon.push({ ...c, days });
    if (!REMINDER_DAYS.includes(days)) continue;
    if (sinceMoved(c).some((a) => a.ev === `reminder_${days}`)) continue;
    const found = await store.get(c.id);
    if (!found || found.contract.status !== "pending") continue;
    const { contract, token } = reissueToken(found.contract, { now: nowMs });
    const marked = { ...contract, audit: [...contract.audit, { t: nowMs, ev: `reminder_${days}` }] };
    await store.save(marked, { etag: found.etag });
    try {
      await provider.invite(marked, token, { reminder: true });
      reminded.push(c.id);
    } catch (err) {
      console.error("contract reminder failed for", c.id, "-", err.message);
    }
  }
  if (soon.length && sendOwner) {
    await sendOwner(soon.sort((a, b) => (a.startDate < b.startDate ? -1 : 1)));
  }
  // One hour before pickup, the owner gets the link to start the paperwork on the
  // phone, unless the guest sends the data first (the scheduled email is cancelled
  // then, see cancelPickupAlert). Resend schedules up to 72 h ahead.
  const alerts = [];
  if (schedulePickupAlert) {
    for (const c of soon) {
      if (sinceMoved(c).some((a) => a.ev === "pickup_alert")) continue;
      const at = madridInstant(c.startDate, c.pickupTime) - HOUR;
      if (at < nowMs + 5 * 60_000 || at > nowMs + 70 * HOUR) continue;
      try {
        const id = await schedulePickupAlert(c, new Date(at).toISOString());
        const found = await store.get(c.id);
        if (!found) continue;
        await store.save({ ...found.contract, audit: [...found.contract.audit, { t: nowMs, ev: "pickup_alert", id: id || null, at }] }, { etag: found.etag });
        alerts.push(c.id);
      } catch (err) {
        console.error("pickup alert failed for", c.id, "-", err.message);
      }
    }
  }
  return { today, pending: pending.length, reminded, unsignedSoon: soon.map((c) => c.id), pickupAlerts: alerts };
}
