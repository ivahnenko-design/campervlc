// E-mails to the owner and the managers are in Russian; guests keep their language.
import { emails, reset, response, world } from "./fixtures/fake-world.js";
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";

// After the fakes: a static import would load the real store first.
const { ruDay, ruExtras, ruNights, ruRange } = await import("./staff-text.js");
const { buildChangeEmails } = await import("./email.js");
const { sendActaEmails } = await import("./acta-email.js");
const { pickupAlertEmail, sendSesProblemEmail, sendSignedEmails, sendSubmittedEmail, sendUnsignedSoonEmail } = await import("./contract-email.js");
const { default: webhook } = await import("../webhook.js");
const { cancelledOwnerEmail } = await import("../cancel-booking.js");
const { importEmail } = await import("./yescapa-import.js");

process.env.OWNER_EMAIL ||= "boss@example.test";
beforeEach(reset);

/** Words of the old English and Spanish texts that must not come back. */
const FOREIGN =
  /\b(booking|guest|dates|nights|total|refund(ed)?|paid|received|extras|camper:|contrato|reserva|recogida|datos|firmad[oa]|vehículo|fuente|entrega|pedido|clientes?|none|yes)\b/i;
const text = (m) => `${m.subject} ${m.html.replace(/<[^>]+>/g, " ")}`;
const russian = (m) => {
  const words = text(m).replace(/\S+@\S+|https?:\/\/\S+|Camper Retreat VLC/g, "");
  assert.doesNotMatch(words, FOREIGN);
  assert.doesNotMatch(words, /[—–]|undefined|null|NaN/);
  assert.match(words, /[а-я]{4}/i);
};

const contract = {
  id: "aaaaaaaaaaaa",
  number: "2027-01",
  vehicleId: "alc-partner",
  guestName: "Ana <b>",
  email: "ana@example.com",
  phone: "+000",
  language: "de",
  source: "web",
  startDate: "2027-05-10",
  endDate: "2027-05-17",
  pickupTime: "10:00",
};
const booking = {
  id: "cs_1",
  bookingRef: "CVLC-TEST",
  vehicleId: "vlc-yearling",
  guestFirstName: "Ana",
  guestLastName: "<b>",
  guestEmail: "ana@example.com",
  guestPhone: "+000",
  startDate: "2027-05-10",
  endDate: "2027-05-17",
  retentionPct: 50,
  retainedAmount: 100,
  refundAmount: 400,
  unpaidRetention: 30,
};
const collect = async (run) => {
  const sent = [];
  await run({ send: async (m) => void sent.push(m) });
  return sent;
};

async function pay(over = {}) {
  const metadata = {
    vehicleId: "vlc-yearling", startDate: "2027-05-10", endDate: "2027-05-17", nights: "7",
    totalWithIva: "1000", depositAmount: "500", remainingAmount: "500", prepaymentOption: "deposit",
    portugalTrip: "true", language: "es", guestFirstName: "Test", guestLastName: "Person",
    guestEmail: "guest@example.test", guestPhone: "+000", adults: "2", children: "0", ...over,
  };
  const event = { type: "checkout.session.completed", data: { object: { id: "cs_test_1", payment_intent: "pi_test", metadata } } };
  const req = Object.assign(Readable.from([Buffer.from(JSON.stringify(event))]), { method: "POST", headers: { "stripe-signature": "good" } });
  await webhook(req, response());
  return emails.filter((e) => ![e.to].flat().includes("guest@example.test"));
}

test("wording helpers", () => {
  assert.equal(ruDay("2027-05-10"), "10.05.2027");
  assert.equal(ruDay(undefined), "");
  assert.equal(ruRange({ startDate: "2027-05-10", endDate: "2027-05-17", pickupTime: "10:00" }), "10.05.2027 10:00 → 17.05.2027");
  assert.deepEqual([1, 3, 7, 21].map(ruNights), ["1 ночь", "3 ночи", "7 ночей", "21 ночь"]);
  assert.equal(ruExtras(["cleaning_fee", "bedding", "new_one"]), "Постельное бельё, new_one");
  assert.equal(ruExtras(["cleaning_fee"]), "нет");
});

