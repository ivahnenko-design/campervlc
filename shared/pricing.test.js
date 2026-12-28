import { test } from "node:test";
import assert from "node:assert/strict";
import {
  extrasFor,
  calculatePrice,
  calculateQuote,
  isSnowSeason,
  asksMountainTrip,
  prepaymentPctFor,
  excessHours,
  getPriceForDate,
  isValidTimeOption,
  kmPerNightFor,
  lowestLowPrice,
  pricesFor,
  withIva,
  lateReturnSurchargePct,
  normalizeExtraIds,
  parseIsoDate,
  TIME_OPTIONS,
} from "./pricing.js";

const oct7 = new Date(2026, 9, 7);   // mid season (Oct 5–7): 125 €
const oct12 = new Date(2026, 9, 12); // high season (Oct 8–18): 155 €
const NIGHTS_OCT7_12 = 125 + 155 * 4; // 745

test("time options run 09:00–20:00 in 30-minute steps", () => {
  assert.equal(TIME_OPTIONS[0], "09:00");
  assert.equal(TIME_OPTIONS.at(-1), "20:00");
  assert.equal(TIME_OPTIONS.length, 23);
  assert.ok(isValidTimeOption("14:30"));
  assert.ok(!isValidTimeOption("14:15"));
  assert.ok(!isValidTimeOption("21:00"));
  assert.ok(!isValidTimeOption(undefined));
});

test("excess hours and surcharge tiers", () => {
  assert.equal(excessHours("10:00", "10:00"), 0);
  assert.equal(excessHours("14:00", "10:00"), 0);
  assert.equal(excessHours("10:00", "14:30"), 4.5);
  assert.equal(lateReturnSurchargePct(0), 0);
  assert.equal(lateReturnSurchargePct(6), 50);
  assert.equal(lateReturnSurchargePct(6.5), 100);
});

test("return at or before pickup time: no surcharge", () => {
  const p = calculatePrice(oct7, oct12, "10:00", "10:00");
  assert.equal(p.nights, 5);
  assert.equal(p.surcharge, 0);
  assert.equal(p.subtotal, NIGHTS_OCT7_12);

  const earlier = calculatePrice(oct7, oct12, "14:00", "10:00");
  assert.equal(earlier.surcharge, 0);
});

test("spec example 1: Oct 7 10:00 → Oct 12 14:00 = 5 nights + 50% of return-date rate", () => {
  const p = calculatePrice(oct7, oct12, "10:00", "14:00");
  assert.equal(p.nights, 5);
  assert.equal(p.excessHours, 4);
  assert.equal(p.surchargePct, 50);
  assert.equal(getPriceForDate(oct12), 155);
  assert.equal(p.surcharge, Math.round(155 * 0.5)); // 78
  assert.equal(p.subtotal, NIGHTS_OCT7_12 + 78);
});

test("spec example 2: Oct 7 10:00 → Oct 12 18:00 = 6 nights' worth", () => {
  const p = calculatePrice(oct7, oct12, "10:00", "18:00");
  assert.equal(p.excessHours, 8);
  assert.equal(p.surchargePct, 100);
  assert.equal(p.surcharge, 155);
  assert.equal(p.subtotal, NIGHTS_OCT7_12 + 155);
});

test("long-stay discount applies to subtotal including the surcharge", () => {
  const start = new Date(2026, 10, 2);  // low season
  const end = new Date(2026, 10, 9);    // 7 nights → 5%
  const p = calculatePrice(start, end, "10:00", "12:00");
  assert.equal(p.nights, 7);
  assert.equal(p.surcharge, Math.round(99 * 0.5));
  assert.equal(p.discountPct, 5);
  assert.equal(p.discountAmount, Math.round((99 * 7 + 50) * 0.05));
});

