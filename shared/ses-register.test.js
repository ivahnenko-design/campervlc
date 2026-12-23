import { test } from "node:test";
import assert from "node:assert/strict";
import { registerRow, registerCsv } from "./ses-register.js";
import { getVehicle } from "./vehicles.js";

const data = {
  fullName: "Saul Jara Sánchez", surname: "JARA SÁNCHEZ", sex: "M", docType: "dni", docNumber: "12345678Z",
  birthDate: "1990-05-01", nationality: "España", street: "Calle Mayor 1", city: "Madrid", postalCode: "28013",
  country: "España", phone: "+34600112233", licenseNumber: "12345678Z", licenseExpiry: "2030-01-01",
};

test("rental register: one row per contract, Excel CSV", () => {
  const c = {
    id: "x", number: "N1", startDate: "2026-12-10", endDate: "2026-12-15", pickupTime: "10:00", returnTime: "9:00",
    email: "a@b.c", source: "web", priceTotal: 900,
    guestSignature: { at: Date.parse("2026-12-10T09:00:00Z") }, signed: { at: Date.parse("2026-12-10T09:05:00Z"), data },
  };
  const row = registerRow(c, { vehicle: getVehicle("vlc-yearling"), kmPickup: 1000, booking: { createdAt: "2026-11-01T10:00:00Z" } });
  const get = (h) => row.find(([k]) => k === h)?.[1];
  assert.equal(get("Vehículo: bastidor"), "VF1VC000171608514");
  assert.equal(get("Arrendatario y conductor principal: segundo apellido"), "SÁNCHEZ");
  assert.equal(get("Pago: fecha"), "2026-11-01");
  assert.equal(get("Recogida: lugar"), "Camí del Ribàs, 23, 46026 Valencia");
  assert.equal(get("Conservar hasta"), "2029-12-15");
  const csv = registerCsv([row]);
  assert.ok(csv.startsWith("﻿Nº contrato;"));
  assert.equal(csv.trim().split("\r\n").length, 2);
});

test("register: card of a site booking, last digits only", () => {
  const c = { id: "y", number: "N2", startDate: "2026-12-10", endDate: "2026-12-12", source: "web", signed: { at: 1, data } };
  const row = registerRow(c, { card: { brand: "visa", last4: "4242", expMonth: 3, expYear: 2029, holder: "SAUL JARA" } });
  const get = (h) => row.find(([k]) => k === h)?.[1];
  assert.equal(get("Pago: medio"), "VISA **** 4242 (Stripe)");
  assert.equal(get("Pago: caducidad tarjeta"), "03/2029");
  assert.equal(get("Pago: titular"), "SAUL JARA");
});

test("the pickup place names the camper's own city", () => {
  const row = registerRow({ id: "c1", startDate: "2027-03-01", endDate: "2027-03-04" }, { vehicle: getVehicle("alc-partner") });
  assert.equal(Object.fromEntries(row)["Recogida: lugar"], "Calle Bailarín José Espadero, 7A, 03015 Alicante");
});

test("register: the name staff checked for the ministry", () => {
  const c = {
    id: "x", startDate: "2026-12-10", endDate: "2026-12-15", guestName: "Ana Maria Garcia Lopez",
    signed: { at: 1, data: { ...data, fullName: "Ana Maria Garcia Lopez", surname: "" } },
    ses: { names: { guest: { given: "Ana Maria", first: "Garcia", second: "Lopez" } } },
  };
  const get = (h) => registerRow(c).find(([k]) => k === `Arrendatario y conductor principal: ${h}`)?.[1];
  assert.deepEqual([get("nombre"), get("primer apellido"), get("segundo apellido")], ["Ana Maria", "Garcia", "Lopez"]);
});
