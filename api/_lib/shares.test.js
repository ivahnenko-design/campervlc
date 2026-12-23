// Dividing the money between two participants. The percents here are invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { sharesOf } from "./shares.js";

const settings = (o = {}) => ({
  startDate: "2026-01-01", opening: { a: 100, b: 50 },
  terms: [{ from: "2026-01-01", sharedA: 50, vehicles: { one: { incomeA: 70, expenseA: 50, cleaning: 30 }, two: { incomeA: 0, expenseA: 0, cleaning: 0 } } }],
  noCleaning: [], ...o,
});
let n = 0;
const row = (o) => ({ id: `r${(n += 1)}`, date: "2026-02-01", vehicleId: null, amount: 0, ...o });
const rent = (amount, o = {}) => row({ amount, vehicleId: "one", rentalKey: "k", ...o });
const add = (rows, s = settings()) => {
  const r = sharesOf(rows, s);
  return [r.a - s.opening.a, r.b - s.opening.b].map((x) => Math.round(x * 100) / 100);
};

test("cleaning first, the rest by percent; the other camper belongs to b", () => {
  assert.deepEqual(add([rent(130)]), [100, 30]);
  assert.deepEqual(add([rent(130, { vehicleId: "two" })]), [0, 130]);
});

test("a deposit and a balance bring one cleaning fee, whatever the order of the list", () => {
  assert.deepEqual(add([rent(100, { date: "2026-02-05" }), rent(30)]), [100, 30]);
  assert.deepEqual(add([rent(20), rent(110, { date: "2026-02-05" })]), [100, 30]);
});

test("a full refund leaves nothing to anybody, a kept part has no cleaning fee", () => {
  assert.deepEqual(add([rent(130, { cancelled: true }), rent(-130, { cancelled: true, date: "2026-02-03" })]), [0, 0]);
  assert.deepEqual(add([rent(130, { cancelled: true }), rent(-30, { cancelled: true, date: "2026-02-03" })]), [70, 30]);
});

test("no cleaning fee when it is switched off or the income is smaller than it", () => {
  assert.deepEqual(add([rent(130)], settings({ noCleaning: ["k"] })), [91, 39]);
  assert.deepEqual(add([rent(10)]), [7, 3]);
});

test("expenses: by camper, shared, or of the chosen participant", () => {
  assert.deepEqual(add([row({ amount: -10, vehicleId: "one" })]), [-5, -5]);
  assert.deepEqual(add([row({ amount: -10, vehicleId: "two" })]), [0, -10]);
  assert.deepEqual(add([row({ amount: -10 })]), [-5, -5]);
  assert.deepEqual(add([row({ amount: -10, vehicleId: "two", owner: "shared" })]), [-5, -5]);
  assert.deepEqual(add([row({ amount: -10, vehicleId: "one", owner: "a" })]), [-10, 0]);
  assert.deepEqual(add([row({ amount: -10, owner: "b" })]), [0, -10]);
});

test("a tax goes by the profit of its period, salaries counted and private money not", () => {
  const tax = row({ amount: -40, type: "tax", from: "2026-01-01", to: "2026-03-31", date: "2026-04-10" });
  const rows = [
    rent(430), row({ amount: -10, owner: "a", type: "salary" }), row({ amount: -999, owner: "a", type: "personal" }),
    row({ amount: 5000, owner: "b", type: "personal" }), rent(500, { vehicleId: "two", rentalKey: "late", date: "2026-04-01" }), tax,
  ];
  // 310 - 10 = 300 and 120 -> the tax is divided 300 : 120
  assert.deepEqual(sharesOf(rows, settings()).byRow[tax.id], { a: -28.57, b: -11.43 });
});

test("a tax: whoever lost money pays nothing; when both did, it waits", () => {
  const tax = row({ amount: -40, type: "tax", from: "2026-01-01", to: "2026-03-31" });
  assert.deepEqual(sharesOf([rent(130), row({ amount: -500, owner: "b" }), tax], settings()).byRow[tax.id], { a: -40, b: 0 });
  const waits = sharesOf([tax], settings());
  assert.deepEqual([waits.undivided, waits.a, waits.b, waits.total], [[tax.id], 100, 50, 110]);
});

test("money from before the start is in the opening shares, but its rental is remembered", () => {
  const s = settings({ startDate: "2026-02-03" });
  assert.deepEqual(add([rent(30), rent(100, { date: "2026-02-05" })], s), [70, 30]);
});

test("a rental paid before the start and cancelled after it gives back what was shared out", () => {
  const s = settings({ startDate: "2026-02-03" });
  assert.deepEqual(add([rent(130, { cancelled: true }), rent(-130, { cancelled: true, date: "2026-02-05" })], s), [-100, -30]);
});

test("a tax for a period that began before the start waits; the typed part of one person counts", () => {
  const s = settings({ startDate: "2026-02-03" });
  const tax = (o) => row({ amount: -40, type: "tax", date: "2026-04-10", ...o });
  const early = tax({ from: "2026-01-01", to: "2026-03-31" });
  assert.deepEqual(sharesOf([rent(500, { date: "2026-02-05" }), early], s).undivided, [early.id]);
  assert.deepEqual(add([tax({ owner: "a" })], s), [-40, 0]);
});

test("a line from before the start is not called undivided; the fee is marked on its line", () => {
  const s = settings({ startDate: "2026-02-03" });
  assert.deepEqual(sharesOf([rent(5, { vehicleId: "unknown" })], s).undivided, []);
  const [first, second] = [rent(10), rent(120, { date: "2026-02-05" })];
  const { byRow } = sharesOf([first, second], settings());
  assert.deepEqual([byRow[first.id].fee, byRow[second.id].fee], [undefined, true]);
});

test("a fee taken before the start can be switched off on the next payment, once", () => {
  const s = settings({ startDate: "2026-02-03" });
  const [old, next, last] = [rent(130), rent(100, { date: "2026-02-05" }), rent(100, { date: "2026-02-06" })];
  const { byRow } = sharesOf([old, next, last], s);
  assert.deepEqual([byRow[old.id], byRow[next.id].fee, byRow[last.id].fee], [undefined, true, undefined]);
  // switched off: the 30 of the fee are shared 70/30 again
  assert.deepEqual(add([old, next], s), [70, 30]);
  assert.deepEqual(add([old, next], { ...s, noCleaning: ["k"] }), [61, 39]);
});

test("a shop refund is shared like the expense", () => {
  assert.deepEqual(add([row({ amount: 10 }), row({ amount: 10, vehicleId: "two" })]), [5, 15]);
});

test("new terms do not touch what came before them; crossed out lines count for nothing", () => {
  const s = settings();
  s.terms.push({ from: "2026-03-01", sharedA: 100, vehicles: {} });
  assert.deepEqual(add([row({ amount: -10 }), row({ amount: -10, date: "2026-03-01" }), row({ amount: -10, voided: true })], s), [-15, -5]);
});

test("half cents do not pile up on one side", () => {
  assert.deepEqual(add(Array.from({ length: 100 }, () => row({ amount: -0.01 }))), [-0.5, -0.5]);
});

test("the shares always add up to the money, to the cent", () => {
  for (let i = 1; i < 400; i += 1) {
    const r = sharesOf([rent(i * 1.37), row({ amount: -i * 0.33 }), rent(-i * 0.41, { date: "2026-02-09" })], settings());
    assert.equal(Math.round((r.a + r.b) * 100), Math.round(r.total * 100));
  }
});
