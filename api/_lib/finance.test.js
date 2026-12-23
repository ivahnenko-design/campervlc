// "Финансы": what counts as money in and out, who may see it, and typed entries.
// All names are made up.
import { test } from "node:test";
import assert from "node:assert/strict";
import { SESSION_COOKIE, newSession, sealValue } from "./auth.js";
import { cleanReading } from "./invoice-read.js";
import { createMemoryContractStore } from "./contracts.js";
import { createContractHandlers } from "./contract-handlers.js";
import { createFinanceStore, createMemoryFinanceStore, financeView } from "./finance.js";

const NOW = Date.UTC(2026, 11, 20, 10, 0);
const BOSS = "boss@example.com";
const PARTNER = "partner@example.com";
const ID = "a".repeat(32);

const booking = (o = {}) => ({
  id: "cs_1", bookingRef: "CVLC-AAAA", status: "confirmed", createdAt: "2026-12-01T10:00:00.000Z", vehicleId: "vlc-yearling",
  startDate: "2026-12-10", endDate: "2026-12-14", totalWithIva: 500, depositAmount: 250, remainingAmount: 250, prepaymentOption: "deposit",
  paymentIntentId: "pi_1", guestFirstName: "Ana", guestLastName: "Gil", guestEmail: "ana@example.com", ...o,
});
const contract = (o = {}) => ({
  id: "bbbbbbbbbbbb", vehicleId: "alc-partner", status: "signed", source: "yescapa", guestName: "Leo Stern", email: "leo@example.com", bookingRef: "YES-1234567",
  startDate: "2026-12-05", endDate: "2026-12-09", priceTotal: 420, createdAt: 1, audit: [], ...o,
});
const view = (o) => financeView({ bookings: [], contracts: [], entries: [], nowMs: NOW, ...o });
const brief = (rows) => rows.map((r) => [r.date, r.kind, r.what, r.amount]);

test("a site booking: deposit, balance by card and by hand, a crossed out mark does not count", () => {
  const b = booking({
    depositAmount: 350, amountPaid: 350, remainingAmount: 150,
    payments: [{ paymentIntentId: "pi_1", amount: 250, changeId: null }, { paymentIntentId: "pi_2", amount: 100, kind: "balance", at: "2026-12-08T09:00:00.000Z" }],
    received: [{ id: "r1", amount: 150, method: "cash", at: "2026-12-10T09:00:00.000Z" }, { id: "r2", amount: 99, method: "cash", at: "2026-12-10T09:00:00.000Z", voidedAt: "2026-12-10T10:00:00.000Z" }],
  });
  const v = view({ bookings: [b] });
  assert.deepEqual(brief(v.rows), [["2026-12-10", "in", "остаток", 150], ["2026-12-08", "in", "доплата", 100], ["2026-12-01", "in", "задаток", 250]]);
  assert.deepEqual(v.mismatch, []);
  assert.equal(v.rows[0].orderKey, "b:cs_1");
});

test("a cancelled booking shows both the payment and the refund on their own days", () => {
  const v = view({ bookings: [booking({ status: "cancelled", cancelledAt: "2026-12-03T10:00:00.000Z", refundAmount: 200 })] });
  assert.deepEqual(brief(v.rows), [["2026-12-03", "refund", "возврат, бронь отменена", -200], ["2026-12-01", "in", "задаток", 250]]);
});

test("a refund after a change of dates takes the day of the change", () => {
  const b = booking({
    depositAmount: 200, amountPaid: 200, payments: [{ paymentIntentId: "pi_1", amount: 250, changeId: null }],
    refunds: [{ refundId: "re_1", paymentIntentId: "pi_1", amount: 50, changeId: "ch1" }], changes: [{ id: "ch1", at: "2026-12-04T10:00:00.000Z" }],
  });
  const v = view({ bookings: [b] });
  assert.deepEqual(brief(v.rows)[0], ["2026-12-04", "refund", "возврат", -50]);
  assert.deepEqual(v.mismatch, []);
});

test("payments that do not add up to what the booking says are reported", () => {
  const b = booking({ depositAmount: 300, amountPaid: 300, payments: [{ paymentIntentId: "pi_1", amount: 250 }] });
  assert.deepEqual(view({ bookings: [b] }).mismatch, ["CVLC-AAAA"]);
});

test("a very old booking without a payment id still counts", () => {
  assert.deepEqual(brief(view({ bookings: [booking({ paymentIntentId: null })] }).rows), [["2026-12-01", "in", "задаток", 250]]);
});

