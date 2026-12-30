// Stage 2b: staff change a site booking, the contract follows, the guest pays the rest by link.
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { calculateQuote, parseIsoDate } from "../../shared/pricing.js";
import { allocateRefund, planChange, balanceDueOf } from "../../shared/booking-changes.js";
import { SESSION_COOKIE, newSession, sealValue } from "./auth.js";
import { createMemoryStore, StoreConflictError } from "./store.js";
import { createMemoryActaStore } from "./actas.js";
import { createMemoryContractStore } from "./contracts.js";
import { createContractHandlers } from "./contract-handlers.js";
import { completeChangePayment, createManageHandlers } from "./manage.js";
import { completeBalancePayment, createPayHandler, payUrl } from "./balance.js";
import { autoCreateContract, contractInputFromBooking, runContractReminders } from "./contract-auto.js";
import { followBooking, syncContract } from "./booking-contract.js";
import { buildBalanceEmails, buildChangeEmails } from "./email.js";

const NOW = Date.UTC(2026, 9, 7, 10, 0); // 2026-10-07 12:00 Madrid
const SECRET = "s";
const siteUrl = () => "https://campervlc.com";
const ENV = { ADMIN_EMAILS: "boss@example.com", MANAGER_EMAILS: "partner@example.com:alc-partner" };
const as = (email) => ({ "content-type": "application/json", cookie: `${SESSION_COOKIE}=${encodeURIComponent(sealValue(newSession({ id: "u".repeat(32), email, name: "" }, NOW - 1000), SECRET))}` });

function makeBooking(o = {}) {
  const b = {
    id: "cs_1", bookingRef: "CVLC-ABCD", status: "confirmed", createdAt: "2026-09-01T10:00:00.000Z",
    startDate: "2026-10-12", endDate: "2026-10-17", pickupTime: "10:00", returnTime: "10:00", extraIds: ["cleaning_fee", "km_200"],
    prepaymentOption: "full", paymentIntentId: "pi_1", guestEmail: "ana@example.com", guestFirstName: "Ana", guestLastName: "Gil", mountainTrip: false, ...o,
  };
  const q = calculateQuote({ start: parseIsoDate(b.startDate), end: parseIsoDate(b.endDate), pickupTime: b.pickupTime, returnTime: b.returnTime, extraIds: b.extraIds, prepaymentOption: b.prepaymentOption, vehicleId: b.vehicleId });
  return { ...b, nights: q.nights, totalWithIva: q.finalTotalWithIva, depositAmount: q.depositAmount, remainingAmount: q.remainingAmount, ...(o.remainingAmount != null ? { remainingAmount: o.remainingAmount } : {}) };
}
function fakeStripe() {
  const calls = { refunds: [], sessions: [] };
  const seen = new Map();
  const once = (k, f) => (seen.has(k) || seen.set(k, f()), seen.get(k));
  return { calls,
    refunds: { create: async (p, { idempotencyKey: k }) => once(k, () => (calls.refunds.push(p), { id: `re_${calls.refunds.length}` })) },
    checkout: { sessions: { create: async (p, { idempotencyKey: k }) => once(k, () => (calls.sessions.push(p), { id: `cs_p${calls.sessions.length}`, url: `https://stripe.test/${calls.sessions.length}` })), retrieve: async () => ({ payment_intent: "pi_old" }) } } };
}
function res() {
  const r = { code: 0, body: null, to: null, setHeader() {} };
  r.status = (c) => ((r.code = c), r);
  r.json = (b) => ((r.body = b), r);
  r.redirect = (c, u) => ((r.code = c), (r.to = u), r);
  return r;
}
async function setup(booking, { blocked = [], contract = true } = {}) {
  const store = createMemoryStore([booking]);
  const contracts = createMemoryContractStore();
  const stripe = fakeStripe();
  const emails = [];
  const cancelled = [];
  if (contract) await autoCreateContract(booking, { store: contracts, provider: { name: "own", invite: async () => {} }, now: NOW - 1000 });
  const manage = createManageHandlers({
    store, stripe, tokenSecret: SECRET, now: () => NOW, siteUrl,
    loadBlocked: async () => ({ dates: new Set(blocked), yescapaOk: true }), heldDays: async () => [],
    onChanged: (b, c) => syncContract(b, { store: contracts, now: NOW, by: c.by, cancelAlert: async (x) => void cancelled.push(x.id) }),
    sendEmails: async (b, c) => void emails.push({ b, c }),
  });
  const h = createContractHandlers({
    store: contracts, provider: { name: "own", invite: async () => {} }, loadBasePdf: async () => new Uint8Array(),
    listBookings: () => store.listBookings(), bookings: store,
    manage: async () => ({ changeBooking: manage.changeBooking, payUrl: (b) => payUrl(b, { secret: SECRET, siteUrl }) }),
    adminToken: "tok", sessionSecret: SECRET, env: ENV, secret: "otp", now: () => NOW,
  });
  const call = async (who, body) => {
    const r = res();
    await h.admin({ method: "POST", headers: as(who), query: {}, body: { bookingId: booking.id, ...body } }, r);
    return r;
  };
  const apply = async (who, change, extra = {}) => {
    const p = await call(who, { action: "booking_change", step: "preview", change, ...extra });
    if (p.code !== 200) return p;
    return call(who, { action: "booking_change", step: "apply", change, changeId: "change-0001", confirm: true, expectedNewTotal: p.body.plan.newTotal, ...extra });
  };
  return { store, contracts, stripe, emails, cancelled, call, apply, get: async () => (await store.getBooking(booking.id)).booking, contractNow: async () => (await contracts.list())[0] };
}
const BOSS = "boss@example.com";

