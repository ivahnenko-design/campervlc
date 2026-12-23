// Audit 2026-12-06: a manager (MANAGER_EMAILS "x:alc-partner") sees and changes only the
// records of his campers, server side, in every admin view and action; the owner sees all.
import { test } from "node:test";
import assert from "node:assert/strict";
import { SESSION_COOKIE, newSession, sealValue } from "./auth.js";
import { createMemoryContractStore } from "./contracts.js";
import { createContractHandlers } from "./contract-handlers.js";
import { createActaHandler } from "./acta-handlers.js";
import { createMemoryActaStore, newActa } from "./actas.js";
import { bookingOfContract, staffVehicles, resolveStaff } from "./staff.js";

const ENV = { ADMIN_EMAILS: "boss@example.com", MANAGER_EMAILS: "partner@example.com:alc-partner" };
const SECRET = "session-secret";
const cookieFor = (email) =>
  `${SESSION_COOKIE}=${encodeURIComponent(sealValue(newSession({ id: "u".repeat(32), email, name: "" }, 1_000), SECRET))}`;
const as = (email) => ({ cookie: cookieFor(email), "content-type": "application/json" });

function res() {
  const r = { code: 0, body: null, headers: {} };
  r.status = (c) => ((r.code = c), r);
  r.json = (b) => ((r.body = b), r);
  r.send = (b) => ((r.body = b), r);
  r.setHeader = (k, v) => (r.headers[k] = v);
  return r;
}

const signedData = { fullName: "Guest", docType: "passport", docNumber: "P1" };
const CONTRACTS = [
  // Valencia (McLouis), with a site booking and a card.
  { id: "aaaaaaaaaaaa", vehicleId: "vlc-yearling", status: "signed", number: "2026-01", guestName: "Ann", email: "a@x.com", bookingRef: "CVLC-AAAA", startDate: "2027-01-01", endDate: "2027-01-03", createdAt: 3, audit: [], signed: { at: 5, data: signedData } },
  // Alicante (Knaus) contract that (wrongly) carries the Valencia booking reference.
  { id: "cccccccccccc", vehicleId: "alc-partner", status: "signed", number: "2026-02", guestName: "Pat", email: "p@x.com", bookingRef: "CVLC-AAAA", startDate: "2027-03-01", endDate: "2027-03-03", createdAt: 1, audit: [], signed: { at: 6, data: signedData } },
];
const BOOKINGS = [
  { id: "cs_1", bookingRef: "CVLC-AAAA", status: "confirmed", startDate: "2027-01-01", endDate: "2027-01-03", paymentIntentId: "pi_vlc", guestFirstName: "Ann", nps: { score: 9, at: "2027-01-05" } },
  { id: "cs_2", vehicleId: "alc-partner", bookingRef: "CVLC-BBBB", status: "confirmed", startDate: "2027-03-01", endDate: "2027-03-03", paymentIntentId: "pi_alc", guestFirstName: "Pat", nps: { score: 7, at: "2027-03-05" } },
];

function setup() {
  const store = createMemoryContractStore(CONTRACTS.map((c) => structuredClone(c)));
  const cardsAsked = [];
  const actas = createMemoryActaStore();
  const h = createContractHandlers({
    store,
    provider: { name: "own", invite: async () => {} },
    loadBasePdf: async () => new Uint8Array(),
    listBookings: async () => BOOKINGS,
    cardOf: async (pi) => (cardsAsked.push(pi), { brand: "visa", last4: pi === "pi_vlc" ? "1111" : "2222", holder: "H" }),
    actas,
    adminToken: "tok",
    sessionSecret: SECRET,
    env: ENV,
    secret: "otp",
    now: () => 2_000,
  });
  const call = async (headers, method, query = {}, body) => {
    const r = res();
    await h.admin({ method, headers, query, body }, r);
    return r;
  };
  const actaHandler = createActaHandler({ actas, contracts: store, listBookings: async () => BOOKINGS, adminToken: "tok", sessionSecret: SECRET, env: ENV, now: () => 2_000 });
  const callActa = async (headers, method, query = {}, body) => {
    const r = res();
    await actaHandler({ method, headers, query, body }, r);
    return r;
  };
  return { store, call, callActa, cardsAsked, actas };
}

test("a manager's camper list is their own", () => {
  const partner = resolveStaff("partner@example.com", ENV);
  assert.deepEqual(staffVehicles(partner).map((v) => v.id), ["alc-partner"]);
  assert.deepEqual(staffVehicles(resolveStaff("boss@example.com", ENV)).map((v) => v.id), ["vlc-yearling", "alc-partner"]); // owner: active ones
  assert.deepEqual(staffVehicles(null), []);
});

test("view=me: the manager gets his camper and no staff list", async () => {
  const { call } = setup();
  const me = await call(as("partner@example.com"), "GET", { view: "me" });
  assert.equal(me.body.role, "manager");
  assert.deepEqual(me.body.vehicles.map((v) => v.id), ["alc-partner"]);
  assert.equal(me.body.staff, null);
  assert.equal(me.body.hasSignature, false);
});

test("contracts, bookings and guest reviews: only the manager's camper", async () => {
  const { call } = setup();
  const p = as("partner@example.com");
  assert.deepEqual((await call(p, "GET")).body.contracts.map((c) => c.id), ["cccccccccccc"]);
  assert.deepEqual((await call(p, "GET", { view: "bookings" })).body.bookings.map((b) => b.id), ["cs_2"]);
  assert.deepEqual((await call(p, "GET", { view: "reviews" })).body.reviews.map((r) => r.id), ["cs_2"]);
  const boss = as("boss@example.com");
  assert.equal((await call(boss, "GET", { view: "reviews" })).body.reviews.length, 2);
});

