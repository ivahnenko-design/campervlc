import { test } from "node:test";
import assert from "node:assert/strict";
import { inflateRawSync } from "node:zlib";
import { zipOne, soapEnvelope, parseResponse, createSesClient, sesSendContract, sesCheckContract, runSesChecks } from "./ses.js";
import { createMemoryContractStore } from "./contracts.js";

const OK_ALTA = `<SOAP-ENV:Envelope xmlns:SOAP-ENV="http://schemas.xmlsoap.org/soap/envelope/"><SOAP-ENV:Header/><SOAP-ENV:Body><ns3:comunicacionResponse xmlns:ns3="http://www.soap.servicios.hospedajes.mir.es/comunicacion"><respuesta><codigoRetorno>0</codigoRetorno><descripcion>Ok</descripcion><lote>11111111-2222-3333-4444-555555555555</lote></respuesta></ns3:comunicacionResponse></SOAP-ENV:Body></SOAP-ENV:Envelope>`;
const CHECK_ERR = `<SOAP-ENV:Envelope xmlns:SOAP-ENV="http://schemas.xmlsoap.org/soap/envelope/"><SOAP-ENV:Body><ns3:comunicacionResponse xmlns:ns3="x"><respuesta><codigo>0</codigo><descripcion>Ok</descripcion></respuesta><resultado><lote>11111111-2222-3333-4444-555555555555</lote><codigoEstado>6</codigoEstado><descEstado>Se ha ejecutado pero hay errores</descEstado><resultadoComunicaciones><resutadoComunicacion><orden>1</orden><tipoError>Error validación de datos</tipoError><error>Error de validación en la comunicación [1]: [codigoPostal]</error></resutadoComunicacion></resultadoComunicaciones></resultado></ns3:comunicacionResponse></SOAP-ENV:Body></SOAP-ENV:Envelope>`;

test("zip with one UTF-8 file that inflates back", () => {
  const z = zipOne("solicitud.xml", "<a>ñ</a>");
  assert.equal(z.readUInt32LE(0), 0x04034b50);
  const nameLen = z.readUInt16LE(26);
  const compLen = z.readUInt32LE(18);
  const data = z.subarray(30 + nameLen, 30 + nameLen + compLen);
  assert.equal(inflateRawSync(data).toString("utf8"), "<a>ñ</a>");
  assert.equal(z.readUInt32LE(z.length - 22), 0x06054b50);
});

test("SOAP envelope as in the ministry example; responses parsed", () => {
  const env = soapEnvelope({ arrendador: "0000321266", operacion: "A", tipo: "AV", solicitudB64: "QUJD" });
  assert.match(env, /<codigoArrendador>0000321266<\/codigoArrendador><aplicacion>campervlc.com<\/aplicacion><tipoOperacion>A<\/tipoOperacion><tipoComunicacion>AV<\/tipoComunicacion><\/cabecera><solicitud>QUJD<\/solicitud>/);
  assert.deepEqual(parseResponse(OK_ALTA).lote, "11111111-2222-3333-4444-555555555555");
  assert.equal(parseResponse(OK_ALTA).code, 0);
  const c = parseResponse(CHECK_ERR);
  assert.equal(c.state, 6);
  assert.equal(c.errors.length, 1);
});

const signedContract = (over = {}) => ({
  id: "c1", number: "20261210_X", status: "signed", vehicleId: "vlc-yearling", startDate: "2026-12-10", endDate: "2026-12-15",
  pickupTime: "10:00", returnTime: "10:00", email: "a@b.com", phone: "+34600112233", source: "yescapa", guestName: "Anna Smith",
  guestSignature: { at: Date.parse("2026-12-10T09:00:00Z") }, signed: { at: Date.parse("2026-12-10T09:10:00Z"),
    data: { fullName: "Anna Smith", sex: "F", docType: "passport", docNumber: "P123", birthDate: "1990-01-01", nationality: "United Kingdom",
      street: "1 High St", city: "London", postalCode: "N1 1AA", country: "United Kingdom", phone: "+447700900000", licenseNumber: "SMITH901", licenseExpiry: "2030-01-01" } },
  audit: [], ...over,
});