test("the contract of a site booking carries its mileage plan and extras", () => {
  assert.deepEqual(contractInputFromBooking(makeBooking()).extras, ["cleaning_fee", "km_200"]);
});

test("the owner extends a paid booking: applied at once, the difference is a balance, the contract follows", async () => {
  const b = makeBooking();
  const s = await setup(b);
  assert.deepEqual((await s.contractNow()).extras, ["km_200"]);
  const r = await s.apply(BOSS, { endDate: "2026-10-19", returnTime: "18:00", extraIds: ["km_unlimited"] });
  assert.equal(r.code, 200);
  assert.equal(r.body.result, "applied");
  const now = await s.get();
  assert.equal(now.endDate, "2026-10-19");
  assert.equal(now.amountPaid, b.depositAmount);
  assert.equal(now.remainingAmount, now.totalWithIva - b.depositAmount);
  assert.ok(now.remainingAmount > 0);
  assert.equal(now.changes[0].by, BOSS);
  assert.equal(s.stripe.calls.sessions.length + s.stripe.calls.refunds.length, 0);
  const c = await s.contractNow();
  assert.deepEqual([c.endDate, c.returnTime, c.priceTotal, c.extras], ["2026-10-19", "18:00", now.totalWithIva, ["km_unlimited"]]);
  assert.equal(s.cancelled.length, 1);
  assert.equal(s.emails.length, 1);
  // The same request again changes nothing.
  const again = await s.call(BOSS, { action: "booking_change", step: "apply", change: { endDate: "2026-10-19" }, changeId: "change-0001", confirm: true, expectedNewTotal: 1 });
  assert.equal(again.body.alreadyApplied, true);
  assert.equal(s.emails.length, 1);
});

test("staff are not held by the guest's time limits, but never take occupied or past days", async () => {
  const b = makeBooking({ startDate: "2026-10-08", endDate: "2026-10-12" }); // tomorrow
  const plan = (request, staff, blockedDates = new Set()) => planChange({ booking: b, request, nowMs: NOW, staff, blockedDates });
  assert.equal(plan({ endDate: "2026-10-13" }, false).errors[0].code, "cutoff_passed");
  assert.equal(plan({ endDate: "2026-10-13" }, true).ok, true);
  assert.equal(plan({ extraIds: [] }, true).ok, true);
  assert.equal(plan({ endDate: "2026-10-13" }, true, new Set(["2026-10-13"])).errors[0].code, "unavailable");
  assert.equal(plan({ startDate: "2026-10-05" }, true).errors[0].code, "in_past");
  assert.equal(planChange({ booking: makeBooking({ startDate: "2026-10-01", endDate: "2026-10-05" }), request: { endDate: "2026-10-09" }, nowMs: NOW, staff: true }).errors[0].code, "finished");
});