test("rental register: no Valencia booking or card on an Alicante contract with the same reference", async () => {
  const { call, cardsAsked } = setup();
  const reg = await call(as("partner@example.com"), "GET", { view: "register" });
  assert.equal(reg.code, 200);
  assert.equal(reg.body.rows.length, 1);
  const flat = JSON.stringify(reg.body.rows);
  assert.ok(!flat.includes("1111"), "Valencia card must not show");
  assert.ok(!cardsAsked.includes("pi_vlc"), "Valencia payment must not even be looked up");
  // The owner's register keeps the Valencia card on the Valencia contract.
  const own = await call(as("boss@example.com"), "GET", { view: "register" });
  assert.equal(own.body.rows.length, 2);
  assert.ok(JSON.stringify(own.body.rows).includes("1111"));
});

test("bookingOfContract matches reference AND camper", () => {
  assert.equal(bookingOfContract(CONTRACTS[0], BOOKINGS)?.id, "cs_1");
  assert.equal(bookingOfContract(CONTRACTS[1], BOOKINGS), null);
  assert.equal(bookingOfContract({ vehicleId: "alc-partner", bookingRef: "CVLC-BBBB" }, BOOKINGS)?.id, "cs_2");
  assert.equal(bookingOfContract({ bookingRef: "" }, BOOKINGS), null);
});

test("owner-only views and actions are refused to the manager", async () => {
  const { call } = setup();
  const p = as("partner@example.com");
  for (const view of ["calendar", "ses-ping"]) assert.equal((await call(p, "GET", { view })).code, 403, view);
  assert.equal((await call(p, "GET", { view: "blob-check", id: "cccccccccccc" })).code, 403);
  for (const action of ["register_history", "delete"]) {
    assert.equal((await call(p, "POST", {}, { action, id: "cccccccccccc", rows: [], signature: "x" })).code, 403, action);
  }
});

test("Valencia records: every read and change by the manager is refused", async () => {
  const { call } = setup();
  const p = as("partner@example.com");
  const vlc = "aaaaaaaaaaaa";
  assert.equal((await call(p, "GET", { id: vlc, detail: "1" })).code, 403);
  assert.equal((await call(p, "GET", { id: vlc, pdf: "1" })).code, 403);
  assert.equal((await call(p, "GET", { id: vlc, doc: "idFront" })).code, 403);
  for (const action of ["resend", "cancel", "docs_hold", "send_signed", "ses_send", "ses_check", "verify", "unverify", "kiosk", "countersign", "doc", "draft"]) {
    assert.equal((await call(p, "POST", {}, { action, id: vlc })).code, 403, action);
  }
});

test("a manager can not tie a new contract to a Valencia booking reference", async () => {
  const { call } = setup();
  const p = as("partner@example.com");
  const invite = { action: "create", guestName: "Zed Z", email: "z@x.com", startDate: "2027-05-01", endDate: "2027-05-03", vehicleId: "alc-partner" };
  assert.equal((await call(p, "POST", {}, { ...invite, bookingRef: "cvlc-aaaa" })).code, 403);
  // Their own reference passes this check.
  const own = await call(p, "POST", {}, { ...invite, bookingRef: "CVLC-BBBB" });
  assert.notEqual(own.code, 403);
  assert.notEqual(own.body.code, "vehicle_invalid");
});

test("handover reports: summary and every action only on the manager's camper", async () => {
  const { callActa, actas } = setup();
  await actas.save(newActa(CONTRACTS[0], "checkin", { vehicleId: "vlc-yearling", now: 1 }));
  await actas.save(newActa(CONTRACTS[1], "checkin", { vehicleId: "alc-partner", now: 1 }));
  const p = as("partner@example.com");
  const sum = await callActa(p, "GET", { view: "summary" });
  assert.deepEqual(sum.body.actas.map((a) => a.contractId), ["cccccccccccc"]);
  assert.equal((await callActa(p, "GET", { contractId: "aaaaaaaaaaaa" })).code, 403);
  assert.equal((await callActa(p, "GET", { contractId: "aaaaaaaaaaaa", kind: "checkin", pdf: "1" })).code, 403);
  for (const action of ["save", "photo", "photo_delete", "sign", "email"]) {
    assert.equal((await callActa(p, "POST", {}, { action, contractId: "aaaaaaaaaaaa", kind: "checkout" })).code, 403, action);
  }
  assert.equal((await callActa(p, "GET", { contractId: "cccccccccccc" })).code, 200);
  assert.equal((await callActa(as("boss@example.com"), "GET", { view: "summary" })).body.actas.length, 2);
});

test("my signature: a manager saves and sees their own, never the company's", async () => {
  const { call, store } = setup();
  const p = as("partner@example.com");
  const png = Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), Buffer.alloc(600, 1)]);
  await store.putOwnerSignature(Buffer.from("company"));
  assert.equal((await call(p, "GET", { view: "my-signature" })).code, 404);
  const saved = await call(p, "POST", {}, { action: "my_signature", signature: `data:image/png;base64,${png.toString("base64")}` });
  assert.equal(saved.code, 200, JSON.stringify(saved.body));
  assert.equal((await call(p, "GET", { view: "me" })).body.hasSignature, true);
  assert.equal(String(await store.getOwnerSignature()), "company");
});