test("signed contract: sent, then accepted or rejected; missing data is not sent", async () => {
  const sent = [];
  const ses = createSesClient({ user: "u", password: "p", arrendador: "0000321266", request: async (body) => { sent.push(body); return { status: 200, body: sent.length === 1 ? OK_ALTA : CHECK_ERR }; } });
  const rec = await sesSendContract(signedContract(), { ses, kmPickup: 1000, now: 1 });
  assert.equal(rec.status, "sent", JSON.stringify(rec));
  assert.equal(rec.lote, "11111111-2222-3333-4444-555555555555");
  assert.match(sent[0], /<tipoComunicacion>AV<\/tipoComunicacion>/);
  const checked = await sesCheckContract(signedContract({ ses: rec }), { ses, now: 2 });
  assert.equal(checked.status, "error");
  assert.equal(checked.errors.length, 1);
  const missing = await sesSendContract(signedContract(), { ses, kmPickup: null, now: 3 });
  assert.equal(missing.status, "needs_data");
  assert.equal(sent.length, 2, "nothing sent without the mileage");
});

test("signed contract with a Cyrillic town and the whole name as surname is sent by itself", async () => {
  const sent = [];
  const ses = createSesClient({ user: "u", password: "p", arrendador: "1", request: async (body) => { sent.push(body); return { status: 200, body: OK_ALTA }; } });
  const c = signedContract({ guestName: "Oleksii Petrenko" });
  Object.assign(c.signed.data, { fullName: "PETRENKO OLEKSII", surname: "PETRENKO OLEKSII", city: "Аликанте", postalCode: "03012", country: "España" });
  const rec = await sesSendContract(c, { ses, kmPickup: 1000, now: 1 });
  assert.equal(rec.status, "sent", JSON.stringify(rec));
  assert.equal(sent.length, 1);
});

test("the booking surname splits a double given name in the report", async () => {
  let xml = "";
  const ses = { sendRental: async (x) => { xml = x; return { code: 0, lote: "L" }; } };
  const c = signedContract({ guestName: "Ana María García López", guestSurname: "García López" });
  c.signed.data.fullName = "Ana María García López";
  assert.equal((await sesSendContract(c, { ses, kmPickup: 1, now: 1 })).status, "sent");
  assert.match(xml, /<nombre>Ana Maria<\/nombre>\s*<apellido1>Garcia<\/apellido1>\s*<apellido2>Lopez<\/apellido2>/);
});

test("daily check updates contracts still in process and reports rejected ones", async () => {
  const store = createMemoryContractStore([signedContract({ ses: { status: "sent", lote: "L1", at: 1 } })]);
  const ses = createSesClient({ user: "u", password: "p", arrendador: "1", request: async () => ({ status: 200, body: CHECK_ERR }) });
  const told = [];
  const out = await runSesChecks({ store, ses, notify: async (c, r) => told.push(r.status), nowMs: 5 });
  assert.deepEqual(out, { checked: 1, ok: 0, error: 1 });
  assert.deepEqual(told, ["error"]);
  assert.equal((await store.get("c1")).contract.ses.status, "error");
});

test("a name checked by staff is sent and kept for the next try", async () => {
  const sent = [];
  const ses = { sendRental: async (x) => { sent.push(x); return { code: 0, lote: "L" }; } };
  const c = signedContract({ guestName: "Ana Maria Garcia Lopez", guestSurname: "" });
  Object.assign(c.signed.data, { fullName: "Ana Maria Garcia Lopez", surname: "" });
  const first = await sesSendContract(c, { ses, kmPickup: 1, now: 1 });
  assert.equal(first.status, "needs_data");
  assert.equal(sent.length, 0, "a guess never goes to the ministry");
  const names = { guest: { given: "Ana Maria", first: "Garcia", second: "Lopez" } };
  const second = await sesSendContract({ ...c, ses: first }, { ses, kmPickup: null, names, now: 2 });
  assert.equal(second.status, "needs_data");
  const third = await sesSendContract({ ...c, ses: second }, { ses, kmPickup: 1, now: 3 });
  assert.equal(third.status, "sent", JSON.stringify(third));
  assert.match(sent[0], /<nombre>Ana Maria<\/nombre>/);
  // Corrected on screen but not confirmed: the old name does not go out.
  const undone = await sesSendContract({ ...c, ses: third }, { ses, kmPickup: 1, names: { guest: null }, now: 4 });
  assert.equal(undone.status, "needs_data");
  assert.equal(undone.names.guest, null);
  assert.equal(sent.length, 1);
});