test("a cheaper trip: the owner refunds the card and may waive the retention, a manager may not", async () => {
  const b = makeBooking({ vehicleId: "alc-partner", extraIds: ["cleaning_fee"], startDate: "2026-11-02", endDate: "2026-11-09" });
  const change = { endDate: "2026-11-06" };
  const m = await setup(b);
  const no = await m.apply("partner@example.com", change);
  assert.deepEqual([no.code, no.body.code], [403, "refund_owner_only"]);
  assert.equal(m.stripe.calls.refunds.length, 0);
  assert.equal((await m.get()).endDate, "2026-11-09");
  const kept = await setup(b);
  await kept.apply(BOSS, change);
  const waived = await setup(b);
  await waived.apply(BOSS, change, { waiveRetention: true });
  assert.equal((await waived.get()).retainedTotal, 0);
  assert.ok((await kept.get()).retainedTotal > 0);
  assert.ok(waived.stripe.calls.refunds[0].amount > kept.stripe.calls.refunds[0].amount);
  // The flag means nothing in a manager's hands.
  const p1 = await m.call("partner@example.com", { action: "booking_change", step: "preview", change, waiveRetention: true });
  assert.ok(p1.body.plan.retention > 0);
});

test("another camper's booking and a signed contract are refused", async () => {
  const s = await setup(makeBooking());
  for (const body of [{ action: "booking_change", step: "preview", change: {} }, { action: "pay_link" }]) assert.equal((await s.call("partner@example.com", body)).code, 403);
  for (const status of ["guest_signed", "signed"]) {
    const c = await s.contractNow();
    await s.contracts.save({ ...c, status });
    const r = await s.apply(BOSS, { endDate: "2026-10-19" });
    assert.deepEqual([r.code, r.body.code], [409, "contract_signed"]);
  }
  assert.equal((await s.get()).endDate, "2026-10-17");
});

test("a contract already checked goes back to the check; reminders start again for new dates", async () => {
  const s = await setup(makeBooking());
  const c = await s.contractNow();
  await s.contracts.save({ ...c, status: "verified", kiosk: { x: 1 } });
  await s.apply(BOSS, { startDate: "2026-10-13", endDate: "2026-10-18" });
  const after = await s.contractNow();
  assert.deepEqual([after.status, after.kiosk, after.startDate], ["submitted", null, "2026-10-13"]);

  await s.contracts.save({ ...after, status: "pending", startDate: "2026-10-09", audit: [{ t: 1, ev: "reminder_2" }, { t: 2, ev: "booking_moved" }] });
  const sent = [];
  const run = () => runContractReminders({ store: s.contracts, provider: { invite: async () => void sent.push(1) }, nowMs: NOW });
  await run();
  await run();
  assert.equal(sent.length, 1);
});

test("money received by hand is not charged to the card again", () => {
  const b = { ...makeBooking({ startDate: "2026-11-16", endDate: "2026-11-23" }), received: [{ id: "x", amount: 40 }] };
  b.remainingAmount = 40;
  b.totalWithIva += 40;
  const { plan } = planChange({ booking: b, request: { endDate: "2026-11-26" }, nowMs: NOW });
  assert.equal(plan.settlement.type, "charge");
  assert.equal(plan.settlement.amount, plan.difference - 40);
  assert.equal(plan.newBalanceDue, 40);
});

// ── the payment link ──
const due = (o = {}) => makeBooking({ prepaymentOption: "deposit", ...o });
const handler = (store, stripe, now = NOW) => createPayHandler({ store, stripe, tokenSecret: SECRET, siteUrl, now: () => now });
async function open(url, store, stripe, now) {
  const r = res();
  await handler(store, stripe, now)({ query: { pay: new URL(url).searchParams.get("pay") } }, r);
  return r.to;
}
const paid = (b, amount, pi = "pi_2") => ({ id: `cs_${pi}`, payment_status: "paid", payment_intent: pi, amount_total: Math.round(amount * 100), metadata: { kind: "booking_balance", bookingId: b.id } });

