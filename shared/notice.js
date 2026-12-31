// Minimum notice for a new booking: the pickup must be at least this many
// hours away (Madrid time). Used by the calendar and by api/create-checkout.js.
import { hoursUntil } from "./dates.js";
import { TIME_OPTIONS } from "./pricing.js";

export const MIN_NOTICE_HOURS = 24;

// One-off opening (owner, 2026-12-31): this camper can be taken from 20:00 today or on
// 1 January without the 24 hours. It ends by itself; afterwards RUSH can be deleted.
const RUSH = { vehicleId: "vlc-yearling", from: "2026-12-31T20:00", to: "2027-01-01T20:00", minHours: 0.5 };

const inRush = (startIso, pickupTime, vehicleId) => {
  const at = `${startIso}T${pickupTime}`;
  return vehicleId === RUSH.vehicleId && at >= RUSH.from && at <= RUSH.to;
};

/** True when a pickup on `startIso` at `pickupTime` is closer than the notice allows. */
export function startTooSoon(startIso, pickupTime, nowMs = Date.now(), vehicleId = undefined) {
  const min = inRush(startIso, pickupTime, vehicleId) ? RUSH.minHours : MIN_NOTICE_HOURS;
  return hoursUntil(startIso, pickupTime, nowMs) < min;
}

/** Pickup time for a trip that starts on `startIso`: the chosen one, in the one-off opening the first that works, or null. */
export function pickupTimeFor(startIso, chosen, vehicleId, nowMs = Date.now()) {
  if (!startTooSoon(startIso, chosen, nowMs, vehicleId)) return chosen;
  return TIME_OPTIONS.find((time) => inRush(startIso, time, vehicleId) && !startTooSoon(startIso, time, nowMs, vehicleId)) ?? null;
}

/** True while the camper can still be taken without the usual notice. */
export function rushOpen(vehicleId, nowMs = Date.now()) {
  const [day, time] = RUSH.to.split("T");
  return vehicleId === RUSH.vehicleId && hoursUntil(day, time, nowMs) >= RUSH.minHours;
}
