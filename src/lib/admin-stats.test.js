import { test } from "node:test";
import assert from "node:assert/strict";
import { buildOrders } from "./admin-orders.ts";
import { count, gapsOf, periodRange, shiftPeriod, statsOf } from "./admin-stats.ts";

const A = "vlc-yearling";
const B = "alc-partner";
const order = (key, start, end, o = {}) => ({
  key, start, end, name: key, vehicleId: A, source: "yescapa", cancelled: false,
  row: { id: key, bookingRef: "", language: "es", createdAt: Date.parse("2027-01-01T10:00:00Z") }, booking: null, ...o,
});
const web = (id, start, end, o = {}, b = {}) =>
  order(`b:${id}`, start, end, { source: "web", row: null, booking: { id, bookingRef: `CR-${id}`, remainingAmount: 0, extraIds: ["cleaning_fee", "pet"], createdAt: "2027-07-28T10:00:00Z", language: "de", ...b }, ...o });
const paid = (rentalKey, amount, o = {}) => ({ id: rentalKey + amount, kind: "in", rentalKey, amount, date: "2027-01-01", name: "", what: "", via: "", vehicleId: A, orderKey: null, ...o });
const run = (o) => ({ orders: [], blocks: [], moves: [], vehicleIds: [A], period: "2027", today: "2027-12-31", ...o });

test("periods: year and month, over the new year, leap February", () => {
  assert.deepEqual(periodRange("2027"), ["2027-01-01", "2028-01-01"]);
  assert.deepEqual(periodRange("2028-02"), ["2028-02-01", "2028-03-01"]);
  assert.equal(shiftPeriod("2027-01", -1), "2026-12");
  assert.equal(shiftPeriod("2027-12", 1), "2028-01");
  assert.equal(shiftPeriod("2027", 1), "2028");
});

test("a rental over two months: nights and money go to the month they belong to", () => {
  const base = { orders: [order("old", "2027-01-01", "2027-01-03"), order("x", "2027-07-29", "2027-08-03")], moves: [paid("x", 500)] };
  const july = statsOf(run({ ...base, period: "2027-07" }));
  const august = statsOf(run({ ...base, period: "2027-08" }));
  assert.deepEqual([july.nights, july.money, july.rentals, july.avgNights], [3, 300, 1, 5]);
  assert.deepEqual([august.nights, august.money, august.rentals, august.avgNights], [2, 200, 0, null]);
  assert.equal(august.pct, 6); // 2 of 31
  assert.equal(august.sources[0].rentals, 0);
});

test("clock changes do not lose a night", () => {
  assert.equal(statsOf(run({ orders: [order("x", "2027-03-27", "2027-03-30")], period: "2027-03" })).nights, 3);
  assert.equal(statsOf(run({ orders: [order("x", "2027-10-30", "2027-11-02")] })).nights, 3);
});

test("two orders on one night are one night; tests and cancelled do not count", () => {
  const s = statsOf(run({ orders: [
    order("x", "2027-05-01", "2027-05-05"), order("y", "2027-05-03", "2027-05-06"),
    order("Ana TEST", "2027-06-01", "2027-06-09"), order("gone", "2027-07-01", "2027-07-09", { cancelled: true }),
  ] }));
  assert.equal(s.nights, 5);
  assert.equal(s.cancelled, 1);
});

test("a camper counts from its first rental; closed nights leave the total", () => {
  const s = statsOf(run({
    orders: [order("x", "2027-08-11", "2027-08-16")], period: "2027-08",
    // Both days of a block are closed; the 15th is a rented night, days before the first rental are unknown.
    blocks: [{ vehicleId: A, startDate: "2027-08-15", endDate: "2027-08-17" }, { vehicleId: A, startDate: "2027-08-01", endDate: "2027-08-02" }, { vehicleId: B, startDate: "2027-08-20", endDate: "2027-08-25" }],
  }));
  assert.deepEqual([s.since, s.nights, s.closed, s.available], ["2027-08-11", 5, 2, 19]);
  const before = statsOf(run({ orders: [order("x", "2027-08-11", "2027-08-16")], period: "2026" }));
  assert.deepEqual([before.available, before.pct, before.since], [0, null, null]);
});

test("both campers: nights add up, each from its own first day", () => {
  const s = statsOf(run({ vehicleIds: [A, B], period: "2027-08", orders: [order("x", "2027-07-01", "2027-08-03"), order("k", "2027-08-30", "2027-09-02", { vehicleId: B })] }));
  assert.deepEqual([s.nights, s.available, s.since], [2 + 2, 31 + 2, "2027-08-30"]);
});

