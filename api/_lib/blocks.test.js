// Days closed by hand in /gestor: a manager closes and opens only his camper's days, never over
// a paid booking or a checkout in progress.
import { test } from "node:test";
import assert from "node:assert/strict";
import { SESSION_COOKIE, newSession, sealValue } from "./auth.js";
import { createMemoryContractStore } from "./contracts.js";
import { createContractHandlers } from "./contract-handlers.js";
import { blockedDays, createMemoryBlockStore, newBlock } from "./blocks.js";

const NOW = Date.UTC(2027, 0, 10, 12);
const SECRET = "session-secret";
const ENV = { ADMIN_EMAILS: "boss@example.com", MANAGER_EMAILS: "partner@example.com:alc-partner" };
const BOOKINGS = [
  { id: "a", vehicleId: "alc-partner", status: "confirmed", startDate: "2027-03-01", endDate: "2027-03-04" },
  { id: "b", vehicleId: "alc-partner", status: "cancelled", startDate: "2027-04-01", endDate: "2027-04-04" },
  // Date change being paid right now, and one whose payment page expired.
  { id: "d", vehicleId: "alc-partner", status: "confirmed", startDate: "2027-07-01", endDate: "2027-07-02", pendingChange: { expiresAt: new Date(NOW + 60_000).toISOString(), plan: { after: { startDate: "2027-07-10", endDate: "2027-07-12" } } } },
  { id: "e", vehicleId: "alc-partner", status: "confirmed", startDate: "2027-08-01", endDate: "2027-08-02", pendingChange: { expiresAt: new Date(NOW - 60_000).toISOString(), plan: { after: { startDate: "2027-08-10", endDate: "2027-08-12" } } } },
  { id: "c", vehicleId: "vlc-yearling", status: "confirmed", startDate: "2027-05-01", endDate: "2027-05-04" },
];

function setup(listBookings = async () => BOOKINGS) {
  const blocks = createMemoryBlockStore([{ id: "v".repeat(16), vehicleId: "vlc-yearling", startDate: "2027-02-01", endDate: "2027-02-02", note: "", by: "boss@example.com" }]);
  const h = createContractHandlers({
    store: createMemoryContractStore([]),
    provider: { name: "own", invite: async () => {} },
    loadBasePdf: async () => new Uint8Array(),
    listBookings,
    blocks,
    heldDays: async (v) => new Set(v === "alc-partner" ? ["2027-06-10"] : []),
    adminToken: "tok",
    sessionSecret: SECRET,
    env: ENV,
    secret: "otp",
    now: () => NOW,
  });
  return async (email, method, { query = {}, body } = {}) => {
    const r = { code: 0, body: null, setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
    const headers = { "content-type": "application/json" };
    if (email) headers.cookie = `${SESSION_COOKIE}=${encodeURIComponent(sealValue(newSession({ id: "u".repeat(32), email, name: "" }, NOW), SECRET))}`;
    await h.admin({ method, headers, query: { scope: "admin", ...query }, body }, r);
    return r;
  };
}
const P = "partner@example.com";
const add = (startDate, endDate, vehicleId = "alc-partner") => ({ body: { action: "block_add", vehicleId, startDate, endDate, note: " taller  " } });

test("a manager closes his camper's days, sees them and opens them again", async () => {
  const call = setup();
  const r = await call(P, "POST", add("2027-02-10", "2027-02-12"));
  assert.equal(r.code, 201);
  const { blocks } = (await call(P, "GET", { query: { view: "blocks" } })).body;
  assert.deepEqual(blocks, [{ id: r.body.id, vehicleId: "alc-partner", startDate: "2027-02-10", endDate: "2027-02-12", note: "taller" }]);
  assert.equal((await call(P, "POST", { body: { action: "block_remove", id: r.body.id } })).code, 200);
  assert.deepEqual((await call(P, "GET", { query: { view: "blocks" } })).body.blocks, []);
});

test("another camper's days are out of reach; no session, no access", async () => {
  const call = setup();
  assert.equal((await call(P, "POST", add("2027-02-10", "2027-02-12", "vlc-yearling"))).code, 403);
  assert.equal((await call(P, "POST", { body: { action: "block_remove", id: "v".repeat(16) } })).code, 403);
  assert.equal((await call(null, "POST", add("2027-02-10", "2027-02-12"))).code, 401);
  assert.equal((await call("boss@example.com", "GET", { query: { view: "blocks" } })).body.blocks.length, 1);
});

test("never over a paid booking or a checkout in progress; a cancelled booking does not count", async () => {
  const call = setup();
  const r = await call(P, "POST", add("2027-03-04", "2027-03-06"));
  assert.equal(r.code, 409);
  assert.deepEqual(r.body.dates, ["2027-03-04"]);
  assert.equal((await call(P, "POST", add("2027-06-09", "2027-06-11"))).code, 409);
  assert.deepEqual((await call(P, "POST", add("2027-07-12", "2027-07-14"))).body.dates, ["2027-07-12"]);
  assert.equal((await call(P, "POST", add("2027-08-10", "2027-08-12"))).code, 201);
  assert.equal((await call(P, "POST", add("2027-04-01", "2027-04-04"))).code, 201);
  assert.equal((await call(P, "POST", add("2027-05-01", "2027-05-04"))).code, 201); // McLouis booking
});

test("bad dates are refused with a code", () => {
  const mk = (startDate, endDate, vehicleId = "alc-partner") => () => newBlock({ vehicleId, startDate, endDate }, { now: NOW });
  assert.throws(mk("2027-02-12", "2027-02-10"), { code: "dates_invalid" });
  assert.throws(mk("2027-02-30", "2027-03-02"), { code: "dates_invalid" });
  assert.throws(mk("2027-01-01", "2027-01-09"), { code: "dates_past" });
  assert.throws(mk("2027-02-01", "2028-02-01"), { code: "dates_too_long" });
  assert.throws(mk("2027-02-01", "2027-02-02", "nope"), { code: "vehicle_invalid" });
  assert.deepEqual([...blockedDays([mk("2027-02-01", "2027-02-02")()], "alc-partner")], ["2027-02-01", "2027-02-02"]);
});
