import { test } from "node:test";
import assert from "node:assert/strict";
import { ADS_PURCHASE_SEND_TO, purchaseEvents } from "./purchase-events.js";

const SESSION = "cs_test_a1B2c3";

test("deposit booking reports the full booking value, not the 50% paid", () => {
  const events = purchaseEvents(SESSION, { amountPaid: 425, totalWithIva: 850, promoCode: null });
  assert.equal(events.length, 2);
  const [ga, ads] = events;
  assert.equal(ga.name, "purchase");
  assert.deepEqual(ga.params, { transaction_id: SESSION, currency: "EUR", value: 850, coupon: undefined });
  assert.equal(ads.name, "conversion");
  assert.deepEqual(ads.params, {
    send_to: ADS_PURCHASE_SEND_TO,
    value: 850,
    currency: "EUR",
    transaction_id: SESSION,
  });
});

test("full payment: value equals the total", () => {
  const [ga, ads] = purchaseEvents(SESSION, { amountPaid: 1210, totalWithIva: 1210, promoCode: "VLC10" });
  assert.equal(ga.params.value, 1210);
  assert.equal(ga.params.coupon, "VLC10");
  assert.equal(ads.params.value, 1210);
});

test("old sessions without a stored total fall back to the amount paid", () => {
  for (const totalWithIva of [0, undefined, null, Number.NaN]) {
    const [ga, ads] = purchaseEvents(SESSION, { amountPaid: 300, totalWithIva, promoCode: null });
    assert.equal(ga.params.value, 300);
    assert.equal(ads.params.value, 300);
  }
});

test("the Ads label is the «Покупка» action of account 241-125-4841", () => {
  assert.equal(ADS_PURCHASE_SEND_TO, "AW-18597965676/S2H-CMOhyMIdEOzemaRF");
});

test("both events share the Stripe session id so Google can drop duplicates", () => {
  const [ga, ads] = purchaseEvents(SESSION, { amountPaid: 10, totalWithIva: 20, promoCode: null });
  assert.equal(ga.params.transaction_id, ads.params.transaction_id);
});
