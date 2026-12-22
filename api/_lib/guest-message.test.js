import { test } from "node:test";
import assert from "node:assert/strict";
import { SESSION_COOKIE, newSession, sealValue } from "./auth.js";
import { createContractHandlers } from "./contract-handlers.js";
import { createMemoryContractStore } from "./contracts.js";
import { postToResend } from "./email.js";
import { buildGuestMessage, cleanMessage, sendGuestMessage } from "./guest-message.js";

const SECRET = "session-secret";
const ENV = { ADMIN_EMAILS: "boss@example.com", MANAGER_EMAILS: "partner@example.com:alc-partner" };
const VLC = "aaaaaaaaaaaa";
const ALC = "cccccccccccc";
const CONTRACTS = [
  { id: VLC, vehicleId: "vlc-yearling", status: "signed", guestName: "Ann", email: "ann@example.com", language: "de", bookingRef: "", startDate: "2027-01-01", endDate: "2027-01-03", audit: [] },
  { id: ALC, vehicleId: "alc-partner", status: "pending", guestName: "Pat", email: "pat@example.com", language: "es", bookingRef: "", startDate: "2027-03-01", endDate: "2027-03-03", audit: [] },
];
const BOOKINGS = [
  { id: "cs_vlc", vehicleId: "vlc-yearling", status: "confirmed", startDate: "2027-05-01", endDate: "2027-05-04", guestEmail: "web@example.com" },
  { id: "cs_none", vehicleId: "vlc-yearling", status: "confirmed", startDate: "2027-05-01", endDate: "2027-05-04", guestEmail: "" },
];
const FORM = { action: "message", subject: "Pickup", text: "Hello", sendId: "0123456789abcdef" };

