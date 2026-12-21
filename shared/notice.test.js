import { test } from "node:test";
import assert from "node:assert/strict";
import { MIN_NOTICE_HOURS, startTooSoon } from "./notice.js";
import { daysUntil, todayInZone, zonedDateTimeToUtcMs } from "./dates.js";

const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;

// Pickup 2026-07-10 10:00 in Madrid (CEST, UTC+2) → 08:00Z.
const SUMMER_PICKUP_UTC = Date.UTC(2026, 6, 10, 8, 0);
// Pickup 2026-01-10 10:00 in Madrid (CET, UTC+1) → 09:00Z.
const WINTER_PICKUP_UTC = Date.UTC(2026, 0, 10, 9, 0);

test("notice constant is 24 hours", () => {
  assert.equal(MIN_NOTICE_HOURS, 24);
});

test("exactly 24h before pickup is allowed, one minute less is not", () => {
  // Summer pickup (CEST): now exactly 24h before → allowed.
  assert.equal(startTooSoon("2026-07-10", "10:00", SUMMER_PICKUP_UTC - DAY_MS), false);
  // One minute closer → too soon.
  assert.equal(startTooSoon("2026-07-10", "10:00", SUMMER_PICKUP_UTC - DAY_MS + MINUTE_MS), true);

  // Winter pickup (CET): same boundary.
  assert.equal(startTooSoon("2026-01-10", "10:00", WINTER_PICKUP_UTC - DAY_MS), false);
  assert.equal(startTooSoon("2026-01-10", "10:00", WINTER_PICKUP_UTC - DAY_MS + MINUTE_MS), true);
});

test("Madrid offsets: UTC+1 in winter, UTC+2 in summer", () => {
  assert.equal(zonedDateTimeToUtcMs("2027-01-15", "10:00"), Date.UTC(2027, 0, 15, 9, 0)); // CET
  assert.equal(zonedDateTimeToUtcMs("2027-07-15", "10:00"), Date.UTC(2027, 6, 15, 8, 0)); // CEST
});

test("DST transition days 2027-03-28 and 2027-10-31", () => {
  // Spring forward: 02:00 CET jumps to 03:00 CEST at 01:00Z.
  // 00:30 local is still CET (UTC+1) → previous day 23:30Z.
  assert.equal(zonedDateTimeToUtcMs("2027-03-28", "00:30"), Date.UTC(2027, 2, 27, 23, 30));
  // 01:30 local is still CET; only the second offset pass gets this one right.
  assert.equal(zonedDateTimeToUtcMs("2027-03-28", "01:30"), Date.UTC(2027, 2, 28, 0, 30));
  // 10:00 local is CEST (UTC+2) after the jump.
  assert.equal(zonedDateTimeToUtcMs("2027-03-28", "10:00"), Date.UTC(2027, 2, 28, 8, 0));

  // Fall back: 03:00 CEST drops to 02:00 CET at 01:00Z.
  // 00:30 local is CEST (UTC+2) before the jump → previous day 22:30Z.
  assert.equal(zonedDateTimeToUtcMs("2027-10-31", "00:30"), Date.UTC(2027, 9, 30, 22, 30));
  // 10:00 local is CET (UTC+1) after the jump.
  assert.equal(zonedDateTimeToUtcMs("2027-10-31", "10:00"), Date.UTC(2027, 9, 31, 9, 0));
  // 02:30 local happens twice that day; the resolver settles on the CET (winter) one.
  assert.equal(zonedDateTimeToUtcMs("2027-10-31", "02:30"), Date.UTC(2027, 9, 31, 1, 30));
});

test("todayInZone flips at Madrid midnight, not UTC midnight", () => {
  // 23:30 CEST on Oct 7 → still Oct 7.
  assert.equal(todayInZone(Date.UTC(2026, 9, 7, 21, 30)), "2026-10-07");
  // 00:00 CEST on Oct 8 exactly.
  assert.equal(todayInZone(Date.UTC(2026, 9, 7, 22, 0)), "2026-10-08");
  // 23:59 CET on Jan 15 → still Jan 15.
  assert.equal(todayInZone(Date.UTC(2026, 0, 15, 22, 59)), "2026-01-15");
  // 00:00 CET on Jan 16 exactly.
  assert.equal(todayInZone(Date.UTC(2026, 0, 15, 23, 0)), "2026-01-16");
});

test("daysUntil counts Madrid calendar days", () => {
  // "Now": 2026-10-07 12:00 CEST (10:00Z).
  const NOW = Date.UTC(2026, 9, 7, 10, 0);
  assert.equal(daysUntil("2026-10-07", NOW), 0);
  assert.equal(daysUntil("2026-11-16", NOW), 40);

  // 23:30Z on Oct 7 is already Oct 8 in Madrid → tomorrow is 0 days away.
  assert.equal(daysUntil("2026-10-08", Date.UTC(2026, 9, 7, 23, 30)), 0);

  // Past date → negative.
  assert.equal(daysUntil("2027-01-01", Date.UTC(2027, 0, 15, 12, 0)), -14);

  // Spring-forward day: 23:00Z on Mar 28 is already Mar 29 in Madrid (CEST).
  assert.equal(daysUntil("2027-03-29", Date.UTC(2027, 2, 28, 23, 0)), 0);
});