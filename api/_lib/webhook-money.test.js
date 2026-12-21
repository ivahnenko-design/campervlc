// Money: what happens once Stripe says a guest has paid.
import { emails, filesUnder, reset, response, stripeCalls, world } from "./fixtures/fake-world.js";
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";

const { default: webhook } = await import("../webhook.js");

beforeEach(reset);

const paid = (id = "cs_test_1") => ({
  type: "checkout.session.completed",
  data: {
    object: {
      id,
      payment_intent: "pi_test",
      metadata: {
        vehicleId: "vlc-yearling",
        startDate: "2027-05-10",
        endDate: "2027-05-17",
        nights: "7",
        totalWithIva: "1000",
        depositAmount: "500",
        remainingAmount: "500",
        prepaymentOption: "deposit",
        portugalTrip: "false",
        language: "es",
        guestFirstName: "Test",
        guestLastName: "Guest",
        guestEmail: "guest@example.test",
        guestPhone: "+000000000",
        adults: "2",
        children: "0",
      },
    },
  },
});

async function deliver(event, signature = "good") {
  const req = Readable.from([Buffer.from(JSON.stringify(event))]);
  Object.assign(req, { method: "POST", headers: { "stripe-signature": signature } });
  const res = response();
  await webhook(req, res);
  return res;
}

const toGuest = () => emails.filter((e) => [e.to].flat().includes("guest@example.test"));

test("webhook: a paid checkout saves one booking, one contract and writes to the guest", async () => {
  const res = await deliver(paid());
  assert.equal(res.statusCode, 200);
  assert.equal(filesUnder("campervlc-bookings/").length, 1);
  assert.ok(filesUnder("campervlc-contracts/").length >= 1);
  assert.ok(toGuest().length >= 2, "confirmation and contract link");
  assert.equal(stripeCalls.refunds.length, 0);
});

test("webhook: the same event again does nothing", async () => {
  await deliver(paid());
  const sent = emails.length;
  const res = await deliver(paid());
  assert.equal(res.body.duplicate, true);
  assert.equal(filesUnder("campervlc-bookings/").length, 1);
  assert.equal(emails.length, sent);
});

test("webhook: days taken meanwhile are refunded, not booked", async () => {
  world.yescapaEvents = [["20270511", "20270513"]];
  const res = await deliver(paid());
  assert.equal(res.body.refunded, true);
  assert.equal(stripeCalls.refunds.length, 1);
  assert.equal(stripeCalls.refunds[0].payment_intent, "pi_test");
  assert.equal(filesUnder("campervlc-bookings/").length, 0);
});

test("webhook: a booking that can not be saved makes Stripe retry", async () => {
  world.failPut = "campervlc-bookings/";
  const res = await deliver(paid());
  assert.equal(res.statusCode, 500);
  assert.equal(toGuest().length, 0);
});

test("webhook: a forged call is rejected", async () => {
  const res = await deliver(paid(), "forged");
  assert.equal(res.statusCode, 400);
  assert.equal(filesUnder("campervlc-").length, 0);
});