test("the day is the one in Spain, not in UTC", () => {
  assert.equal(view({ bookings: [booking({ createdAt: "2026-11-30T23:30:00.000Z" })] }).rows[0].date, "2026-12-01");
});

test("Yescapa: the price in the order is never counted, the rental waits for its payout", () => {
  const contracts = [contract(), contract({ id: "c".repeat(12), startDate: "2026-12-25", endDate: "2026-12-28" }), contract({ id: "d".repeat(12), status: "cancelled" }), contract({ id: "e".repeat(12), guestName: "TEST Uno" })];
  const v = view({ contracts });
  assert.deepEqual(v.rows, []);
  assert.deepEqual(v.waiting.map((w) => w.contractId), ["bbbbbbbbbbbb"]);
});

test("another source counts by the order; a site contract is counted once, by its booking", () => {
  const b = booking();
  const contracts = [contract({ source: "other", bookingRef: "" }), contract({ id: "f".repeat(12), source: "web", vehicleId: "vlc-yearling", bookingRef: b.bookingRef, email: b.guestEmail, startDate: b.startDate })];
  const v = view({ bookings: [b], contracts });
  assert.deepEqual(brief(v.rows), [["2026-12-05", "in", "сумма заказа", 420], ["2026-12-01", "in", "задаток", 250]]);
  assert.equal(v.rows[1].orderKey, "f".repeat(12));
});

test("a site contract without its booking is reported, never left out in silence", () => {
  const lost = contract({ source: "web", bookingRef: "CVLC-TYPO", number: "2026-09", vehicleId: "vlc-yearling" });
  assert.deepEqual(view({ bookings: [booking()], contracts: [lost] }).mismatch, ["2026-09"]);
  assert.deepEqual(view({ contracts: [{ ...lost, startDate: "2026-12-25" }, { ...lost, status: "cancelled" }] }).mismatch, []);
});

test("another source: only a signed contract is income, and not when the site booking already counts", () => {
  assert.deepEqual(view({ contracts: [contract({ source: "other", status: "pending" })] }).rows, []);
  const b = booking();
  const tied = contract({ source: "other", vehicleId: "vlc-yearling", bookingRef: b.bookingRef, email: b.guestEmail, startDate: b.startDate });
  assert.deepEqual(brief(view({ bookings: [b], contracts: [tied] }).rows), [["2026-12-01", "in", "задаток", 250]]);
});

test("a signed contract without an amount is reported; a deliberate zero is not", () => {
  const free = (priceTotal) => view({ contracts: [contract({ source: "other", number: "2026-10", priceTotal })] });
  assert.deepEqual([free(null).mismatch, free(null).rows], [["2026-10"], []]);
  assert.deepEqual([free(0).mismatch, free(0).rows], [[], []]);
});

// ── through the handler ─────────────────────────────────────────────────────

function setup({ feeOf = null, readInvoice = null, finance = createMemoryFinanceStore(), listBookings = async () => [booking()], contracts = [contract()], store = createMemoryContractStore(contracts) } = {}) {
  const h = createContractHandlers({
    store, provider: { name: "own", invite: async () => {} }, loadBasePdf: async () => new Uint8Array(),
    listBookings, finance, feeOf, readInvoice, adminToken: "tok", sessionSecret: "s", env: { ADMIN_EMAILS: BOSS, MANAGER_EMAILS: `${PARTNER}:alc-partner` }, secret: "otp", now: () => NOW,
  });
  const call = async (who, body, query = {}) => {
    const r = { setHeader() {} };
    r.status = (c) => ((r.code = c), r);
    r.json = r.send = (b) => ((r.body = b), r);
    const cookie = `${SESSION_COOKIE}=${encodeURIComponent(sealValue(newSession({ id: "u".repeat(32), email: who, name: "" }, NOW - 1000), "s"))}`;
    await h.admin({ method: body ? "POST" : "GET", headers: { "content-type": "application/json", cookie }, query, body }, r);
    return r;
  };
  return { call, finance };
}
const expense = (o = {}) => ({ action: "finance_add", kind: "expense", entryId: ID, amount: 64, date: "2026-12-18", text: "Мойка", vehicleId: "vlc-yearling", ...o });
const payout = (o = {}) => ({ action: "finance_add", kind: "payout", entryId: "b".repeat(32), amount: 380.5, date: "2026-12-12", contractId: "bbbbbbbbbbbb", ...o });