test("quote: promo and prepayment discounts run after extras, on the surcharged total", () => {
  const q = calculateQuote({
    start: oct7,
    end: oct12,
    pickupTime: "10:00",
    returnTime: "14:00",
    extraIds: ["km_200", "bedding"],
    promoCode: "camper10",
    promoPct: 10,
    prepaymentOption: "full",
    prepaymentDiscountPct: 5, // legacy bookings only
  });
  const base = NIGHTS_OCT7_12 + 78;             // 823, no long-stay discount at 5 nights
  const extras = 20 * 5 + 20;                   // km_200 per night + bedding
  const pre = base + extras + 50;               // + cleaning
  const promo = Math.round(pre * 0.1);
  const afterPromo = pre - promo;
  const prepay = Math.round(afterPromo * 0.05);
  assert.equal(q.appliedPromoCode, "CAMPER10");
  assert.equal(q.extrasTotal, extras);
  assert.equal(q.promoDiscountAmount, promo);
  assert.equal(q.prepaymentDiscountAmount, prepay);
  assert.equal(q.finalTotal, afterPromo - prepay);
  assert.equal(q.finalTotalWithIva, Math.round(q.finalTotal * 1.21));
  assert.equal(q.depositAmount, q.finalTotalWithIva);
  assert.equal(q.remainingAmount, 0);
});

test("quote: deposit split and unknown promo code", () => {
  const q = calculateQuote({ start: oct7, end: oct12, promoCode: "NOPE" });
  assert.equal(q.appliedPromoCode, null);
  assert.equal(q.promoDiscountAmount, 0);
  assert.equal(q.depositAmount, Math.round(q.finalTotalWithIva * 0.5));
  assert.equal(q.depositAmount + q.remainingAmount, q.finalTotalWithIva);
});

test("extras: unknown ids dropped, mileage plans exclusive", () => {
  assert.deepEqual(normalizeExtraIds(["km_200", "km_unlimited", "bogus", "bbq"]), ["km_unlimited", "bbq"]);
  // The broader plan wins regardless of the order the client sent them in.
  assert.deepEqual(normalizeExtraIds(["km_unlimited", "km_200"]), ["km_unlimited"]);
  assert.deepEqual(normalizeExtraIds("not-an-array"), []);
});

test("parseIsoDate rejects malformed and rolled-over dates", () => {
  assert.equal(parseIsoDate("2026-02-31"), null);
  assert.equal(parseIsoDate("2026-1-5"), null);
  assert.equal(parseIsoDate(20261007), null);
  const d = parseIsoDate("2026-10-07");
  assert.equal(d.getFullYear(), 2026);
  assert.equal(d.getMonth(), 9);
  assert.equal(d.getDate(), 7);
});

test("OWNERTEST: 99% off until it expires, then ignored; floor keeps the charge >= 1 EUR", async () => {
  // The owner's test code comes from the environment (the repository is public).
  process.env.OWNER_TEST_PROMO = "ownertest";
  process.env.OWNER_TEST_EXPIRES = "2026-10-09T20:00:00Z";
  const { calculateQuote, parseIsoDate } = await import("./pricing.js");
  const { promoPctAt, PROMO_EXPIRES_AT } = await import("./promo-codes.js?owner-test");
  const base = { start: parseIsoDate("2026-11-16"), end: parseIsoDate("2026-11-23"), prepaymentOption: "full" };
  const before = Date.parse(PROMO_EXPIRES_AT.OWNERTEST) - 1000;
  const after = Date.parse(PROMO_EXPIRES_AT.OWNERTEST) + 1000;
  const plain = calculateQuote(base);
  const test = calculateQuote({ ...base, promoCode: "OWNERTEST", promoPct: promoPctAt("ownertest", before) });
  assert.equal(test.appliedPromoCode, "OWNERTEST");
  assert.ok(test.finalTotalWithIva >= 1 && test.finalTotalWithIva < plain.finalTotalWithIva * 0.05);
  const expired = calculateQuote({ ...base, promoCode: "OWNERTEST", promoPct: promoPctAt("OWNERTEST", after) });
  assert.equal(expired.appliedPromoCode, null);
  assert.equal(expired.finalTotalWithIva, plain.finalTotalWithIva);
  assert.equal(promoPctAt("OWNERTEST", after), 0);
  assert.equal(promoPctAt("CAMPER10", after), 10);
});