test("price per night: only rentals paid in full, refunds and crossed out lines respected", () => {
  const s = statsOf(run({
    orders: [web("a", "2027-08-01", "2027-08-06"), web("half", "2027-08-10", "2027-08-15", {}, { remainingAmount: 400 }), order("nopay", "2027-08-20", "2027-08-25"), order("y", "2027-09-01", "2027-09-05")],
    moves: [paid("a", 1100), paid("a", -100, { kind: "refund" }), paid("a", 999, { voided: true }), paid("half", 400), paid("y", 400), paid("other", 5000), paid("y", -70, { kind: "expense" }), { ...paid("z", 9), rentalKey: undefined }],
  }));
  assert.equal(s.money, 1800);
  assert.equal(s.perNight, 1400 / 9);
  assert.deepEqual(s.unpaid, { web: 1, yescapa: 1 });
  assert.deepEqual(s.sources.map((x) => [x.source, x.rentals, x.nights, x.money, x.perNight]), [["web", 2, 10, 1400, 200], ["yescapa", 2, 9, 400, 100]]);
});

test("a rental that has not begun is not called unpaid; without finance there is no money", () => {
  const orders = [order("x", "2027-08-01", "2027-08-06")];
  assert.equal(statsOf(run({ orders, today: "2027-07-31" })).unpaid.yescapa, undefined);
  assert.equal(statsOf(run({ orders, today: "2027-08-01" })).unpaid.yescapa, 1);
  const s = statsOf(run({ orders, moves: null }));
  assert.deepEqual([s.money, s.perNight, s.unpaid], [0, null, {}]);
});

test("a contract with its booking finds the money of both", () => {
  const o = web("a", "2027-08-01", "2027-08-03", { key: "c1", row: { id: "c1", bookingRef: "CR-a", language: "nl", createdAt: 1 } });
  const s = statsOf(run({ orders: [o], moves: [paid("a", 300), paid("c1", 100)] }));
  assert.equal(s.money, 400);
  assert.deepEqual(s.languages, [["nl", 1]]);
});

test("cancelled: a remade or doubly listed order counts once or not at all", () => {
  const off = { cancelled: true };
  const s = statsOf(run({ orders: [
    web("a", "2027-05-01", "2027-05-05"), order("c-old", "2027-05-02", "2027-05-05", { ...off, row: { id: "c-old", bookingRef: "CR-a" } }),
    web("b", "2027-06-01", "2027-06-05", off), order("c-b", "2027-06-01", "2027-06-05", { ...off, row: { id: "c-b", bookingRef: "CR-b" } }),
    order("Ana", "2027-07-01", "2027-07-05", off), order("ana ", "2027-07-01", "2027-07-05", off),
    order("Leo", "2027-07-01", "2027-07-05", off), order("Leo", "2027-07-01", "2027-07-05", { ...off, vehicleId: B }),
    order("Eva", "2028-01-01", "2028-01-05", off),
  ] }));
  assert.equal(s.cancelled, 3);
  // The same guest moved to the other camper: this one did lose a booking.
  const moved = [order("Leo", "2027-07-01", "2027-07-05", off), order("Leo", "2027-07-01", "2027-07-05", { vehicleId: B })];
  assert.equal(statsOf(run({ orders: moved, vehicleIds: [A, B] })).cancelled, 1);
});

test("how early they book: borders, by the day in Madrid; hand typed orders are left out", () => {
  const at = (id, createdAt) => web(id, "2027-08-31", "2027-09-02", {}, { createdAt });
  const s = statsOf(run({ orders: [
    at("30", "2027-08-01T10:00:00Z"), at("29", "2027-08-01T22:30:00Z"), at("7", "2027-08-24T10:00:00Z"), at("6", "2027-08-25T10:00:00Z"),
    at("late", "2027-09-05T10:00:00Z"), order("y", "2027-03-01", "2027-03-05"), order("hand", "2027-03-01", "2027-03-05", { source: "other" }),
  ] }));
  assert.deepEqual(s.lead, { long: 2, middle: 2, short: 1 });
});

test("languages and extras: the most frequent first, cleaning is not an extra", () => {
  const s = statsOf(run({ orders: [web("a", "2027-05-01", "2027-05-03"), web("b", "2027-06-01", "2027-06-03", {}, { extraIds: ["pet", "bbq"] }), order("y", "2027-07-01", "2027-07-03")] }));
  assert.deepEqual(s.languages, [["de", 2], ["es", 1]]);
  assert.deepEqual(s.extras, [["pet", 2], ["bbq", 1]]);
});

const gaps = (o) => gapsOf(run({ period: "2027-08", today: "2027-07-01", ...o })).map((g) => [g.from, g.to, g.nights, g.sells]);

test("free gaps: the day of return is taken, a gap shorter than the minimum can not be sold", () => {
  assert.deepEqual(gaps({ orders: [order("x", "2027-07-20", "2027-08-08"), order("y", "2027-08-12", "2027-08-23"), order("z", "2027-09-15", "2027-09-20")] }), [
    ["2027-08-09", "2027-08-11", 2, false],
    ["2027-08-24", "2027-09-14", 21, true],
  ]);
});