test("a manager neither sees the money nor writes it", async () => {
  const { call, finance } = setup();
  assert.equal((await call(PARTNER, null, { view: "finance" })).code, 403);
  assert.equal((await call(PARTNER, expense())).code, 403);
  assert.equal((await call(PARTNER, { action: "finance_void", entryId: ID })).code, 403);
  assert.deepEqual((await finance.read()).entries, []);
});

test("an expense: added once whatever the presses, crossed out but kept", async () => {
  const { call, finance } = setup();
  assert.equal((await call(BOSS, expense())).code, 200);
  const again = await call(BOSS, expense());
  assert.equal(again.code, 200);
  assert.equal(again.body.rows.filter((r) => r.kind === "expense").length, 1);
  assert.equal(again.body.rows.find((r) => r.kind === "expense").amount, -64);
  assert.equal((await call(BOSS, expense({ amount: 70 }))).body.code, "already_saved");
  const crossed = await call(BOSS, { action: "finance_void", entryId: ID });
  assert.equal(crossed.body.rows.find((r) => r.entryId === ID).voided, true);
  const [saved] = (await finance.read()).entries;
  assert.equal(saved.amount, 64);
  assert.equal(saved.voidedBy, BOSS);
});

test("a payout: one per rental, and the rental waits again once it is crossed out", async () => {
  const { call } = setup();
  const first = await call(BOSS, payout());
  assert.deepEqual(first.body.waiting, []);
  assert.deepEqual(first.body.rows.find((r) => r.via === "Yescapa"), { id: "b".repeat(32), kind: "in", name: "Leo Stern", what: "выплата", via: "Yescapa", vehicleId: "alc-partner", orderKey: "bbbbbbbbbbbb", date: "2026-12-12", amount: 380.5, entryId: "b".repeat(32), rentalKey: "bbbbbbbbbbbb" });
  assert.equal((await call(BOSS, payout({ entryId: "c".repeat(32) }))).body.code, "already_paid");
  assert.equal((await call(BOSS, { action: "finance_void", entryId: "b".repeat(32) })).body.waiting.length, 1);
  assert.equal((await call(BOSS, payout({ entryId: "c".repeat(32) }))).code, 200);
});

test("wrong input is refused and nothing is written", async () => {
  const { call, finance } = setup();
  const wrong = [
    [expense({ amount: 0 }), "bad_amount"], [expense({ amount: -5 }), "bad_amount"], [expense({ amount: 1.005 }), "bad_amount"], [expense({ date: "2026-12-21" }), "bad_date"],
    [expense({ date: "2026-02-30" }), "bad_date"], [expense({ text: "  " }), "no_text"], [expense({ vehicleId: "nope" }), "bad_vehicle"], [expense({ kind: "gift" }), "bad_kind"],
    [expense({ entryId: "1" }), "bad_entry_id"], [payout({ contractId: "nope" }), "not_found"],
  ];
  for (const [body, code] of wrong) assert.equal((await call(BOSS, body)).body.code, code, code);
  assert.deepEqual((await finance.read()).entries, []);
});

test("two entries saved at the same moment are both kept", async () => {
  const { call, finance } = setup();
  await Promise.all([call(BOSS, expense()), call(BOSS, expense({ entryId: "d".repeat(32), text: "Газ" })), call(BOSS, payout())]);
  assert.equal((await finance.read()).entries.length, 3);
});