test("quote: paying 100% upfront gives new bookings 2% off", () => {
  const q = calculateQuote({ start: oct7, end: oct12, prepaymentOption: "full" });
  const d = calculateQuote({ start: oct7, end: oct12, prepaymentOption: "deposit" });
  assert.equal(d.prepaymentDiscountAmount, 0);
  assert.equal(q.prepaymentDiscountAmount, Math.round(d.finalTotal * 0.02));
  assert.ok(q.prepaymentDiscountAmount > 0);
  assert.equal(q.finalTotal, d.finalTotal - q.prepaymentDiscountAmount);
  assert.ok(q.finalTotalWithIva < d.finalTotalWithIva);
  assert.equal(q.depositAmount, q.finalTotalWithIva);
});

test("prepaymentPctFor: 5% before the cut-off, nothing in the gap, 2% since the restart", () => {
  assert.equal(prepaymentPctFor(Date.parse("2026-11-16T20:00:00Z")), 5);
  assert.equal(prepaymentPctFor(Date.parse("2026-11-17T00:00:00Z")), 0);
  assert.equal(prepaymentPctFor(Date.parse("2026-11-30T18:59:59Z")), 0);
  assert.equal(prepaymentPctFor(Date.parse("2026-11-30T19:00:00Z")), 2);
  assert.equal(prepaymentPctFor(Date.parse("2027-03-01T10:00:00Z")), 2);
  // a booking with no known date proves no entitlement
  assert.equal(prepaymentPctFor(NaN), 0);
});

// ── Per-camper prices (owner, 2026-12-06) ───────────────────────────────────
const feb1 = new Date(2027, 1, 1);   // low season 2027 (Jan 25 – Mar 14)
const feb6 = new Date(2027, 1, 6);
const aug3 = new Date(2027, 7, 3);   // super (August)

test("McLouis: low season 99 € + IVA a night, the rest unchanged, 100 km/night", () => {
  assert.deepEqual(pricesFor("vlc-yearling"), { low: 99, mid: 125, high: 155, super: 185 });
  assert.equal(getPriceForDate(feb1, "vlc-yearling"), 99);
  assert.equal(getPriceForDate(feb1), 99, "no camper = McLouis");
  assert.equal(withIva(99), 120);
  assert.equal(kmPerNightFor("vlc-yearling"), 100);
  const q = calculateQuote({ start: feb1, end: feb6, vehicleId: "vlc-yearling" });
  assert.equal(q.nightsSubtotal, 5 * 99);
  assert.equal(q.finalTotalWithIva, withIva(5 * 99 + 50));
  assert.equal(q.kmPerNight, 100);
});

test("Knaus: own grid 90 / 120 / 135 / 155 and 200 km/night included", () => {
  assert.deepEqual(pricesFor("alc-partner"), { low: 90, mid: 120, high: 135, super: 155 });
  assert.equal(getPriceForDate(feb1, "alc-partner"), 90);
  assert.equal(getPriceForDate(oct7, "alc-partner"), 120);
  assert.equal(getPriceForDate(oct12, "alc-partner"), 135);
  assert.equal(getPriceForDate(aug3, "alc-partner"), 155);
  assert.equal(kmPerNightFor("alc-partner"), 200);
  const q = calculateQuote({ start: feb1, end: feb6, vehicleId: "alc-partner", extraIds: ["km_200", "bbq", "pet"] });
  assert.equal(q.nightsSubtotal, 5 * 90);
  assert.equal(q.kmPerNight, 200);
  assert.deepEqual(q.cleanExtraIds, ["pet"], "no paid 200 km plan, and no barbecue in Alicante");
  // Same late-return surcharge rule, on the Knaus rate of the return day.
  assert.equal(calculatePrice(feb1, feb6, "10:00", "12:00", "alc-partner").surcharge, 45);
  // Unlimited mileage stays available.
  // Same extras as the McLouis, except what the Knaus does not have.
  assert.deepEqual(
    extrasFor("alc-partner"),
    extrasFor("vlc-yearling").filter((e) => !["km_200", "snow_chains", "bicycle", "sup_board", "bbq"].includes(e.id)),
  );
  assert.deepEqual(normalizeExtraIds(["km_200", "snow_chains", "bbq", "bicycle", "sup_board", "pet", "km_unlimited"], "alc-partner"), ["pet", "km_unlimited"]);
  const unlimited = calculateQuote({ start: feb1, end: feb6, vehicleId: "alc-partner", extraIds: ["km_unlimited"] });
  assert.equal(unlimited.extrasTotal, 5 * 40);
});