test("new booking: Russian for the owner, with every sum", async () => {
  const [mail] = await pay();
  russian(mail);
  assert.match(mail.subject, /Новая бронь: Test Person/);
  assert.match(text(mail), /10\.05\.2027/);
  for (const sum of [/Всего с IVA:\s+1000 €/, /Оплачено:\s+500 €/, /Осталось взять при выдаче:\s+500 €/]) assert.match(text(mail), sum);
});

test("dates taken meanwhile: Russian for the owner", async () => {
  world.yescapaEvents = [["20270511", "20270513"]];
  const [mail] = await pay();
  russian({ ...mail, html: mail.html.replace(/re_\w+|cs_\w+/g, "") });
  assert.match(mail.subject, /Двойная бронь/);
});

test("cancelled and changed bookings: Russian for the owner, guest names escaped", () => {
  const cancelled = cancelledOwnerEmail(booking);
  russian(cancelled);
  assert.match(cancelled.html, /&lt;b&gt;/);
  assert.match(text(cancelled), /Вернули гостю:\s+400 €/);
  const side = (over) => ({
    startDate: "2027-05-10", endDate: "2027-05-17", pickupTime: "10:00", returnTime: "18:00", nights: 7,
    extraIds: ["bedding"], totalWithIva: 1000, amountPaid: 500, balanceDue: 500, ...over,
  });
  for (const [type, words] of [["refund", /вернули гостю 40 €/], ["charge", /гость доплатил картой 40 €/], ["balance", /доплатит при выдаче на 40 € больше/], ["none", /без доплаты и возврата/]]) {
    const { guest, owner } = buildChangeEmails(booking, {
      id: "c", at: "2027-01-01T10:00:00Z", old: side(), new: side({ endDate: "2027-05-18", nights: 8, extraIds: ["pet"] }),
      settlement: { type, amount: type === "none" ? 0 : 40 },
    });
    russian(owner);
    assert.match(text(owner), words);
    assert.match(text(owner), /Питомец/);
    assert.match(guest.subject, /Booking updated/);
  }
});

test("contract e-mails: Russian for staff, the guest's language for the guest", async () => {
  const signed = await collect((d) => sendSignedEmails(contract, Buffer.from("x"), { ...d, loadTranslation: async () => null }));
  assert.equal(signed.length, 2);
  russian(signed[1]);
  assert.doesNotMatch(signed[0].subject, /[а-я]/i);
  const rest = [
    ...(await collect((d) => sendSubmittedEmail(contract, d))),
    ...(await collect((d) => sendUnsignedSoonEmail([contract], d))),
    ...(await collect((d) => sendSesProblemEmail(contract, { status: "needs_data", problems: ["нет адреса"] }, d))),
    pickupAlertEmail(contract),
  ];
  assert.equal(rest.length, 4);
  assert.doesNotMatch(rest[0].html, /Посмотрите фото/);
  const [unsure] = await collect((d) => sendSubmittedEmail({ ...contract, submission: { data: {}, unsureDocs: ["licenseBack"] } }, d));
  assert.match(unsure.html, /Посмотрите фото: оборот прав/);
  russian(unsure);
  rest.forEach(russian);
  assert.match(rest[0].html, /&start=1|&amp;start=1/);
});

test("handover and return reports, Yescapa import: Russian for staff", async () => {
  for (const [kind, what] of [["checkin", /Акт выдачи/], ["checkout", /Акт возврата/]]) {
    const acta = { kind, vehicleId: "alc-partner", contractId: contract.id, guestName: "Ana", staffName: "Ivan", odometerKm: 100, fuel: 4 };
    const sent = await collect((d) => sendActaEmails(contract, acta, Buffer.from("x"), { ...d, env: {} }));
    russian(sent[1]);
    assert.match(sent[1].subject, what);
  }
  russian(importEmail({ vehicleId: null, parsed: { plate: "0000XXX" } }));
  russian(importEmail({ vehicleId: "alc-partner", parsed: { guestName: "Ana", startDate: "2027-05-10" } }));
});