const terms = (o = {}) => ({
  action: "finance_settings", startDate: "2026-12-01", names: { a: "Ана", b: "Лео" }, opening: { a: 10, b: 20 }, sharedA: 50,
  vehicles: { "vlc-yearling": { incomeA: 70, expenseA: 50, cleaning: 30 }, "alc-partner": { incomeA: 0, expenseA: 0, cleaning: 0 } }, ...o,
});
const JPG = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 1, 2, 3]).toString("base64")}`;

test("the terms: before them no shares, then every line is divided, and the cleaning fee can be taken off", async () => {
  const { call } = setup();
  assert.equal((await call(BOSS, null, { view: "finance" })).body.shares, undefined);
  const saved = await call(BOSS, terms());
  assert.equal(saved.code, 200);
  // deposit 250: 30 + 70 % of 220
  assert.deepEqual([saved.body.shares.a, saved.body.shares.b, saved.body.shares.total], [194, 86, 280]);
  const off = await call(BOSS, { action: "finance_cleaning", rentalKey: "cs_1", off: true });
  assert.equal(off.body.shares.a, 185);
  assert.equal((await call(BOSS, { action: "finance_cleaning", rentalKey: "cs_1", off: false })).body.shares.a, 194);
});

test("new terms are kept beside the old ones", async () => {
  const { call, finance } = setup();
  await call(BOSS, terms());
  await call(BOSS, terms({ from: "2026-12-15", sharedA: 90 }));
  const list = async () => (await finance.readSettings()).settings.terms.map((t) => [t.from, t.sharedA]);
  assert.deepEqual(await list(), [["2026-12-01", 50], ["2026-12-15", 90]]);
  // a correction from an earlier day is not undone by the later terms
  await call(BOSS, terms({ from: "2026-12-10", sharedA: 60 }));
  assert.deepEqual(await list(), [["2026-12-01", 50], ["2026-12-10", 60]]);
});

test("terms and cleaning switches saved at the same moment are all kept", async () => {
  const { call, finance } = setup();
  await call(BOSS, terms());
  const off = (rentalKey) => call(BOSS, { action: "finance_cleaning", rentalKey, off: true });
  await Promise.all([off("one"), call(BOSS, terms({ from: "2026-12-15", sharedA: 90 })), off("two")]);
  const { settings } = await finance.readSettings();
  assert.deepEqual([settings.terms.length, settings.noCleaning.sort()], [2, ["one", "two"]]);
});

test("wrong terms are refused; a manager reaches neither the terms nor the files", async () => {
  const { call, finance } = setup();
  for (const bad of [{ sharedA: 101 }, { sharedA: "50" }, { names: { a: "", b: "x" } }, { opening: { a: 1 } }, { vehicles: {} }]) assert.equal((await call(BOSS, terms(bad))).body.code, "bad_terms");
  for (const body of [terms(), { action: "finance_cleaning", rentalKey: "cs_1", off: true }, { action: "finance_file", file: JPG }]) assert.equal((await call(PARTNER, body)).code, 403);
  assert.equal((await call(PARTNER, null, { view: "finance-file", file: `${"a".repeat(64)}.jpg` })).code, 403);
  assert.equal((await finance.readSettings()).settings, null);
});

test("Stripe's fee is taken off the payment, asked for once, and a missing one is marked", async () => {
  let asked = 0;
  const { call } = setup({ feeOf: async () => { asked += 1; return 5.25; } });
  const pay = (r) => r.body.rows.find((x) => x.kind === "in");
  assert.deepEqual([pay(await call(BOSS, null, { view: "finance" })).amount, pay(await call(BOSS, null, { view: "finance" })).fee, asked], [244.75, 5.25, 1]);
  const down = pay(await setup({ feeOf: async () => { throw new Error("Stripe is down"); } }).call(BOSS, null, { view: "finance" }));
  assert.deepEqual([down.amount, down.noFee], [250, true]);
});

test("an invoice: stored, read, opened again, and the second time refused until confirmed", async () => {
  const { call } = setup({ readInvoice: async () => ({ seller: "Taller", date: "2026-12-10", total: 64, number: "F-1" }) });
  const up = await call(BOSS, { action: "finance_file", file: JPG });
  assert.equal(up.body.read.number, "F-1");
  assert.deepEqual([...(await call(BOSS, null, { view: "finance-file", file: up.body.fileId })).body], [0xff, 0xd8, 1, 2, 3]);
  const mine = { fileId: up.body.fileId, invoiceNo: "F-1", text: "Taller", owner: "a" };
  assert.equal((await call(BOSS, expense(mine))).body.rows.find((r) => r.fileId).owner, "a");
  assert.equal((await call(BOSS, expense({ ...mine, entryId: "e".repeat(32) }))).body.code, "same_invoice");
  assert.equal((await call(BOSS, expense({ ...mine, fileId: undefined, invoiceNo: "f 1", entryId: "e".repeat(32) }))).body.code, "same_invoice");
  assert.equal((await call(BOSS, expense({ ...mine, entryId: "e".repeat(32), twice: true }))).code, 200);
});

test("an unreadable invoice is still kept; other files are refused", async () => {
  const { call } = setup({ readInvoice: async () => { throw new Error("no answer"); } });
  const up = await call(BOSS, { action: "finance_file", file: JPG });
  assert.deepEqual([up.code, up.body.read, up.body.fileId.length], [200, null, 68]);
  for (const file of ["data:text/html;base64,PGI+", "data:application/pdf;base64,PGI+", "data:image/jpeg;base64,PGI+", ""]) assert.equal((await call(BOSS, { action: "finance_file", file })).body.code, "bad_file");
  for (const file of ["../settings.json", ["a", "b"], [up.body.fileId]]) assert.equal((await call(BOSS, null, { view: "finance-file", file })).code, 404);
  const big = Buffer.alloc(3_000_001, 1);
  big[0] = 0xff;
  big[1] = 0xd8;
  assert.equal((await call(BOSS, { action: "finance_file", file: `data:image/jpeg;base64,${big.toString("base64")}` })).body.code, "big_file");
});

test("whose and what: a salary needs a person, a tax needs a period, other income is income", async () => {
  const { call } = setup();
  assert.equal((await call(BOSS, expense({ type: "salary" }))).body.code, "bad_owner");
  assert.equal((await call(BOSS, expense({ owner: "c" }))).body.code, "bad_owner");
  assert.equal((await call(BOSS, expense({ type: "tax", from: "2026-12-10", to: "2026-12-01" }))).body.code, "bad_period");
  assert.equal((await call(BOSS, expense({ type: "tax", from: "2026-10-01", to: "2026-12-01" }))).code, 200);
  assert.equal((await call(BOSS, expense({ type: "tax", owner: "shared" }))).body.code, "bad_owner");
  assert.equal((await call(BOSS, expense({ type: "tax", owner: "a", entryId: "9".repeat(32) }))).code, 200);
  const income = await call(BOSS, expense({ kind: "income", owner: "b", type: "personal", entryId: "f".repeat(32) }));
  assert.equal(income.body.rows.find((r) => r.id === "f".repeat(32)).amount, 64);
});

test("the reading keeps only what is surely right", () => {
  const r = { isInvoice: true, seller: " Taller  Uno ", date: "2026-12-10", total: "64.30", currency: "EUR", number: "F-1" };
  assert.deepEqual(cleanReading(r), { seller: "Taller Uno", date: "2026-12-10", total: 64.3, number: "F-1" });
  assert.deepEqual(cleanReading({ ...r, date: "2026-02-30", total: "64,30" }), { seller: "Taller Uno", date: "", total: null, number: "F-1" });
  assert.equal(cleanReading({ ...r, currency: "USD" }).total, null);
  assert.equal(cleanReading({ ...r, isInvoice: false }), null);
});

test("a storage failure is an error, never a smaller sum", async () => {
  const seen = [];
  const { call } = setup({ listBookings: async (options) => { seen.push(options); throw new Error("Blob read failed: 500"); } });
  assert.equal((await call(BOSS, null, { view: "finance" })).code, 500);
  const store = { ...createMemoryContractStore(), list: async (options) => { seen.push(options); throw new Error("Blob read failed: 500"); } };
  assert.equal((await setup({ store }).call(BOSS, null, { view: "finance" })).code, 500);
  assert.deepEqual(seen, [{ strict: true }, { strict: true }]);
});

test("the entries file: the first save must not overwrite, later ones need the version read", async () => {
  const puts = [];
  const blob = { readJson: async () => (puts.length ? { data: puts.at(-1)[1], etag: "v1" } : null), put: async (...a) => void puts.push(a) };
  const store = createFinanceStore({ prefix: "x/", blob });
  await store.write([1], (await store.read()).etag);
  await store.write([1, 2], (await store.read()).etag);
  assert.deepEqual(puts.map(([path, , o]) => [path, o]), [["x/entries.json", { allowOverwrite: false }], ["x/entries.json", { ifMatch: "v1" }]]);
  puts.length = 0;
  await store.writeSettings({ a: 1 }, undefined);
  await store.writeSettings({ a: 2 }, "v7");
  assert.deepEqual(puts.map(([path, , o]) => [path, o]), [["x/settings.json", { allowOverwrite: false }], ["x/settings.json", { ifMatch: "v7" }]]);
});

test("strict reading throws where the lists leave an unreadable file out", async (t) => {
  t.mock.module("./blob.js", {
    namedExports: {
      list: async () => ({ blobs: [{ pathname: "x/good.json" }, { pathname: "x/bad.json" }], hasMore: false }),
      blobStore: { readJson: async (p) => { if (p.includes("bad")) throw new Error("no answer"); return { data: { id: "good", createdAt: 1 }, etag: "v1" }; } },
      head: async () => null,
      removeByPrefix: async () => {},
    },
  });
  const { createBlobStore } = await import("./store.js?strict");
  const { createContractStore } = await import("./contracts.js?strict");
  for (const read of [(o) => createBlobStore().listBookings(o), (o) => createContractStore().list(o)]) {
    assert.equal((await read()).length, 1);
    await assert.rejects(read({ strict: true }), /no answer/);
  }
});