function setup({ fail = false } = {}) {
  const store = createMemoryContractStore(CONTRACTS.map((c) => structuredClone(c)));
  const sent = [];
  const h = createContractHandlers({
    store,
    provider: { name: "own", invite: async () => {} },
    listBookings: async () => BOOKINGS,
    sendMessage: async (target, message, { staff }) => {
      if (fail) throw new Error("Resend 500");
      sent.push({ to: target.email, language: target.language, ...message, by: staff.email });
    },
    sessionSecret: SECRET,
    env: ENV,
    secret: "otp",
    now: () => 2_000,
  });
  const get = async (query) => {
    const r = { code: 0, body: null, setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
    const cookie = `${SESSION_COOKIE}=${encodeURIComponent(sealValue(newSession({ id: "u".repeat(32), email: "boss@example.com", name: "" }, 1_000), SECRET))}`;
    await h.admin({ method: "GET", headers: { cookie }, query }, r);
    return r;
  };
  const post = async (email, body) => {
    const r = { code: 0, body: null, setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
    const cookie = `${SESSION_COOKIE}=${encodeURIComponent(sealValue(newSession({ id: "u".repeat(32), email, name: "" }, 1_000), SECRET))}`;
    await h.admin({ method: "POST", headers: { cookie, "content-type": "application/json" }, query: {}, body }, r);
    return r;
  };
  return { post, get, sent, store };
}

test("message: goes to the address of the order, never to one from the request", async () => {
  const { post, sent, store } = setup();
  const r = await post("boss@example.com", { ...FORM, id: VLC, to: "evil@example.com", email: "evil@example.com" });
  assert.equal(r.code, 200);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "ann@example.com");
  assert.equal(sent[0].language, "de");
  const { contract } = await store.get(VLC);
  assert.deepEqual(contract.audit, [{ t: 2_000, ev: "message", by: "boss@example.com", subject: "Pickup", sendId: FORM.sendId }]);
});

test("message: a site booking without a contract", async () => {
  const { post, sent } = setup();
  assert.equal((await post("boss@example.com", { ...FORM, bookingId: "cs_vlc" })).code, 200);
  assert.equal(sent[0].to, "web@example.com");
  assert.equal((await post("boss@example.com", { ...FORM, bookingId: "cs_none" })).body.code, "no_email");
  assert.equal((await post("boss@example.com", { ...FORM, bookingId: "nope" })).code, 404);
  assert.equal(sent.length, 1);
});

test("message: a manager writes to the guests of their camper only", async () => {
  const { post, sent } = setup();
  assert.equal((await post("partner@example.com", { ...FORM, id: VLC })).code, 403);
  assert.equal((await post("partner@example.com", { ...FORM, bookingId: "cs_vlc" })).code, 403);
  assert.equal((await post("guest@example.com", { ...FORM, id: ALC })).code, 401);
  assert.equal(sent.length, 0);
  assert.equal((await post("partner@example.com", { ...FORM, id: ALC })).code, 200);
  assert.equal(sent[0].by, "partner@example.com");
});

test("message: empty or too long fields are refused, nothing is sent", async () => {
  const { post, sent } = setup();
  for (const bad of [{ subject: " " }, { subject: "x".repeat(151) }, { text: "\n " }, { text: "x".repeat(5001) }, { sendId: "" }]) {
    assert.equal((await post("boss@example.com", { ...FORM, id: VLC, ...bad })).code, 400, JSON.stringify(bad).slice(0, 40));
  }
  assert.equal(sent.length, 0);
});

test("message: a mail failure is reported and leaves no trace in the history", async () => {
  const { post, store } = setup({ fail: true });
  const r = await post("boss@example.com", { ...FORM, id: VLC });
  assert.equal(r.code, 502);
  assert.equal(r.body.code, "mail_failed");
  assert.deepEqual((await store.get(VLC)).contract.audit, []);
});

test("message: sent but not recorded still counts as sent", async () => {
  const { post, sent, store } = setup();
  store.save = async () => {
    throw new Error("precondition failed");
  };
  assert.equal((await post("boss@example.com", { ...FORM, id: VLC })).code, 200);
  assert.equal(sent.length, 1);
});

test("buildGuestMessage: escaped text, line breaks, replies and copy to the owner", () => {
  const msg = { subject: "Hi <b>", text: "One <script>\nTwo\n\nThree" };
  const m = buildGuestMessage({ email: "g@example.com", language: "it" }, msg, { staff: { role: "owner", email: "boss@example.com" }, owner: "box@example.com" });
  assert.equal(m.to, "g@example.com");
  assert.equal(m.bcc, "box@example.com");
  assert.deepEqual(m.reply_to, ["box@example.com"]);
  assert.ok(!m.html.includes("<script>") && !m.html.includes("Hi <b>"));
  assert.match(m.html, /One &lt;script&gt;<br>Two<\/p><p [^>]*>Three<\/p>/);
  assert.match(m.html, /<html lang="it">/);
  const byManager = buildGuestMessage({ email: "g@example.com" }, msg, { staff: { role: "manager", email: "p@example.com" }, owner: "box@example.com" });
  assert.deepEqual(byManager.reply_to, ["p@example.com", "box@example.com"]);
});

test("postToResend: the idempotency key goes in the header", async () => {
  let headers;
  const fetchImpl = async (_url, init) => ((headers = init.headers), { ok: true, json: async () => ({}) });
  await postToResend({ to: "a" }, { fetchImpl, idempotencyKey: "k1" });
  assert.equal(headers["Idempotency-Key"], "k1");
  await postToResend({ to: "a" }, { fetchImpl });
  assert.equal("Idempotency-Key" in headers, false);
});

test("message: a repeat after a lost answer is neither sent nor recorded again", async () => {
  const { post, sent, store } = setup();
  assert.equal((await post("boss@example.com", { ...FORM, id: VLC })).code, 200);
  assert.equal((await post("boss@example.com", { ...FORM, id: VLC })).code, 200);
  assert.equal(sent.length, 1);
  assert.equal((await store.get(VLC)).contract.audit.length, 1);
  assert.equal((await post("boss@example.com", { ...FORM, id: VLC, sendId: "fedcba9876543210" })).code, 200);
  assert.equal(sent.length, 2);
});

test("message: the history note never overwrites a contract that changed meanwhile", async () => {
  const { post, store } = setup();
  const { etag } = await store.get(VLC);
  const save = store.save;
  let used;
  store.save = async (contract, opts) => ((used = opts?.etag), save.call(store, contract, opts));
  await post("boss@example.com", { ...FORM, id: VLC });
  assert.ok(etag);
  assert.equal(used, etag);
});

test("message: the order history shows who wrote and the subject", async () => {
  const { post, get } = setup();
  await post("boss@example.com", { ...FORM, id: VLC });
  const { audit } = (await get({ id: VLC, detail: "1" })).body.contract;
  assert.deepEqual(audit, [{ t: 2_000, ev: "message", by: "boss@example.com", subject: "Pickup" }]);
});

test("cleanMessage: a line break in the subject becomes a space", () => {
  assert.equal(cleanMessage({ ...FORM, subject: " Hi\r\nBcc: x@example.com " }).subject, "Hi Bcc: x@example.com");
});

test("sendGuestMessage: the sendId is the idempotency key", async () => {
  const calls = [];
  const send = async (body, opts) => calls.push({ to: body.to, opts });
  await sendGuestMessage({ email: "g@example.com" }, FORM, { staff: { role: "owner" }, send });
  assert.deepEqual(calls, [{ to: "g@example.com", opts: { idempotencyKey: `guest-message/${FORM.sendId}` } }]);
});
