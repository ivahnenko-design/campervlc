import { test } from "node:test";
import assert from "node:assert/strict";
import { financeCsv, lastOwnerOf, movesOf, shiftMonth, totalsOf } from "./admin-finance.ts";

const row = (o) => ({ id: "1", date: "2026-12-10", kind: "in", name: "Ana", what: "задаток", via: "Карта, сайт", vehicleId: "a", orderKey: null, amount: 10, ...o });

test("months go over the new year both ways", () => {
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
  assert.equal(shiftMonth("2027-01", -1), "2026-12");
});

test("a month and a camper; shared expenses only with all campers", () => {
  const rows = [row({}), row({ date: "2026-11-30" }), row({ vehicleId: "b" }), row({ vehicleId: null, kind: "expense", amount: -5 })];
  assert.equal(movesOf(rows, "2026-12", "").length, 3);
  assert.equal(movesOf(rows, "2026-12", "a").length, 1);
});

test("sums are exact to the cent and skip what is crossed out", () => {
  const rows = [row({ amount: 0.1 }), row({ amount: 0.2 }), row({ kind: "refund", amount: -0.1 }), row({ kind: "expense", amount: -0.3 }), row({ kind: "expense", amount: -9, voided: true })];
  assert.deepEqual(totalsOf(rows), { income: 0.3, refunds: 0.1, expenses: 0.3, left: -0.1 });
});

test("CSV: oldest first, comma decimals, no formulas, the sum last", () => {
  const csv = financeCsv([row({ date: "2026-12-12", name: "=SUM(A1)", amount: 1.5 }), row({ amount: 2 }), row({ kind: "expense", vehicleId: null, amount: -9, voided: true })], () => "McLouis");
  const lines = csv.trim().split("\r\n");
  assert.equal(lines.length, 4);
  assert.match(lines[1], /^"2026-12-10"/);
  assert.match(lines[2], /"'=SUM\(A1\)".*"1,5"$/);
  assert.match(lines[3], /^"Итого".*"3,5"$/);
});

test("the seller's last owner is offered, crossed out and special lines are not looked at", () => {
  const e = (o) => row({ kind: "expense", name: "Taller", amount: -5, ...o });
  assert.equal(lastOwnerOf([e({ owner: "b", voided: true }), e({ owner: "a", type: "salary" }), e({ owner: "shared" }), e({ owner: "a" })], " taller "), "shared");
  assert.equal(lastOwnerOf([e({ owner: "a" })], "Otro"), null);
});

test("CSV with shares has a column for each participant", () => {
  const csv = financeCsv([row({ amount: 3 })], () => "M", { shares: { byRow: { 1: { a: 2, b: 1 } } }, names: { a: "Ана", b: "Лео" } });
  assert.match(csv.split("\r\n")[0], /"Ана";"Лео"$/);
  assert.match(csv.split("\r\n")[1], /"3";"2";"1"$/);
});

test("a payment smaller than its Stripe fee lowers the income", () => {
  assert.deepEqual(totalsOf([row({ amount: 98 }), row({ amount: -5 })]), { income: 93, refunds: 0, expenses: 0, left: 93 });
});
