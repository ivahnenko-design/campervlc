import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSesRentalXml, extraReportName, splitName } from "./ses-xml.js";
import { toIso3 } from "./iso3.js";
import { getVehicle } from "./vehicles.js";

const contract = {
  id: "abc", number: "20261127_JARA-SANCHEZ", startDate: "2026-11-27", endDate: "2026-11-30",
  pickupTime: "10:00", returnTime: "9:30", email: "saul@example.com", phone: "+34 600 11 22 33",
  source: "yescapa", guestSignedAt: Date.parse("2026-11-27T09:40:00Z"),
};
const data = {
  fullName: "Saul Jara Sánchez", surname: "JARA SÁNCHEZ", sex: "M", docType: "dni", docNumber: "12345678z",
  birthDate: "1990-05-01", nationality: "España", street: "Calle Mayor 1", city: "Madrid", postalCode: "28013",
  country: "España", phone: "+34 600 11 22 33", licenseNumber: "12345678Z", licenseExpiry: "2030-01-01",
};

test("countries to ISO alpha-3", () => {
  assert.equal(toIso3("España"), "ESP");
  assert.equal(toIso3("Україна"), "UKR");
  assert.equal(toIso3("D"), "DEU");
  assert.equal(toIso3("Narnia"), "");
});

test("name split by the surname read off the document", () => {
  assert.deepEqual(splitName("Saul Jara Sánchez", "JARA SÁNCHEZ"), { given: "Saul", first: "JARA", second: "SÁNCHEZ", guessed: false });
  assert.equal(splitName("Anna Maria Smith").guessed, true);
});

test("whole name read as the surname: the booking says which word is the given name", () => {
  const whole = "PETRENKO OLEKSII";
  assert.deepEqual(splitName(whole, whole, "Oleksii Petrenko"), { given: "OLEKSII", first: "PETRENKO", second: "", guessed: false });
  assert.deepEqual(splitName("GARCIA LOPEZ ANA MARIA", "GARCIA LOPEZ ANA MARIA", "Ana María García López"), { given: "ANA MARIA", first: "GARCIA", second: "LOPEZ", guessed: false });
  // The booking has the same order, fewer or more words: where the given name ends is not known.
  for (const [doc, booking] of [
    [whole, "Petrenko Oleksii"], ["GARCIA LOPEZ ANA", "Ana García"], ["GARCIA LOPEZ ANA", "Garcia Ana"],
    ["GARCIA ANA MARIA", "Ana Maria"], ["MÜLLER HANS PETER", "Hans Müller"], ["PETRENKO", "Oleksii Petrenko"],
    ["GARCIA ANA GARCIA ANA", "Ana Garcia Ana Garcia"],
  ]) assert.equal(splitName(doc, doc, booking).given, "", `${doc} / ${booking}`);
  // Nothing to compare with, or another person: never a guess.
  assert.equal(splitName(whole, whole, "").given, "");
  assert.equal(splitName(whole, whole, "Anna Smith").given, "");
  assert.equal(splitName(whole, whole, "Oleksii").given, "");
  const d = { ...data, fullName: whole, surname: whole, docType: "nie" };
  const build = (guestName) => buildSesRentalXml({ contract: { ...contract, guestName }, data: d, vehicle: getVehicle("vlc-yearling"), kmPickup: 1 });
  assert.deepEqual(build("Oleksii Petrenko").problems, []);
  assert.match(build("Oleksii Petrenko").xml, /<nombre>OLEKSII<\/nombre>\s*<apellido1>PETRENKO<\/apellido1>/);
  assert.deepEqual(build("").problems, ["имя и фамилия"]);
});

