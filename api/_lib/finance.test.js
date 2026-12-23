// "Финансы": what counts as money in and out, who may see it, and typed entries.
// All names are made up.
import { test } from "node:test";
import assert from "node:assert/strict";
import { SESSION_COOKIE, newSession, sealValue } from "./auth.js";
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

function setup({ finance = createMemoryFinanceStore(), listBookings = async () => [booking()], contracts = [contract()], store = createMemoryContractStore(contracts) } = {}) {
  const h = createContractHandlers({
    store, provider: { name: "own", invite: async () => {} }, loadBasePdf: async () => new Uint8Array(),
    listBookings, finance, adminToken: "tok", sessionSecret: "s", env: { ADMIN_EMAILS: BOSS, MANAGER_EMAILS: `${PARTNER}:alc-partner` }, secret: "otp", now: () => NOW,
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
  assert.deepEqual(first.body.rows.find((r) => r.via === "Yescapa"), { id: "b".repeat(32), kind: "in", name: "Leo Stern", what: "выплата", via: "Yescapa", vehicleId: "alc-partner", orderKey: "bbbbbbbbbbbb", date: "2026-12-12", amount: 380.5, entryId: "b".repeat(32) });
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
