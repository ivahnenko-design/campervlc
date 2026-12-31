// Money: what a guest is charged, and what stops a payment.
import { blobs, emails, reset, response, stripeCalls, world } from "./fixtures/fake-world.js";
import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";

mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-10T10:00:00Z") });
process.env.AUTH_SECRET ||= "checkout-money-test-secret-0123456789";
const { default: checkout } = await import("../create-checkout.js");
const { SESSION_COOKIE, createUserStore, newSession, newUser, sealValue } = await import("./auth.js");
const { authSecret } = await import("./auth-secret.js");
const { calculateQuote, parseIsoDate } = await import("../../shared/pricing.js");

beforeEach(reset);

const trip = { startDate: "2027-05-10", endDate: "2027-05-17" };
const quote = calculateQuote({
  start: parseIsoDate(trip.startDate),
  end: parseIsoDate(trip.endDate),
  extraIds: [],
  prepaymentOption: "deposit",
  vehicleId: "vlc-yearling",
});

const order = (extra = {}) => ({
  ...trip,
  extraIds: [],
  prepaymentOption: "deposit",
  totalWithIva: quote.finalTotalWithIva,
  acceptedTerms: true,
  portugalTrip: false,
  guest: { firstName: "Test", lastName: "Guest", email: "guest@example.test", adults: 2 },
  ...extra,
});

async function pay(body, headers = {}) {
  const res = response();
  await checkout({ method: "POST", body, headers: { host: "site.test", ...headers } }, res);
  return res;
}

test("checkout: charges the deposit the server calculated", async () => {
  const res = await pay(order());
  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  const [session] = stripeCalls.sessions;
  assert.equal(session.line_items[0].price_data.unit_amount, quote.depositAmount * 100);
  assert.equal(session.metadata.totalWithIva, String(quote.finalTotalWithIva));
  assert.equal(quote.depositAmount + quote.remainingAmount, quote.finalTotalWithIva);
  assert.equal(quote.depositAmount, Math.round(quote.finalTotalWithIva / 2));
});

test("checkout: logging in gives no discount any more", async () => {
  const user = newUser("guest@example.test");
  await createUserStore().save(user, {});
  const cookie = `${SESSION_COOKIE}=${encodeURIComponent(sealValue(newSession(user), authSecret()))}`;
  const full = await pay(order(), { cookie });
  assert.equal(full.statusCode, 200, JSON.stringify(full.body));
  assert.equal(stripeCalls.sessions[0].line_items[0].price_data.unit_amount, quote.depositAmount * 100);
  assert.notEqual(stripeCalls.sessions[0].metadata.memberDiscount, "true");

  const old = calculateQuote({
    start: parseIsoDate(trip.startDate),
    end: parseIsoDate(trip.endDate),
    vehicleId: "vlc-yearling",
    member: true,
  });
  assert.ok(old.finalTotalWithIva < quote.finalTotalWithIva);
  const res = await pay(order({ totalWithIva: old.finalTotalWithIva }), { cookie });
  assert.equal(res.body.code, "price_mismatch", "a page opened before the change does not keep the 5%");
  assert.equal(stripeCalls.sessions.length, 1);
});

test("checkout: a price changed in the browser is refused", async () => {
  const res = await pay(order({ totalWithIva: quote.finalTotalWithIva - 100 }));
  assert.equal(res.body.code, "price_mismatch");
  assert.equal(stripeCalls.sessions.length, 0);
});

test("checkout: days booked on the site can not be paid again", async () => {
  blobs.set("campervlc-bookings/a.json", {
    body: Buffer.from(JSON.stringify({ id: "a", status: "confirmed", startDate: "2027-05-12", endDate: "2027-05-14" })),
    etag: '"1"',
  });
  const res = await pay(order());
  assert.equal(res.statusCode, 409);
  assert.equal(stripeCalls.sessions.length, 0);
});

test("checkout: days taken on Yescapa can not be paid", async () => {
  world.yescapaEvents = [["20270511", "20270513"]];
  const res = await pay(order());
  assert.equal(res.statusCode, 409);
  assert.equal(stripeCalls.sessions.length, 0);
});