test("free gaps: begin tomorrow, know closed days, end after 60 days; no gaps in the past", () => {
  assert.deepEqual(gaps({ today: "2027-08-10", blocks: [{ vehicleId: A, startDate: "2027-08-20", endDate: "2027-08-31" }] }), [["2027-08-11", "2027-08-19", 8, true]]);
  assert.equal(gaps({ today: "2027-08-10" })[0][2], 60);
  assert.deepEqual(gaps({ today: "2027-09-01" }), []);
  // The gap that began the month before is shown whole, the cancelled order does not end it.
  assert.deepEqual(gaps({ orders: [order("x", "2027-07-10", "2027-07-28"), order("n", "2027-08-02", "2027-08-31"), order("g", "2027-07-30", "2027-07-31", { cancelled: true })] }), [["2027-07-29", "2027-08-01", 3, false]]);
});

test("free gaps: exactly the minimum can be sold, a TEST guest still takes the days", () => {
  const o = [order("x", "2027-07-20", "2027-08-08"), order("Ana TEST", "2027-08-14", "2027-09-20")];
  const [[, , nights, sells]] = gaps({ orders: o });
  assert.deepEqual([nights, sells], [4, false]);
  assert.deepEqual(gaps({ orders: [o[0], order("y", "2027-08-15", "2027-09-20")] }), [["2027-08-09", "2027-08-14", 5, true]]);
});

test("free gaps: Yescapa bookings waiting for a check take their days", () => {
  const p = { start: "2027-08-05", end: "2027-08-31" };
  const from = (vehicleId) => gaps({ today: "2027-07-31", pending: [{ ...p, vehicleId }] })[0].slice(0, 2);
  assert.deepEqual(from(A), ["2027-08-01", "2027-08-04"]);
  assert.deepEqual(from(null), ["2027-08-01", "2027-08-04"]);
  assert.deepEqual(from(B), ["2027-08-01", "2027-09-30"]);
});

test("a cancelled site booking with a live contract, through the real order list", () => {
  const row = { id: "c1", vehicleId: A, status: "submitted", guestName: "Eva", email: "e@example.com", phone: "", source: "web", bookingRef: "CR-9", startDate: "2027-08-01", endDate: "2027-08-06", language: "es" };
  const b = { id: "k9", vehicleId: A, bookingRef: "CR-9", status: "cancelled", guestName: "Eva", guestEmail: "e@example.com", startDate: "2027-08-01", endDate: "2027-08-06", remainingAmount: 0 };
  const s = statsOf(run({ orders: buildOrders({ rows: [row], bookings: [b], actaStatus: {}, today: "2027-08-10" }) }));
  assert.deepEqual([s.nights, s.rentals, s.cancelled, s.unpaid], [0, 0, 1, {}]);
});

test("one booking with two live contracts is one rental; a payout on the remade contract is found", () => {
  const twin = order("c2", "2027-08-01", "2027-08-06", { source: "web", row: { id: "c2", bookingRef: "CR-a", language: "es" } });
  const s = statsOf(run({ orders: [twin, web("a", "2027-08-01", "2027-08-06")], moves: [paid("a", 500)] }));
  assert.deepEqual([s.nights, s.rentals, s.perNight, s.unpaid], [5, 1, 100, {}]);
  const old = order("Ana", "2027-08-01", "2027-08-06", { key: "o", cancelled: true, row: { id: "o" } });
  const again = order("Ana", "2027-08-01", "2027-08-06", { key: "n", row: { id: "n" } });
  assert.equal(statsOf(run({ orders: [old, again], moves: [paid("o", 500)] })).perNight, 100);
});

test("cancelled and booked again for the same days: what was kept is not the price of the new rental", () => {
  const old = web("a", "2027-08-01", "2027-08-06", { name: "Ana", cancelled: true });
  const again = web("b", "2027-08-01", "2027-08-06", { name: "Ana" });
  const kept = [paid("a", 500, { cancelled: true }), paid("a", -250, { cancelled: true, kind: "refund" })];
  const s = statsOf(run({ orders: [old, again], moves: [...kept, paid("b", 500)] }));
  assert.deepEqual([s.money, s.perNight, s.cancelled], [500, 100, 0]);
  // Picked up already, its booking cancelled later: the rental keeps its money.
  const driven = order("Ana", "2027-08-01", "2027-08-06", { key: "c", row: { id: "c", bookingRef: "CR-a" } });
  assert.equal(statsOf(run({ orders: [old, driven], moves: [paid("a", 500, { cancelled: true })] })).money, 500);
});

test("Russian counting words", () => {
  const n = (x) => count(x, "ночь", "ночи", "ночей");
  assert.deepEqual([0, 1, 2, 5, 11, 12, 21, 24, 111].map(n), ["0 ночей", "1 ночь", "2 ночи", "5 ночей", "11 ночей", "12 ночей", "21 ночь", "24 ночи", "111 ночей"]);
});
