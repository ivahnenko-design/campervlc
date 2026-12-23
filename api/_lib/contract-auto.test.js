import { test } from "node:test";
import assert from "node:assert/strict";
import { createMemoryContractStore, createContract } from "./contracts.js";
import { autoCreateContract, runContractReminders, madridToday, daysBetween } from "./contract-auto.js";

const booking = {
  bookingRef: "CR-ABC123",
  guestFirstName: "Ana",
  guestLastName: "López",
  guestEmail: "ana@example.com",
  guestPhone: "+34600000000",
  startDate: "2027-05-10",
  endDate: "2027-05-15",
  pickupTime: "10:00",
  returnTime: "10:00",
  totalWithIva: 605,
  language: "de",
};

function fakeProvider() {
  const sent = [];
  return { name: "own", sent, async invite(contract, token, opts = {}) { sent.push({ id: contract.id, token, reminder: !!opts.reminder, lang: contract.language }); } };
}

test("a site booking gets its contract and invite in the guest's language", async () => {
  const store = createMemoryContractStore();
  const provider = fakeProvider();
  const r = await autoCreateContract(booking, { store, provider, now: 1 });
  assert.equal(r.created, true);
  const [c] = await store.list();
  assert.equal(c.bookingRef, "CR-ABC123");
  assert.equal(c.source, "web");
  assert.equal(c.language, "de");
  assert.equal(c.priceTotal, 605);
  assert.equal(provider.sent.length, 1);
});

test("no second contract when one already exists for the booking", async () => {
  const { contract } = createContract({ ...booking, guestName: "Ana López", email: booking.guestEmail, source: "web" }, { now: 1 });
  const store = createMemoryContractStore([contract]);
  const provider = fakeProvider();
  const r = await autoCreateContract({ ...booking, bookingRef: "cr-abc123 " }, { store, provider, now: 2 });
  assert.equal(r.skipped, "exists");
  assert.equal(provider.sent.length, 0);
});

test("reminders go out 7, 2 and 1 days before pickup, once each, with a fresh link", async () => {
  const now = Date.parse("2027-05-03T08:00:00Z"); // 7 days before 2027-05-10
  assert.equal(daysBetween(madridToday(now), "2027-05-10"), 7);
  const { contract } = createContract({ guestName: "Ana", email: "ana@example.com", startDate: "2027-05-10", endDate: "2027-05-15" }, { now: 1 });
  const store = createMemoryContractStore([contract]);
  const provider = fakeProvider();
  const owner = [];
  const r1 = await runContractReminders({ store, provider, sendOwner: async (rows) => owner.push(rows), nowMs: now });
  assert.deepEqual(r1.reminded, [contract.id]);
  assert.equal(provider.sent[0].reminder, true);
  const after = (await store.get(contract.id)).contract;
  assert.notEqual(after.tokenHash, contract.tokenHash);
  // Same day again: no duplicate.
  const r2 = await runContractReminders({ store, provider, sendOwner: async () => {}, nowMs: now + 3_600_000 });
  assert.deepEqual(r2.reminded, []);
  assert.equal(owner.length, 0); // 7 days out is not "soon"
  // Two days before: reminder + owner list.
  const r3 = await runContractReminders({ store, provider, sendOwner: async (rows) => owner.push(rows), nowMs: Date.parse("2027-05-08T08:00:00Z") });
  assert.deepEqual(r3.reminded, [contract.id]);
  assert.equal(owner.length, 1);
  assert.equal(owner[0][0].id, contract.id);
  // The day before: one more, even though the 7 and 2 day ones already went out.
  const r4 = await runContractReminders({ store, provider, sendOwner: async () => {}, nowMs: Date.parse("2027-05-09T08:00:00Z") });
  assert.deepEqual(r4.reminded, [contract.id]);
  assert.equal(provider.sent[2].reminder, true);
  const r5 = await runContractReminders({ store, provider, sendOwner: async () => {}, nowMs: Date.parse("2027-05-09T09:00:00Z") });
  assert.deepEqual(r5.reminded, []);
  assert.equal(provider.sent.length, 3);
});

test("the day before, no reminder to a guest who already sent the data", async () => {
  const { contract } = createContract({ guestName: "Ana", email: "ana@example.com", startDate: "2027-05-10", endDate: "2027-05-15" }, { now: 1 });
  const store = createMemoryContractStore([{ ...contract, status: "submitted" }]);
  const provider = fakeProvider();
  const r = await runContractReminders({ store, provider, sendOwner: async () => {}, nowMs: Date.parse("2027-05-09T08:00:00Z") });
  assert.deepEqual(r.reminded, []);
  assert.equal(provider.sent.length, 0);
});

test("signed contracts get no reminder", async () => {
  const { contract } = createContract({ guestName: "Ana", email: "ana@example.com", startDate: "2027-05-10", endDate: "2027-05-15" }, { now: 1 });
  const store = createMemoryContractStore([{ ...contract, status: "signed" }]);
  const provider = fakeProvider();
  const r = await runContractReminders({ store, provider, sendOwner: async () => {}, nowMs: Date.parse("2027-05-08T08:00:00Z") });
  assert.deepEqual(r.reminded, []);
  assert.equal(provider.sent.length, 0);
});

test("pickup alert: scheduled one hour before pickup for guests who sent nothing", async () => {
  const { madridInstant, runContractReminders } = await import("./contract-auto.js");
  assert.equal(new Date(madridInstant("2026-12-04", "14:00")).toISOString(), "2026-12-04T13:00:00.000Z");
  assert.equal(new Date(madridInstant("2026-07-04", "14:00")).toISOString(), "2026-07-04T12:00:00.000Z");
  const saved = [];
  const c = { id: "a1", status: "pending", startDate: "2026-12-05", pickupTime: "14:00", guestName: "G", audit: [] };
  const store = {
    list: async () => [c],
    get: async () => ({ contract: c, etag: "e" }),
    save: async (x) => saved.push(x),
  };
  const calls = [];
  const out = await runContractReminders({
    store,
    provider: { invite: async () => {} },
    sendOwner: async () => {},
    schedulePickupAlert: async (x, at) => (calls.push([x.id, at]), "rs_1"),
    nowMs: Date.parse("2026-12-04T08:00:00Z"),
  });
  assert.deepEqual(calls, [["a1", "2026-12-05T12:00:00.000Z"]]);
  assert.deepEqual(out.pickupAlerts, ["a1"]);
  assert.ok(saved.some((x) => x.audit.some((a) => a.ev === "pickup_alert" && a.id === "rs_1")));
});

test("a contract made from a booking keeps the surname apart", async () => {
  const { contractInputFromBooking } = await import("./contract-auto.js");
  const { validateInvite } = await import("./contracts.js");
  const input = contractInputFromBooking({ guestFirstName: "Ana María", guestLastName: " García López ", guestEmail: "a@b.com", startDate: "2027-02-01", endDate: "2027-02-05" });
  const c = validateInvite(input);
  assert.equal(c.guestSurname, "García López");
  assert.equal(validateInvite({ ...input, guestSurname: undefined }).guestSurname, "");
});
