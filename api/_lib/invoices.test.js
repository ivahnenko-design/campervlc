// Invoices issued from an order: numbering, sums to the cent, who may, and when.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { calculateQuote, parseIsoDate } from "../../shared/pricing.js";
import { SESSION_COOKIE, newSession, sealValue } from "./auth.js";
import { createMemoryStore } from "./store.js";
import { createMemoryContractStore } from "./contracts.js";
import { createContractHandlers } from "./contract-handlers.js";
import { autoCreateContract } from "./contract-auto.js";
import { buildInvoiceEmail, createInvoiceStore, createMemoryInvoiceStore, invoiceContent, orderOf } from "./invoices.js";
import { parseAmount } from "../../shared/amount.js";
import { buildInvoicePdf } from "./invoice-pdf.js";

const NOW = Date.UTC(2026, 11, 20, 10, 0);
const SECRET = "s";
const BOSS = "boss@example.com";
const PARTNER = "partner@example.com";
const ENV = { ADMIN_EMAILS: BOSS, MANAGER_EMAILS: `${PARTNER}:vlc-yearling` };
const CUSTOMER = { name: "Ana Gil", doc: "X1234567", street: "Calle Mayor 1", city: "46001 Valencia", country: "España" };
const cents = (n) => Math.round(n * 100);

function makeBooking(o = {}) {
  const b = {
    id: "cs_1", bookingRef: "CVLC-ABCD", status: "confirmed", createdAt: "2026-12-01T10:00:00.000Z",
    startDate: "2026-12-12", endDate: "2026-12-17", pickupTime: "10:00", returnTime: "10:00", extraIds: ["cleaning_fee", "km_200"],
    prepaymentOption: "full", paymentIntentId: "pi_1", guestEmail: "ana@example.com", guestFirstName: "Ana", guestLastName: "Gil", language: "de", ...o,
  };
  const q = calculateQuote({
    start: parseIsoDate(b.startDate), end: parseIsoDate(b.endDate), pickupTime: b.pickupTime, returnTime: b.returnTime, extraIds: b.extraIds,
    prepaymentOption: b.prepaymentOption, vehicleId: b.vehicleId, promoCode: b.promoCode, promoPct: b.promoPct, member: b.memberDiscount === true,
  });
  return { ...b, nights: q.nights, totalWithIva: q.finalTotalWithIva, depositAmount: q.depositAmount, remainingAmount: q.remainingAmount, ...o };
}
const contentOf = (b) => invoiceContent(orderOf({ bookingId: b.id }, { contracts: [], bookings: [b] }));

async function setup(bookings, { now = NOW, contract = false, invoices = createMemoryInvoiceStore() } = {}) {
  const store = createMemoryStore(bookings);
  const contracts = createMemoryContractStore();
  if (contract) for (const b of bookings) await autoCreateContract(b, { store: contracts, provider: { name: "own", invite: async () => {} }, now: NOW - 9e8 });
  const mails = [];
  const clock = { now };
  const h = createContractHandlers({
    store: contracts, provider: { name: "own", invite: async () => {} }, loadBasePdf: async () => new Uint8Array(),
    listBookings: () => store.listBookings(), bookings: store, invoices, manage: async () => ({ changeBooking: () => assert.fail("changed") }), sendInvoice: async (...a) => void mails.push(a),
    adminToken: "tok", sessionSecret: SECRET, env: ENV, secret: "otp", now: () => clock.now,
  });
  const call = async (who, { body, query = {} }) => {
    const r = { code: 0, body: null, headers: {}, setHeader: (k, v) => void (r.headers[k] = v) };
    r.status = (c) => ((r.code = c), r);
    r.json = r.send = (b) => ((r.body = b), r);
    const cookie = `${SESSION_COOKIE}=${encodeURIComponent(sealValue(newSession({ id: "u".repeat(32), email: who, name: "" }, clock.now - 1000), SECRET))}`;
    await h.admin({ method: body ? "POST" : "GET", headers: { "content-type": "application/json", cookie }, query, body }, r);
    return r;
  };
  const issue = (b, extra = {}) => call(BOSS, { body: { action: "invoice_issue", bookingId: b.id, customer: CUSTOMER, total: b.totalWithIva, ...extra } });
  return { call, issue, invoices, mails, contracts, clock };
}