test("name without a surname from the document: the booking splits it; misread filler is dropped", () => {
  const split = (full, sur, booked, bookedSurname) => { const n = splitName(full, sur, booked, bookedSurname); return [n.given, n.first, n.second, n.guessed]; };
  assert.deepEqual(split("Ana María García López", "", "Ana María García López", "García López"), ["Ana María", "García", "López", false]);
  // The guest typed the surname first.
  assert.deepEqual(split("Petrenko Oleksii", "", "Oleksii Petrenko", "Petrenko"), ["Oleksii", "Petrenko", "", true]);
  assert.deepEqual(split("Anna Smith", "", "", ""), ["Anna", "Smith", "", true]);
  // "<<<" read as letters on contracts already signed.
  assert.deepEqual(split("OLENA LLL LKL SHEVCHENKO", "SHEVCHENKO", "Olena Shevchenko"), ["OLENA", "SHEVCHENKO", "", false]);
  assert.deepEqual(split("KARL KOLK", "", "", ""), ["KARL", "KOLK", "", true]);
});

test("rental XML in the ministry's template order", () => {
  const { xml, problems } = buildSesRentalXml({ contract, data, vehicle: getVehicle("vlc-yearling"), kmPickup: 96885, guestIne: "28079" });
  assert.deepEqual(problems, []);
  assert.match(xml, /<ns2:peticion xmlns:ns2="http:\/\/www.neg.hospedajes.mir.es\/altaAlquilerVehiculo">/);
  assert.match(xml, /<fechaContrato>2026-11-27<\/fechaContrato>/);
  assert.match(xml, /<fechaRecogida>2026-11-27T10:00:00<\/fechaRecogida>/);
  assert.match(xml, /<fechaDevolucion>2026-11-30T09:30:00<\/fechaDevolucion>/);
  assert.match(xml, /<codigoMunicipio>46250<\/codigoMunicipio>/);
  assert.match(xml, /<tipoPago>PLATF<\/tipoPago>/);
  assert.match(xml, /<marca>MCLOUIS<\/marca>/);
  assert.match(xml, /<matricula>1022MPG<\/matricula>/);
  assert.match(xml, /<color>BLANCO<\/color>/);
  assert.match(xml, /<kmRecogida>96885<\/kmRecogida>/);
  assert.match(xml, /<apellido2>SANCHEZ<\/apellido2>/);
  assert.match(xml, /<tipoDocumento>NIF<\/tipoDocumento>/);
  assert.match(xml, /<numeroDocumento>12345678Z<\/numeroDocumento>/);
  assert.match(xml, /<sexo>H<\/sexo>/);
  assert.equal((xml.match(/<rol>/g) || []).length, 2);
  // contrato children in the XSD order
  const order = ["referencia", "fechaContrato", "fechaRecogida", "direccionRecogida", "direccionDevolucion", "fechaDevolucion", "pago"];
  const pos = order.map((t) => xml.indexOf(`<${t}>`));
  assert.deepEqual([...pos].sort((a, b) => a - b), pos);
});

test("what is missing is reported, not invented", () => {
  const { problems } = buildSesRentalXml({ contract, data: { ...data, licenseNumber: "", country: "Narnia" }, vehicle: getVehicle("vlc-yearling"), kmPickup: null });
  assert.ok(problems.some((p) => p.includes("водительского")));
  assert.ok(problems.some((p) => p.includes("Narnia")));
  assert.ok(problems.some((p) => p.includes("пробег")));
});