test("the link opens Stripe for the balance of the moment; a forged one or no debt does not", async () => {
  const b = due();
  const s = await setup(b);
  const { url } = (await s.call(BOSS, { action: "pay_link" })).body;
  assert.equal(await open(url, s.store, s.stripe), "https://stripe.test/1");
  assert.equal(await open(url, s.store, s.stripe), "https://stripe.test/1");
  const [session] = s.stripe.calls.sessions;
  assert.equal(session.line_items[0].price_data.unit_amount, Math.round(b.remainingAmount * 100));
  assert.deepEqual(session.adaptive_pricing, { enabled: false });
  assert.equal(session.locale, b.language && b.language !== "uk" ? b.language : b.language ? "auto" : "es");
  assert.ok(session.line_items[0].price_data.product_data.name.endsWith(b.bookingRef));
  assert.ok(session.expires_at * 1000 - NOW >= 30 * 60_000);
  assert.ok(session.expires_at * 1000 - NOW < 24 * 3_600_000);
  assert.equal(await open(url, s.store, s.stripe, NOW + 5 * 86_400_000), "https://stripe.test/2");
  assert.equal(await open(`${url}x`, s.store, s.stripe), "https://campervlc.com/manage-booking");
  await s.store.saveBooking({ ...b, received: [{ id: "x", amount: b.remainingAmount }] });
  assert.match(await open(url, s.store, s.stripe), /manage-booking\?ref=CVLC-ABCD$/);
  assert.equal((await s.call(BOSS, { action: "pay_link" })).code, 409);
  await s.store.saveBooking({ ...b, pendingChange: { changeId: "c", expiresAt: new Date(NOW + 1000).toISOString() } });
  assert.match(await open(url, s.store, s.stripe), /manage-booking/);
});

function completing(b) {
  const store = createMemoryStore([b]);
  const stripe = fakeStripe();
  const sent = [];
  const run = (session) => completeBalancePayment(session, { store, stripe, now: () => NOW, sendEmails: async (x, e) => void sent.push(e), sendOwnerAlert: async (t) => void sent.push(t) });
  return { store, stripe, sent, run, get: async () => (await store.getBooking(b.id)).booking };
}

test("the balance is recorded once, however often Stripe repeats the event", async () => {
  const b = due();
  const s = completing(b);
  assert.equal((await s.run(paid(b, b.remainingAmount))).status, "applied");
  assert.equal((await s.run(paid(b, b.remainingAmount))).status, "duplicate");
  const now = await s.get();
  assert.equal(now.remainingAmount, 0);
  assert.equal(now.amountPaid, b.totalWithIva);
  assert.equal(now.depositAmount, b.totalWithIva);
  assert.deepEqual(now.payments.map((p) => p.paymentIntentId), ["pi_1", "pi_2"]);
  assert.equal(s.stripe.calls.refunds.length, 0);
  assert.equal(s.sent.length, 1);
});

test("what is no longer due goes back to the card: cash taken meanwhile, cancelled booking", async () => {
  const b = due();
  const cash = completing({ ...b, received: [{ id: "x", amount: 100 }] });
  await cash.run(paid(b, b.remainingAmount));
  await cash.run(paid(b, b.remainingAmount));
  assert.deepEqual(cash.stripe.calls.refunds.map((r) => r.amount), [10000]);
  assert.equal(balanceDueOf(await cash.get()), 0);
  assert.equal((await cash.get()).payments[1].amount, Math.round((b.remainingAmount - 100) * 100) / 100);
  const gone = completing({ ...b, status: "cancelled" });
  await gone.run(paid(b, b.remainingAmount));
  assert.equal(gone.stripe.calls.refunds[0].amount, Math.round(b.remainingAmount * 100));
  assert.equal((await gone.get()).amountPaid, b.depositAmount);
});

