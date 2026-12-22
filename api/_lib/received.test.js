import { test } from "node:test";
import assert from "node:assert/strict";
import { balanceDueOf, allocateRefund, amountPaidOf, overpaidOf } from "../../shared/booking-changes.js";
import { SESSION_COOKIE, newSession, sealValue } from "./auth.js";
import { createContractHandlers } from "./contract-handlers.js";
import { createMemoryContractStore } from "./contracts.js";
import { sendSubmittedEmail } from "./contract-email.js";
import { buildChangeEmails } from "./email.js";
import { bookingView } from "./manage.js";
import { voidReceived } from "./received.js";
import { StoreConflictError, createMemoryStore } from "./store.js";

const SECRET = "session-secret";
const ENV = { ADMIN_EMAILS: "boss@example.com", MANAGER_EMAILS: "partner@example.com:alc-partner" };
const booking = (over = {}) => ({
  id: "cs_vlc", vehicleId: "vlc-yearling", bookingRef: "CVLC-AAAA", status: "confirmed", startDate: "2027-05-01", endDate: "2027-05-04",
  totalWithIva: 1000, depositAmount: 500, amountPaid: 500, remainingAmount: 500, paymentIntentId: "pi_1", guestEmail: "g@example.com", ...over,
});
const ADD = { action: "payment_add", bookingId: "cs_vlc", paymentId: "0123456789abcdef", amount: 500, method: "cash", note: "" };