test("the lines, the rounding, the base and IVA add up to the booking total to the cent", () => {
  const cases = [
    makeBooking(),
    makeBooking({ prepaymentOption: "deposit", returnTime: "18:00" }),
    makeBooking({ endDate: "2026-12-29", extraIds: ["cleaning_fee", "bedding", "towels", "pet", "km_unlimited"] }),
    makeBooking({ promoCode: "X", promoPct: 10 }),
    makeBooking({ memberDiscount: true }),
    makeBooking({ vehicleId: "alc-partner", extraIds: ["cleaning_fee", "bedding"] }),
  ];
  for (const b of cases) {
    const c = contentOf(b);
    const lines = c.lines.reduce((s, l) => s + l.qty * cents(l.price), 0);
    assert.equal(lines + cents(c.rounding), cents(c.base));
    assert.equal(cents(c.base) + cents(c.iva), cents(b.totalWithIva));
    assert.ok(c.lines.length > 1, "split into lines");
    assert.ok(Math.abs(c.rounding) <= 0.45);
  }
  assert.ok(contentOf(cases[2]).lines.filter((l) => /noche/.test(l.text)).length >= 2, "a line per season");
  assert.match(contentOf(cases[2]).lines.map((l) => l.text).join("\n"), /estancia larga/);
  assert.match(contentOf(cases[3]).lines.map((l) => l.text).join("\n"), /código promocional \(10%\)/);
  assert.match(contentOf(cases[4]).lines.map((l) => l.text).join("\n"), /cliente registrado \(5%\)/);
});

test("a price the rules do not explain becomes one line, retained nights get their own", () => {
  const b = makeBooking();
  const odd = contentOf({ ...b, totalWithIva: b.totalWithIva + 100 });
  assert.equal(odd.lines.length, 1);
  assert.equal(cents(odd.lines[0].price), cents(odd.base));
  assert.equal(odd.rounding, 0);
  const kept = contentOf({ ...b, totalWithIva: b.totalWithIva + 100, retainedTotal: 100 });
  assert.match(kept.lines.at(-1).text, /Noches canceladas/);
});

test("payments: card, by hand and refunds; one line when they do not add up", () => {
  const b = makeBooking({ prepaymentOption: "deposit" });
  const received = [
    { id: "a", amount: b.remainingAmount, method: "cash", at: "2026-12-12T09:00:00Z" },
    { id: "b", amount: 5, method: "cash", at: "2026-12-12T09:00:00Z", voidedAt: "2026-12-12T09:01:00Z" },
  ];
  const paid = contentOf({ ...b, received }).payments;
  assert.deepEqual(paid.map((p) => [p.text, p.date, p.amount]), [
    ["Señal (tarjeta, Stripe)", "2026-12-01", b.depositAmount],
    ["Efectivo", "2026-12-12", b.remainingAmount],
  ]);
  assert.deepEqual(contentOf(b).payments, [{ text: "Pagado", date: null, amount: b.totalWithIva }]);
});

test("numbers follow the ones made by hand, without gaps, and start again in the new year", async () => {
  const list = [1, 2, 3].map((n) => makeBooking({ id: `cs_${n}`, bookingRef: `CVLC-AAA${n}` }));
  const s = await setup(list);
  assert.equal((await s.issue(list[0])).body.invoice.number, "2026-013");
  assert.equal((await s.issue(list[1])).body.invoice.number, "2026-014");
  s.clock.now = Date.UTC(2026, 11, 31, 23, 30); // already 2027 in Spain
  const third = (await s.issue(list[2])).body.invoice;
  assert.deepEqual([third.number, third.date], ["2027-001", "2027-01-01"]);
  // An invoice of last year is still the invoice of its order.
  const again = await s.issue(list[0]);
  assert.deepEqual([again.body.fresh, again.body.invoice.number], [false, "2026-013"]);
});

test("pressed twice at once: one order, one invoice; two orders, two numbers", async () => {
  const a = makeBooking();
  const b = makeBooking({ id: "cs_2", bookingRef: "CVLC-EFGH" });
  const s = await setup([a, b]);
  const r = await Promise.all([s.issue(a), s.issue(a), s.issue(b)]);
  assert.ok(r.every((x) => x.code === 200));
  assert.equal(r[0].body.invoice.number, r[1].body.invoice.number);
  const saved = (await s.invoices.read(2026)).invoices.map((i) => i.number);
  assert.deepEqual(saved, ["2026-013", "2026-014"]);
});

test("many orders at the same moment: every one gets its number", async () => {
  const list = Array.from({ length: 12 }, (_, i) => makeBooking({ id: `cs_${i}`, bookingRef: `CVLC-B${i}` }));
  const s = await setup(list);
  const r = await Promise.all([...list, ...list].map((b) => s.issue(b)));
  assert.ok(r.every((x) => x.code === 200));
  const numbers = (await s.invoices.read(2026)).invoices.map((i) => i.number);
  assert.deepEqual(numbers, list.map((_, i) => `2026-0${13 + i}`));
});