test("checkout: no payment while Yescapa can not be read", async () => {
  world.yescapaDown = true;
  const res = await pay(order());
  assert.equal(res.statusCode, 503);
  assert.equal(stripeCalls.sessions.length, 0);
});

test("checkout: an open payment page holds the days for others, not for its own guest", async () => {
  assert.equal((await pay(order())).statusCode, 200);
  const other = await pay(order({ guest: { firstName: "Other", lastName: "Guest", email: "other@example.test" } }));
  assert.equal(other.statusCode, 409);
  assert.equal((await pay(order())).statusCode, 200);
});

test("checkout: needs the conditions accepted, a guest and a free seat for everyone", async () => {
  assert.equal((await pay(order({ acceptedTerms: false }))).body.code, "terms_not_accepted");
  assert.equal((await pay(order({ guest: { email: "guest@example.test" } }))).statusCode, 400);
  const crowd = { firstName: "Test", lastName: "Guest", email: "guest@example.test", adults: 4, children: 3 };
  assert.equal((await pay(order({ guest: crowd }))).body.code, "capacity_exceeded");
  assert.equal((await pay(order({ portugalTrip: undefined }))).body.code, "portugal_trip_required");
  assert.equal(stripeCalls.sessions.length, 0);
  assert.equal(emails.length, 0);
});

test("checkout: the payment page speaks the guest's language and shows euros only", async () => {
  await pay(order({ language: "de" }));
  await pay(order({ language: "uk" }));
  await pay(order({ language: "xx" }));
  const [de, uk, unknown] = stripeCalls.sessions;
  for (const session of [de, uk, unknown]) assert.deepEqual(session.adaptive_pricing, { enabled: false });

  assert.equal(de.locale, "de");
  const product = de.line_items[0].price_data.product_data;
  assert.equal(product.name, "Camper Retreat VLC: Anzahlung (50 %)");
  assert.match(product.description, /10\. Mai 2027.*17\. Mai 2027.*Nächte: 7/);
  assert.ok(product.description.includes(`Restbetrag bei Abholung: ${quote.remainingAmount} €`));

  // Stripe has no Ukrainian: the page follows the browser, our text stays Ukrainian.
  assert.equal(uk.locale, "auto");
  assert.match(uk.line_items[0].price_data.product_data.description, /Валенсія/);

  assert.equal(unknown.locale, "es");
  for (const language of ["pl", "fr"]) {
    await pay(order({ language }));
    assert.equal(stripeCalls.sessions.at(-1).locale, language);
  }
  assert.equal(unknown.metadata.language, "es");
});

test("checkout: the note about the saved card is in the guest's language and names clause 5.6", async () => {
  const notes = [];
  for (const language of ["es", "en", "de", "it", "nl", "pl", "fr", "ru", "uk"]) {
    await pay(order({ language }));
    const session = stripeCalls.sessions.at(-1);
    assert.equal(session.payment_intent_data.setup_future_usage, "off_session");
    assert.equal(session.customer_creation, "always");
    const note = session.custom_text.submit.message;
    assert.ok(note.includes("5.6"), language);
    assert.ok(note.length <= 1200, language); // Stripe's limit
    if (language !== "en") assert.doesNotMatch(note, /Your card|We save/, language);
    if (language !== "es") assert.doesNotMatch(note, /tarjeta/, language);
    notes.push(note);
  }
  assert.equal(new Set(notes).size, 9);

  await pay(order({ language: "xx" }));
  assert.equal(stripeCalls.sessions.at(-1).custom_text.submit.message, notes[0]);
});

test("checkout: a full payment says nothing is left to pay", async () => {
  const full = calculateQuote({
    start: parseIsoDate(trip.startDate),
    end: parseIsoDate(trip.endDate),
    extraIds: [],
    prepaymentOption: "full",
    vehicleId: "vlc-yearling",
  });
  const res = await pay(order({ language: "en", prepaymentOption: "full", totalWithIva: full.finalTotalWithIva }));
  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  const product = stripeCalls.sessions[0].line_items[0].price_data.product_data;
  assert.equal(product.name, "Camper Retreat VLC: full payment");
  assert.match(product.description, /Nothing left to pay at pickup/);
});