function setup(rows = [booking(), booking({ id: "cs_alc", vehicleId: "alc-partner", bookingRef: "CVLC-BBBB" })]) {
  const bookings = createMemoryStore(rows);
  const h = createContractHandlers({
    store: createMemoryContractStore([]),
    provider: { name: "own", invite: async () => {} },
    listBookings: () => bookings.listBookings(),
    bookings,
    sessionSecret: SECRET,
    env: ENV,
    secret: "otp",
    now: () => Date.parse("2027-05-01T09:00:00Z"),
  });
  const call = async (email, method, body, query = {}) => {
    const r = { code: 0, body: null, setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
    const cookie = `${SESSION_COOKIE}=${encodeURIComponent(sealValue(newSession({ id: "u".repeat(32), email, name: "" }, Date.parse("2027-05-01T08:00:00Z")), SECRET))}`;
    await h.admin({ method, headers: { cookie, "content-type": "application/json" }, query, body }, r);
    return r;
  };
  return { bookings, post: (email, body) => call(email, "POST", body), list: async (email) => (await call(email, "GET", null, { view: "bookings" })).body.bookings };
}

test("received: the balance goes down everywhere, the card money stays as it was", async () => {
  const { bookings, post, list } = setup();
  assert.equal((await post("boss@example.com", { ...ADD, amount: 200.5, note: " en mano " })).code, 200);
  const { booking: b } = await bookings.getBooking("cs_vlc");
  assert.deepEqual(b.received, [{ id: ADD.paymentId, amount: 200.5, method: "cash", note: "en mano", at: "2027-05-01T09:00:00.000Z", by: "boss@example.com" }]);
  assert.equal(b.remainingAmount, 500);
  assert.equal(amountPaidOf(b), 500);
  assert.deepEqual(allocateRefund(b, 700), { parts: [{ paymentIntentId: "pi_1", amount: 500 }], unallocated: 200 });
  assert.equal(balanceDueOf(b), 299.5);
  assert.equal(bookingView(b, Date.parse("2027-04-01T00:00:00Z")).balanceDue, 299.5);
  const row = (await list("boss@example.com")).find((x) => x.id === "cs_vlc");
  assert.equal(row.remainingAmount, 299.5);
  assert.equal(row.received.length, 1);
});

test("received: a repeated request is one entry", async () => {
  const { bookings, post } = setup();
  await post("boss@example.com", ADD);
  assert.equal((await post("boss@example.com", ADD)).code, 200);
  assert.equal((await bookings.getBooking("cs_vlc")).booking.received.length, 1);
});

test("received: wrong input changes nothing", async () => {
  const { bookings, post } = setup([booking(), booking({ id: "cs_off", status: "cancelled" })]);
  for (const [bad, code] of [
    [{ amount: 0 }, "bad_amount"], [{ amount: -5 }, "bad_amount"], [{ amount: "x" }, "bad_amount"], [{ amount: 1.005 }, "bad_amount"],
    [{ amount: 500.01 }, "too_much"], [{ method: "gold" }, "bad_method"], [{ paymentId: "" }, "bad_payment_id"],
    [{ bookingId: "cs_off" }, "booking_cancelled"], [{ bookingId: "../x" }, "not_found"],
  ]) {
    assert.equal((await post("boss@example.com", { ...ADD, ...bad })).body.code, code, JSON.stringify(bad));
  }
  assert.equal((await bookings.getBooking("cs_vlc")).booking.received, undefined);
});

test("received: a manager marks and voids only the bookings of their camper", async () => {
  const { bookings, post } = setup();
  assert.equal((await post("partner@example.com", ADD)).code, 403);
  assert.equal((await post("partner@example.com", { ...ADD, bookingId: "cs_alc" })).code, 200);
  // the answer names the manager, but not the owner's address
  const second = { ...ADD, bookingId: "cs_alc", paymentId: "a".repeat(16), amount: 1 };
  await post("boss@example.com", { action: "payment_void", bookingId: "cs_alc", paymentId: ADD.paymentId });
  const answer = (await post("partner@example.com", second)).body.booking.received;
  assert.deepEqual(answer.map((p) => [p.by, p.voidedBy]), [["partner@example.com", "коллега"], ["partner@example.com", undefined]]);
  await post("boss@example.com", ADD);
  assert.equal((await post("partner@example.com", { action: "payment_void", bookingId: "cs_vlc", paymentId: ADD.paymentId })).code, 403);
  assert.equal(balanceDueOf((await bookings.getBooking("cs_vlc")).booking), 0);
});

test("received: a voided entry stays in the record and gives the balance back", async () => {
  const { bookings, post } = setup();
  await post("boss@example.com", ADD);
  const undo = { action: "payment_void", bookingId: "cs_vlc", paymentId: ADD.paymentId };
  assert.equal((await post("boss@example.com", undo)).code, 200);
  assert.equal((await post("boss@example.com", undo)).code, 200);
  const { booking: b } = await bookings.getBooking("cs_vlc");
  assert.equal(b.received.length, 1);
  assert.equal(b.received[0].voidedBy, "boss@example.com");
  assert.equal(balanceDueOf(b), 500);
  assert.equal((await post("boss@example.com", { ...undo, paymentId: "f".repeat(16) })).code, 404);
});

test("received: a change saved in between is kept", async () => {
  const { bookings, post } = setup();
  const save = bookings.saveBooking;
  let first = true;
  bookings.saveBooking = async (b, opts) => {
    if (first) {
      first = false;
      await save.call(bookings, booking({ extraIds: ["towels"] }));
      throw new StoreConflictError(b.id);
    }
    return save.call(bookings, b, opts);
  };
  assert.equal((await post("boss@example.com", ADD)).code, 200);
  const { booking: b } = await bookings.getBooking("cs_vlc");
  assert.deepEqual(b.extraIds, ["towels"]);
  assert.equal(b.received.length, 1);
});

test("change emails: the balance counts the money already received", () => {
  const side = (balanceDue) => ({ startDate: "2027-05-01", endDate: "2027-05-04", pickupTime: "11:00", returnTime: "18:00", nights: 3, extraIds: [], totalWithIva: 1000, amountPaid: 500, balanceDue });
  const b = booking({ remainingAmount: 600, received: [{ id: "x", amount: 200 }, { id: "y", amount: 50, voidedAt: "z" }] });
  const mails = JSON.stringify(buildChangeEmails(b, { old: side(500), new: side(600), settlement: { type: "none", amount: 0 } }));
  assert.match(mails, /Balance due on pickup:<\/strong> €400/);
  assert.match(mails, /300 € → 400 €/);
});

test("the guest filled in the contract: the email opens the pickup of that order", async () => {
  let mail;
  await sendSubmittedEmail({ id: "abc123", vehicleId: "vlc-yearling", guestName: "Ann", email: "a@x.com", startDate: "2027-05-01" }, { send: async (m) => (mail = m) });
  assert.match(mail.html, /\/admin\/contratos\?id=abc123&amp;start=1"/);
  assert.match(mail.html, /\/admin\/contratos\?id=abc123"/);
});

test("received: the save is guarded by the version that was read", async () => {
  const { bookings, post } = setup();
  const save = bookings.saveBooking;
  const etags = [];
  bookings.saveBooking = (b, opts) => (etags.push(opts?.etag), save.call(bookings, b, opts));
  await post("boss@example.com", ADD);
  assert.equal(etags.length, 1);
  assert.ok(etags[0]);
});

test("received: nothing is written while a refund or cancellation is in progress", async () => {
  const entry = { id: ADD.paymentId, amount: 100, method: "cash", note: "", at: "x", by: "y" };
  const locked = booking({ received: [entry], refundLock: { changeId: "cancel-cs_vlc", at: "2027-05-01T08:59:50Z" } });
  const { bookings, post } = setup([locked]);
  const add = await post("boss@example.com", { ...ADD, paymentId: "f".repeat(16), amount: 50 });
  assert.deepEqual([add.code, add.body.code], [409, "busy"]);
  assert.equal((await post("boss@example.com", { action: "payment_void", bookingId: "cs_vlc", paymentId: ADD.paymentId })).body.code, "busy");
  assert.deepEqual((await bookings.getBooking("cs_vlc")).booking, JSON.parse(JSON.stringify(locked)));
});

test("received: a correction after a lost answer is refused, not silently dropped", async () => {
  const { bookings, post } = setup();
  await post("boss@example.com", ADD);
  for (const fix of [{ amount: 300 }, { method: "card" }, { note: "otro" }]) {
    const r = await post("boss@example.com", { ...ADD, ...fix });
    assert.deepEqual([r.code, r.body.code], [409, "already_saved"]);
  }
  assert.equal((await bookings.getBooking("cs_vlc")).booking.received.length, 1);
});

test("received: a second undo keeps who undid it first", () => {
  const b = booking({ received: [{ id: "a", amount: 5, voidedAt: "first", voidedBy: "boss" }] });
  assert.equal(voidReceived(b, "a", { by: "other", now: 0 }), b);
});

test("a cheaper trip after the mark: balance not negative, overpayment shown to staff", async () => {
  const b = booking({ received: [{ id: "a", amount: 500 }] });
  const at = { startDate: b.startDate, endDate: b.endDate, pickupTime: "11:00", returnTime: "18:00", nights: 3, extraIds: [] };
  const cheap = { ...b, remainingAmount: 75 };
  assert.equal(balanceDueOf(cheap), 0);
  assert.equal(overpaidOf(cheap), 425);
  const { list } = setup([cheap]);
  assert.equal((await list("boss@example.com"))[0].overpaid, 425);
  const side = { ...at, totalWithIva: 575, amountPaid: 500, balanceDue: 75 };
  const { guest, owner } = buildChangeEmails(cheap, { old: side, new: side, settlement: { type: "none", amount: 0 } });
  assert.match(owner.html, /на 425 € больше, чем оставалось/);
  assert.match(guest.html, /Paid so far:<\/strong> €1000/);
  assert.equal(bookingView(cheap, Date.parse("2027-04-01T00:00:00Z")).amountPaid, 1000);
});