test("additional driver goes as CS with his own data; rules apply to him too", async () => {
  const { signRuleProblems } = await import("./sign-rules.js");
  const extra = {
    extraDriverName: "Ana Ruiz Gómez", extraDriverSex: "F", extraDriverDocType: "passport", extraDriverDoc: "PA1234567",
    extraDriverDocExpiry: "2030-01-01", extraDriverBirthDate: "1992-02-02", extraDriverNationality: "Ukraine",
    extraDriverStreet: "Main st 5", extraDriverCity: "Kyiv", extraDriverPostalCode: "01001", extraDriverCountry: "Ukraine",
    extraDriverPhone: "+380501112233", extraDriverLicense: "ABC123", extraDriverLicCountry: "Ukraine",
    extraDriverBSince: "2012-01-01", extraDriverLicExpiry: "2031-01-01",
  };
  const { xml, problems } = buildSesRentalXml({ contract, data: { ...data, ...extra }, vehicle: getVehicle("vlc-yearling"), kmPickup: 1, guestIne: "28079", names: { extra: { given: "Ana", first: "Ruiz", second: "Gómez" } } });
  assert.deepEqual(problems, []);
  const unchecked = buildSesRentalXml({ contract, data: { ...data, ...extra }, vehicle: getVehicle("vlc-yearling"), kmPickup: 1, guestIne: "28079" });
  assert.deepEqual(unchecked.problems, ["проверка имени и фамилии второго водителя по документу"]);
  assert.match(xml, /<nombre>Ana<\/nombre>\s*<apellido1>Ruiz<\/apellido1>\s*<apellido2>Gomez<\/apellido2>/);
  assert.match(xml, /<rol>CS<\/rol>/);
  assert.match(xml, /<nombreMunicipio>Kyiv<\/nombreMunicipio>/);
  assert.match(xml, /<nacionalidad>UKR<\/nacionalidad>/);
  const young = signRuleProblems({ ...data, ...extra, extraDriverBirthDate: "2005-01-01" }, { startDate: "2026-11-27", endDate: "2026-11-30", today: "2026-11-28" });
  assert.ok(young.some((p) => p.field === "extraDriverBirthDate" && p.code === "age_under_25"));
});

test("a guessed name is not reported until staff has checked it", () => {
  const split = (...a) => { const n = splitName(...a); return [n.given, n.first, n.second, n.guessed]; };
  // Known: the booking surname, or two words in the order of the booking.
  assert.deepEqual(split("Anna Smith", "", "Anna Smith"), ["Anna", "Smith", "", false]);
  assert.deepEqual(split("Hans Peter Müller", "", "Hans Peter Müller", "Müller"), ["Hans Peter", "Müller", "", false]);
  // Not known: many words, the guest changed the order, another spelling, possible filler.
  for (const a of [
    ["Ana Maria Garcia Lopez", "", "Ana Maria Garcia Lopez"],
    ["Hans Peter Müller", "", ""],
    ["Oleksii Petrenko", "", "Petrenko Oleksii"],
    ["Oleksii Petrenko", "", "Petrenko Oleksii", "Oleksii"],
    ["Petrenko Oleksiy", "", "Oleksii Petrenko", "Petrenko"],
    ["Petrenko Oleksii", "", "Олексій Петренко"],
    ["PETRENKO OLEKSII", "PETRENKO", "Petrenko Oleksii"],
    ["PETRENKO OLEKSII", "PETRENKO", "Petrenko Oleksii", "Oleksii"],
    ["OLENA KL SHEVCHENKO", "SHEVCHENKO", "Olena Shevchenko"],
  ]) assert.equal(splitName(...a).guessed, true, a.join(" / "));
  const d = { ...data, fullName: "Ana Maria Garcia Lopez", surname: "", docType: "nie" };
  const build = (names) => buildSesRentalXml({ contract: { ...contract, guestName: "Ana Maria Garcia Lopez", guestSurname: "" }, data: d, vehicle: getVehicle("vlc-yearling"), kmPickup: 1, names });
  assert.deepEqual(build(null).problems, ["проверка имени и фамилии по документу"]);
  const checked = build({ guest: { given: "Ana Maria", first: "Garcia", second: "Lopez" } });
  assert.deepEqual(checked.problems, []);
  assert.match(checked.xml, /<nombre>Ana Maria<\/nombre>\s*<apellido1>Garcia<\/apellido1>\s*<apellido2>Lopez<\/apellido2>/);
});

test("additional driver: two words are clear, more need a check", () => {
  assert.equal(extraReportName(null, "Bob Brown").guessed, false);
  assert.equal(extraReportName(null, "Mary Ann Brown").guessed, true);
  assert.deepEqual(extraReportName({ given: "Mary Ann", first: "Brown", second: "" }, "Mary Ann Brown"), { given: "Mary Ann", first: "Brown", second: "", guessed: false });
});

test("countries written in Polish and French are recognised", () => {
  for (const [name, code] of [["Polska", "POL"], ["Niemcy", "DEU"], ["Hiszpania", "ESP"], ["France", "FRA"], ["Pologne", "POL"]]) assert.equal(toIso3(name), code, name);
});