test("a refund in progress or a save conflict never loses the payment", async () => {
  const b = due();
  const locked = completing({ ...b, refundLock: { changeId: "other", at: new Date(NOW).toISOString() } });
  await assert.rejects(locked.run(paid(b, 10)));
  const s = completing(b);
  const save = s.store.saveBooking;
  let fails = 2;
  s.store.saveBooking = async (...a) => { if (fails-- > 0) throw new StoreConflictError("x"); return save.apply(s.store, a); };
  assert.equal((await s.run(paid(b, b.remainingAmount))).status, "applied");
  assert.equal((await s.get()).remainingAmount, 0);
});

test("e-mails: who changed it, the pay link only while something is due, the refund of the excess", async () => {
  const s = await setup(makeBooking());
  await s.apply(BOSS, { endDate: "2026-10-19" });
  const { b, c } = s.emails[0];
  const url = payUrl(b, { secret: SECRET, siteUrl });
  const mail = buildChangeEmails(b, c, { payUrl: url });
  assert.ok(mail.guest.html.includes(`href="${url}"`));
  assert.ok(mail.owner.html.includes(`Бронь изменена в админке (${BOSS})`));
  assert.ok(!buildChangeEmails({ ...b, remainingAmount: 0 }, c, { payUrl: url }).guest.html.includes("?pay="));
  const bal = buildBalanceEmails(b, { amount: 50, excess: 20, paymentIntentId: "pi_2" });
  assert.ok(bal.guest.html.includes("€50") && bal.guest.html.includes("€20"));
  assert.ok(bal.owner.html.includes("Лишние 20 €"));
  assert.ok(!buildBalanceEmails({ ...b, status: "cancelled" }, { amount: 0, excess: 50, paymentIntentId: "pi_2" }).owner.html.includes("Осталось взять"));
});

test("checking the data brings an older contract in line with its booking", async () => {
  const s = await setup(makeBooking());
  const c = await s.contractNow();
  // Made before extras were copied into contracts.
  await s.contracts.save({ ...c, status: "submitted", extras: [], priceTotal: 1, submission: { at: 1, data: {} } });
  const data = {
    fullName: "Ana Gil", birthDate: "1985-05-05", sex: "M", nationality: "ES", docType: "passport", docNumber: "PA1234567", docExpiry: "2031-01-01",
    country: "ES", postalCode: "46001", city: "Valencia", street: "Calle Mayor 1", phone: "+34600000000", licenseNumber: "B123", licenseCountry: "ES", licenseBSince: "2008-01-01", licenseExpiry: "2031-01-01",
  };
  const r = await s.call(BOSS, { action: "verify", id: c.id, data, checks: { name: true, document: true, birthDate: true, docExpiry: true, license: true, licenseB: true, address: true } });
  assert.equal(r.code, 200, JSON.stringify(r.body));
  const now = await s.contractNow();
  assert.deepEqual([now.extras, now.priceTotal], [["km_200"], (await s.get()).totalWithIva]);
});

test("a refund over several payments is exact to the cent, whatever the cents", () => {
  for (let c = 1; c < 100; c += 1) {
    const second = Math.round((392 - 50 - c / 100) * 100) / 100;
    const b = { payments: [{ paymentIntentId: "a", amount: 392 }, { paymentIntentId: "b", amount: second }], refunds: [] };
    const total = 392 + second;
    const { parts, unallocated } = allocateRefund(b, total);
    assert.equal(unallocated, 0, `cents ${c}`);
    assert.deepEqual(parts.map((p) => p.amount), [392, second]);
    const half = allocateRefund({ ...b, refunds: [{ paymentIntentId: "a", amount: 391.99 - c / 100 }] }, 0.01 + c / 100);
    assert.deepEqual([half.parts.length, half.unallocated], [1, 0]);
  }
});