test("the real store saves with the version it read, a new year only if there is no file", async () => {
  const puts = [];
  const blob = { readJson: async () => null, put: async (...a) => void puts.push(a) };
  const store = createInvoiceStore({ prefix: "x/", blob });
  await store.write(2027, [], (await store.read(2027)).etag);
  await store.write(2027, [], "v1");
  assert.deepEqual(puts.map((p) => [p[0], p[2]]), [["x/2027.json", { allowOverwrite: false }], ["x/2027.json", { ifMatch: "v1" }]]);
});

test("no invoice before the pickup day, with a balance, cancelled, tests or already made by hand", async () => {
  const cases = [
    [{ startDate: "2026-12-21", endDate: "2026-12-26" }, "not_started"],
    [{ prepaymentOption: "deposit" }, "balance_due"],
    [{ status: "cancelled" }, "cancelled"],
    [{ guestLastName: "TEST" }, "test"],
    [{ startDate: "2026-11-07", endDate: "2026-11-11" }, "made_by_hand"],
    [{ received: [{ id: "a", amount: 10, method: "cash", at: "2026-12-12T09:00:00Z" }] }, "overpaid"],
  ];
  for (const [o, code] of cases) {
    const b = makeBooking(o);
    const s = await setup([b]);
    const r = await s.issue(b);
    assert.deepEqual([r.code, r.body.code], [409, code]);
    assert.equal((await s.call(BOSS, { query: { view: "invoice", bookingId: b.id } })).body.problem, code);
    assert.equal((await s.invoices.read(2026)).invoices.length, 0);
    // The draft is always there to look at.
    assert.equal((await s.call(BOSS, { body: { action: "invoice_draft", bookingId: b.id, customer: CUSTOMER } })).code, 200);
  }
});

test("only the owner sees and issues invoices", async () => {
  const b = makeBooking();
  const s = await setup([b]);
  for (const action of ["invoice_draft", "invoice_issue", "invoice_send"])
    assert.equal((await s.call(PARTNER, { body: { action, bookingId: b.id, customer: CUSTOMER, total: b.totalWithIva } })).code, 403);
  assert.equal((await s.call(PARTNER, { query: { view: "invoice", bookingId: b.id } })).code, 403);
});

test("customer data is required and the total must be the one on the screen", async () => {
  const b = makeBooking();
  const s = await setup([b]);
  assert.equal((await s.issue(b, { customer: { ...CUSTOMER, doc: " " } })).body.code, "customer_incomplete");
  assert.equal((await s.issue(b, { total: b.totalWithIva - 1 })).body.code, "total_changed");
});

test("an order without a site booking: one line with the amount the owner confirmed", async () => {
  const s = await setup([]);
  const made = await s.call(BOSS, {
    body: { action: "create", guestName: "Ana Gil", email: "ana@example.com", source: "yescapa", bookingRef: "12345", language: "es", startDate: "2026-12-12", endDate: "2026-12-17", priceTotal: 800, vehicleId: "vlc-yearling" },
  });
  assert.equal(made.code, 201);
  const [c] = await s.contracts.list();
  const body = { action: "invoice_issue", id: c.id, customer: CUSTOMER };
  assert.equal((await s.call(BOSS, { body })).body.code, "bad_amount");
  const { invoice } = (await s.call(BOSS, { body: { ...body, total: 799.99 } })).body;
  assert.deepEqual([invoice.total, invoice.base, invoice.iva, invoice.lines.length, invoice.paidVia], [799.99, 661.15, 138.84, 1, "yescapa"]);
  assert.match(invoice.lines[0].text, /reserva Yescapa nº 12345/);
});

test("a Yescapa contract made again is still the same trip; an invoiced contract is not cancelled", async () => {
  const s = await setup([]);
  const make = async (o = {}) => {
    const r = await s.call(BOSS, {
      body: { action: "create", guestName: "Ana Gil", email: "ana@example.com", source: "yescapa", bookingRef: "12345", language: "es", startDate: "2026-12-12", endDate: "2026-12-17", priceTotal: 800, vehicleId: "vlc-yearling", ...o },
    });
    assert.equal(r.code, 201);
  };
  await make();
  const [first] = await s.contracts.list();
  await make();
  const second = (await s.contracts.list()).find((c) => c.id !== first.id);
  const issue = (id) => s.call(BOSS, { body: { action: "invoice_issue", id, customer: CUSTOMER, total: 800 } });
  assert.equal((await issue(first.id)).body.fresh, true);
  assert.deepEqual([(await issue(second.id)).body.fresh, (await issue(second.id)).body.invoice.number], [false, "2026-013"]);
  assert.equal((await s.call(BOSS, { body: { action: "cancel", id: first.id } })).body.code, "invoiced");
  // A free note in the reference of a direct rental does not join two guests.
  await make({ source: "other", bookingRef: "WhatsApp" });
  await make({ source: "other", bookingRef: "WhatsApp" });
  const direct = (await s.contracts.list()).filter((c) => c.source === "other");
  assert.deepEqual([(await issue(direct[0].id)).body.fresh, (await issue(direct[1].id)).body.fresh], [true, true]);
});