test("unknown or missing camper falls back to the McLouis grid and km", () => {
  for (const id of [undefined, null, "", "nope", 42]) {
    assert.equal(getPriceForDate(feb1, id), 99);
    assert.equal(kmPerNightFor(id), 100);
  }
  assert.equal(calculateQuote({ start: feb1, end: feb6, vehicleId: "nope" }).nightsSubtotal, 5 * 99);
});

test("a booking made before the price change keeps the old McLouis grid", () => {
  assert.equal(getPriceForDate(feb1, "vlc-yearling", Date.parse("2026-12-01T10:00:00Z")), 90);
  assert.equal(getPriceForDate(feb1, "vlc-yearling", Date.parse("2026-12-07T10:00:00Z")), 99);
  assert.equal(getPriceForDate(feb1, "alc-partner", Date.parse("2026-12-01T10:00:00Z")), 90);
});

test("'from' price: cheapest low season among the given campers, McLouis by default", () => {
  assert.equal(lowestLowPrice(["vlc-yearling"]), 99);
  assert.equal(lowestLowPrice([]), 99);
  assert.equal(lowestLowPrice(["vlc-yearling", "alc-partner"]), 90);
});

test("winter trip to France or Andorra requires snow chains", () => {
  const winter = { start: new Date(2027, 0, 11), end: new Date(2027, 0, 15), vehicleId: "vlc-yearling" };
  const without = calculateQuote(winter);
  const required = calculateQuote({ ...winter, mountainTrip: true });
  assert.ok(required.cleanExtraIds.includes("snow_chains"));
  assert.equal(required.extrasTotal - without.extrasTotal, 40);
  assert.ok(!calculateQuote({ ...winter, mountainTrip: false }).cleanExtraIds.includes("snow_chains"));
  // Summer: the answer changes nothing, chains stay a free choice.
  const summer = { start: new Date(2027, 5, 7), end: new Date(2027, 5, 12), mountainTrip: true };
  assert.deepEqual(calculateQuote(summer).cleanExtraIds, []);
  // Season edges: one day inside counts.
  assert.ok(isSnowSeason(new Date(2027, 9, 28), new Date(2027, 10, 1)));
  assert.ok(isSnowSeason(new Date(2027, 2, 31), new Date(2027, 3, 5)));
  assert.ok(!isSnowSeason(new Date(2027, 3, 1), new Date(2027, 9, 31)));
  // The Knaus carries no chains, so nothing is asked or added.
  assert.ok(!asksMountainTrip(winter.start, winter.end, "alc-partner"));
});

test("New Year 2026/27: three nights are enough, the season price stays", async () => {
  const { getMinNights, getPriceForDate, MIN_NIGHTS } = await import("./pricing.js");
  for (const day of ["2026-12-28", "2026-12-30", "2027-01-01", "2027-01-06"]) {
    assert.equal(getMinNights(parseIsoDate(day)), 3, day);
    assert.equal(getPriceForDate(parseIsoDate(day)), 185, day);
  }
  // Outside those days nothing changes.
  for (const day of ["2026-12-27", "2027-08-01", "2027-12-28"]) {
    assert.equal(getMinNights(parseIsoDate(day)), 5, day);
  }
  assert.equal(getMinNights(parseIsoDate("2027-01-07")), 3);
  assert.equal(getMinNights(parseIsoDate("2027-01-22")), 4);
  assert.equal(MIN_NIGHTS.super, 5);
});