const pendingBooking = (o = {}) => {
  const b = { ...makeBooking({ startDate: "2026-11-16", endDate: "2026-11-23" }), ...o };
  // Extended by staff earlier: 150 € of it are not paid yet.
  b.amountPaid = b.depositAmount = b.totalWithIva - 150;
  b.remainingAmount = 150;
  const { plan } = planChange({ booking: b, request: { endDate: "2026-11-24" }, nowMs: NOW });
  assert.equal(plan.settlement.type, "charge");
  b.pendingChange = { changeId: "chg_late00001", checkoutSessionId: "cs_change", expiresAt: new Date(NOW - 1000).toISOString(), plan };
  return { b, plan };
};
const changePaid = (b, plan) => ({ id: "cs_change", payment_intent: "pi_change", amount_total: Math.round(plan.settlement.amount * 100), metadata: { bookingId: b.id, changeId: "chg_late00001" } });
const lateDeps = (s) => ({ store: s.store, stripe: s.stripe, now: () => NOW, loadBlocked: async () => ({ dates: new Set() }), sendEmails: async (x, c) => void s.sent.push(c), sendOwnerAlert: async (t) => void s.sent.push(t) });

test("balance paid by link before the late event of a change payment: nothing is lost", async () => {
  const { b, plan } = pendingBooking();
  const s = completing(b);
  await s.run(paid(b, 150));
  assert.equal((await completeChangePayment(changePaid(b, plan), lateDeps(s))).status, "applied");
  assert.equal((await completeChangePayment(changePaid(b, plan), lateDeps(s))).status, "duplicate");
  const now = await s.get();
  assert.deepEqual(s.stripe.calls.refunds.map((r) => [r.payment_intent, r.amount]), [["pi_change", 15000]]);
  assert.equal(now.amountPaid, plan.newTotal);
  assert.equal(now.remainingAmount, 0);
  assert.equal(now.payments.reduce((t, p) => t + p.amount, 0), plan.newTotal);
});

test("cash marked while the change was being paid: the card gets it back", async () => {
  const { b, plan } = pendingBooking();
  const s = completing({ ...b, received: [{ id: "x", amount: 150 }] });
  await completeChangePayment(changePaid(b, plan), lateDeps(s));
  const now = await s.get();
  assert.equal(s.stripe.calls.refunds[0].amount, 15000);
  assert.equal(now.amountPaid + 150, plan.newTotal);
  assert.equal(balanceDueOf(now), 0);
});

test("the balance is accepted while an abandoned change is still open", async () => {
  const { b } = pendingBooking();
  b.pendingChange.expiresAt = new Date(NOW + 60_000).toISOString();
  const s = completing(b);
  await s.run(paid(b, 150));
  assert.equal(s.stripe.calls.refunds.length, 0);
  assert.equal((await s.get()).remainingAmount, 0);
  assert.ok((await s.get()).pendingChange);
});

test("a failed refund of the excess is made on the retry, and only then the e-mails go", async () => {
  for (const kind of ["balance", "change"]) {
    const { b, plan } = pendingBooking(kind === "balance" ? { received: [{ id: "x", amount: 150 }] } : {});
    const s = completing(b);
    if (kind === "change") await s.store.saveBooking({ ...b, received: [{ id: "x", amount: 150 }] });
    const run = () => (kind === "balance" ? s.run(paid(b, 150)) : completeChangePayment(changePaid(b, plan), lateDeps(s)));
    const { create } = s.stripe.refunds;
    s.stripe.refunds.create = async () => { throw new Error("stripe down"); };
    await assert.rejects(run());
    s.stripe.refunds.create = create;
    assert.equal(s.sent.length, 0, kind);
    assert.equal((await run()).status, "applied");
    assert.equal((await run()).status, "duplicate");
    assert.equal(s.stripe.calls.refunds.length, 1);
    assert.ok(s.sent.length >= 1);
  }
});

test("an old booking without a payment id keeps its first payment for refunds", async () => {
  const b = { ...due(), paymentIntentId: null };
  const s = completing(b);
  await s.run(paid(b, b.remainingAmount));
  assert.deepEqual((await s.get()).payments.map((p) => p.paymentIntentId), ["pi_old", "pi_2"]);
});