test("an invoice made from the contract alone is found once the site booking is known", () => {
  const b = makeBooking();
  const c = { id: "c1", bookingRef: b.bookingRef, status: "signed", source: "web", startDate: b.startDate, endDate: b.endDate, guestName: "Ana" };
  assert.deepEqual(orderOf({ id: "c1" }, { contracts: [c], bookings: [b] }).keys, ["b:cs_1", "c:c1"]);
});

test("amounts typed the Spanish way", () => {
  const cases = [["1.200", 1200], ["1.234,50", 1234.5], ["12.345.678", 12345678], ["1 200", 1200], ["1200", 1200], ["799,99", 799.99], ["799.9", 799.9], ["1,200", NaN], ["1.2.3", NaN], ["12.34.567", NaN], ["", NaN], ["-5", NaN], ["1e3", NaN]];
  for (const [text, want] of cases) assert.equal(parseAmount(text), want, text);
});

test("the booking and its contract are one order with one invoice", async () => {
  const b = makeBooking();
  const s = await setup([b], { contract: true });
  const [c] = await s.contracts.list();
  const first = await s.issue(b);
  const second = await s.call(BOSS, { body: { action: "invoice_issue", id: c.id, customer: CUSTOMER, total: b.totalWithIva } });
  assert.equal(second.body.invoice.number, first.body.invoice.number);
  assert.equal(second.body.fresh, false);
});

test("an invoiced booking takes no more payment marks or changes", async () => {
  const b = makeBooking();
  const s = await setup([b]);
  await s.issue(b);
  const r = await s.call(BOSS, { body: { action: "payment_void", bookingId: b.id, paymentId: "x".repeat(16) } });
  assert.deepEqual([r.code, r.body.code], [409, "invoiced"]);
  const change = await s.call(BOSS, { body: { action: "booking_change", step: "preview", bookingId: b.id, change: { endDate: "2026-12-18" } } });
  assert.deepEqual([change.code, change.body.code], [409, "invoiced"]);
});

test("sent only by the button, once per press, to the address of the order", async () => {
  const b = makeBooking();
  const s = await setup([b]);
  const send = (sendId) => s.call(BOSS, { body: { action: "invoice_send", bookingId: b.id, sendId, email: "other@example.com" } });
  assert.equal((await send("a".repeat(32))).code, 404);
  await s.issue(b);
  assert.equal(s.mails.length, 0);
  await send("a".repeat(32));
  const r = await send("a".repeat(32));
  assert.equal(s.mails.length, 1);
  assert.equal(s.mails[0][2].email, "ana@example.com");
  assert.equal(r.body.invoice.sent.length, 1);
  assert.equal((await s.invoices.read(2026)).invoices[0].sent[0].to, "ana@example.com");
});

test("the email is in the guest's language, without a dash, with the PDF", () => {
  for (const language of ["es", "en", "de", "it", "nl", "pl", "fr", "ru", "uk", "pt"]) {
    const m = buildInvoiceEmail({ number: "2026-013", rental: { startDate: "2026-12-12", endDate: "2026-12-17" } }, new Uint8Array([1]), { email: "a@example.com", language }, { owner: "o@example.com" });
    assert.match(m.subject, /2026-013/);
    assert.doesNotMatch(m.subject + m.text, /[—–]/);
    assert.equal(m.attachments[0].filename, "Factura-2026-013.pdf");
  }
});

test("the PDF: same bytes every time, any European name, long invoices take a second page", async () => {
  const invoice = { number: "2026-013", date: "2026-12-20", issuedAt: NOW, customer: { ...CUSTOMER, name: "Żaneta Łukasiewicz Čapek 株 Іван", street: "x".repeat(150) }, ...contentOf(makeBooking()) };
  const [a, b] = [await buildInvoicePdf(invoice), await buildInvoicePdf(invoice)];
  assert.deepEqual(a, b);
  assert.equal((await PDFDocument.load(a)).getPageCount(), 1);
  const long = await buildInvoicePdf({ ...invoice, lines: Array.from({ length: 30 }, () => invoice.lines[0]) });
  assert.ok((await PDFDocument.load(long)).getPageCount() > 1);
});