test("a signature of the right length but wrong letters opens nothing", async () => {
  const b = due();
  const s = await setup(b);
  const url = payUrl(b, { secret: SECRET, siteUrl });
  const last = url.at(-1) === "A" ? "B" : "A";
  for (const bad of [url.slice(0, -1) + last, `${url.slice(0, url.indexOf("ABCD") + 5)}${"ж".repeat(32)}`])
    assert.equal(await open(bad, s.store, s.stripe), "https://campervlc.com/manage-booking");
  assert.equal(s.stripe.calls.sessions.length, 0);
});

test("contracts not made from the site booking stay as typed", () => {
  const b = makeBooking({ endDate: "2026-10-19" });
  for (const source of ["yescapa", "manual", undefined]) {
    const c = { id: "x", source, status: "pending", startDate: "2026-10-12", endDate: "2026-10-17", extras: [] };
    assert.equal(followBooking(c, b), c);
  }
});

test("a draft pickup report gets the new extras; what staff typed and a signed report stay", async () => {
  const actas = createMemoryActaStore();
  const b = makeBooking();
  const contracts = createMemoryContractStore();
  await autoCreateContract(b, { store: contracts, provider: { name: "own", invite: async () => {} }, now: NOW - 1000 });
  const [c] = await contracts.list();
  await actas.save({ contractId: c.id, kind: "checkin", status: "draft", kmPlan: "200", extras: ["bike"], odometerKm: 5 });
  await syncContract({ ...b, extraIds: ["cleaning_fee", "km_unlimited", "bedding"] }, { store: contracts, actas, now: NOW });
  const { acta } = await actas.get(c.id, "checkin");
  assert.deepEqual([acta.kmPlan, acta.extras, acta.odometerKm], ["unlimited", ["bike", "bedding"], 5]);
});

test("the live webhook hands balance payments to completeBalancePayment before anything else", () => {
  const src = readFileSync(new URL("../webhook.js", import.meta.url), "utf8");
  const at = src.indexOf('kind === "booking_balance"');
  assert.ok(at > 0 && at < src.indexOf("Stripe delivers an event at least once"));
  assert.ok(src.slice(at, at + 400).includes("completeBalancePayment(session"));
});

test("the balance paid from an old tab, then a change that needs less: both payments give back what is over", async () => {
  // Paid 768 €, extended by staff to 26 Nov, 273 € due; the guest then shortens it by a day.
  const b = makeBooking({ startDate: "2026-11-16", endDate: "2026-11-26", extraIds: ["cleaning_fee"] });
  b.amountPaid = b.depositAmount = b.totalWithIva - 273;
  b.remainingAmount = 273;
  const { plan } = planChange({ booking: b, request: { endDate: "2026-11-25" }, nowMs: NOW });
  assert.equal(plan.settlement.type, "charge");
  assert.ok(plan.settlement.amount < 273);
  b.pendingChange = { changeId: "chg_late00001", checkoutSessionId: "cs_change", expiresAt: new Date(NOW + 60_000).toISOString(), plan };
  const s = completing(b);
  await s.run(paid(b, 273));
  // Stripe fails on the second of the two refunds: the repeated event finishes it.
  const { create } = s.stripe.refunds;
  let n = 0;
  s.stripe.refunds.create = async (...a) => { if (++n === 2) throw new Error("stripe down"); return create(...a); };
  await assert.rejects(completeChangePayment(changePaid(b, plan), lateDeps(s)));
  assert.equal((await completeChangePayment(changePaid(b, plan), lateDeps(s))).status, "applied");
  assert.equal((await completeChangePayment(changePaid(b, plan), lateDeps(s))).status, "duplicate");
  const now = await s.get();
  const back = s.stripe.calls.refunds.map((r) => [r.payment_intent, r.amount]);
  assert.deepEqual(back, [["pi_change", Math.round(plan.settlement.amount * 100)], ["pi_2", Math.round((273 - plan.settlement.amount) * 100)]]);
  assert.equal(now.amountPaid, plan.newTotal);
  assert.equal(now.payments.reduce((t, p) => t + p.amount, 0), plan.newTotal);
  assert.equal(now.remainingAmount, 0);
  assert.equal(now.changes.at(-1).excess, 273);
});
