// The campers Camper Retreat S.L. rents out: one registry for the server (api/)
// and the browser (src/). Prices and free km per night are per camper
// (VEHICLE_PRICING in ./pricing.js); seasons, minimum nights and extras are
// the same for every camper.
//
// Adding a camper = filling in its entry here (+ photos and texts in
// src/data/fleet.ts) and setting `active: true`. While only one camper is
// active the public site looks exactly as with a single camper (no city switch).
//
// No secrets and no email addresses here: this file ends up in the browser.
// `ownerKey` and `yescapaIcalEnv` only NAME environment variables that the
// server reads (see api/_lib/vehicles.js).

/** @typedef {"es"|"en"|"de"|"it"|"nl"|"pl"|"fr"|"ru"|"uk"} Lang */

export const VEHICLES = [
  {
    id: "vlc-yearling",
    active: true,
    city: {
      slug: "valencia",
      es: "Valencia",
      en: "Valencia",
      de: "Valencia",
      it: "Valencia",
      nl: "Valencia",
      pl: "Walencja",
      fr: "Valence",
      ru: "Валенсия",
      uk: "Валенсія",
    },
    pickupAddress: "Camí del Ribàs, 23, 46026 Valencia",
    coords: { lat: 39.4324, lng: -0.35992 },
    plate: "1022MPG",
    plateDisplay: "1022 MPG",
    brand: "McLouis",
    model: "Yearling 89G",
    // From the technical sheet (ficha técnica); the Interior Ministry asks for them.
    vin: "VF1VC000171608514",
    color: "Blanco",
    // Metres. The sheet says 2.96 high without the roof air conditioner this camper has:
    // the owner gives 3.28 with it. Length from the sheet (ficha técnica, F.6).
    heightM: 3.28,
    lengthM: 7.48,
    // Interior Ministry codes (SES.HOSPEDAJES): brand table and the pickup
    // place as registered there for Camper Retreat S.L. (entity 0000321266,
    // establishment "Camper Retreat VLC - Parking"), INE code Valencia = 46250.
    sesBrand: "MCLOUIS",
    sesPickup: { direccion: "Camí del Ribàs, 23", codigoMunicipio: "46250", codigoPostal: "46026", provincia: "Valencia/València", municipio: "Valencia" },
    name: "McLouis Yearling 89G",
    capacity: 5,
    // Who gets this camper's bookings, cancellations and signed contracts.
    // "owner" is the company owner himself (OWNER_EMAIL / CONTRACT_OWNER_EMAIL).
    ownerKey: "owner",
    // Env var with the iCal export URL of this camper's Yescapa listing.
    yescapaIcalEnv: "YESCAPA_ICS_URL",
    // Blank rental contract (public/...) the guest signs for this camper.
    contractPdfPath: "/contracts/contrato-v10.pdf",
    // Outline drawing (public/...) the handover report marks damage on; null = a plain list.
    diagram: { path: "/images/acta/vlc-yearling.png", width: 570, height: 710 },
  },
  {
    // The partner's camper, rented from Alicante. Page photos and texts: src/data/fleet.ts.
    id: "alc-partner",
    active: true,
    // TEST WINDOW (owner, 2026-12-21): the site books it from today for test rentals, while
    // Yescapa stays closed until 30.12, so Yescapa's own closed days before that are ignored.
    // To close again: replace with availableFrom: "2026-12-30".
    yescapaIgnoreBefore: "2026-12-30",
    city: {
      slug: "alicante",
      es: "Alicante",
      en: "Alicante",
      de: "Alicante",
      it: "Alicante",
      nl: "Alicante",
      pl: "Alicante",
      fr: "Alicante",
      ru: "Аликанте",
      uk: "Аліканте",
    },
    pickupAddress: "Calle Bailarín José Espadero, 7A, 03015 Alicante",
    coords: null, // the map link searches by the address
    plate: "9318NVW",
    plateDisplay: "9318 NVW",
    // From the registration document (permiso de circulación) of 14.12.2026.
    vin: "ZFA250003TMD11486",
    color: "Gris",
    // Metres, from the sheet: 2.84 high, "may grow to 2.92 with a roof air conditioner";
    // 2.92 is taken, to be on the safe side.
    heightM: 2.92,
    lengthM: 5.998,
    sesBrand: "KNAUS",
    // As registered at SES.HOSPEDAJES ("Camper Retreat Alicante - Parking"), INE code Alicante = 03014.
    sesPickup: { direccion: "Calle Bailarín José Espadero, 7A", codigoMunicipio: "03014", codigoPostal: "03015", provincia: "Alicante/Alacant", municipio: "Alicante/Alacant" },
    brand: "Knaus",
    model: "Boxlife 600 DQ Platinum Selection",
    name: "Knaus Boxlife 600 DQ",
    capacity: 4,
    ownerKey: "partner",
    yescapaIcalEnv: "YESCAPA_ICS_URL_ALC",
    contractPdfPath: "/contracts/contrato-v10-knaus.pdf", // own blank: Knaus header, 200 km, Alicante (build.py v10-knaus)
    diagram: null,
  },
];

/** Vehicle 1. Records saved before there was a second camper belong to it. */
export const DEFAULT_VEHICLE_ID = "vlc-yearling";

/** Env var holding the address of each camper owner (server only). */
export const OWNER_EMAIL_ENV = { owner: "OWNER_EMAIL", partner: "PARTNER_EMAIL" };

const byId = new Map(VEHICLES.map((v) => [v.id, v]));

export function getVehicle(id) {
  return byId.get(id) || null;
}

/**
 * Days (yyyy-MM-dd) before the camper's first rental day (`availableFrom`),
 * to be treated as taken. A year back is enough: past days can't be booked.
 */
export function daysBeforeAvailable(vehicleId) {
  const from = byId.get(vehicleId)?.availableFrom;
  if (!from) return [];
  const end = Date.parse(`${from}T00:00:00Z`);
  return Array.from({ length: 400 }, (_, i) => new Date(end - (400 - i) * 86_400_000).toISOString().slice(0, 10));
}

/** Days of the camper's Yescapa feed the site counts (see `yescapaIgnoreBefore`). */
export function yescapaDays(vehicleId, days) {
  const from = byId.get(vehicleId)?.yescapaIgnoreBefore;
  return from ? [...days].filter((d) => d >= from) : [...days];
}

export function activeVehicles() {
  return VEHICLES.filter((v) => v.active);
}

export function isActiveVehicleId(id) {
  return typeof id === "string" && !!byId.get(id)?.active;
}

export function defaultVehicle() {
  return byId.get(DEFAULT_VEHICLE_ID);
}

/**
 * The camper a booking, hold, contract or import belongs to. Records without
 * (or with an unknown) vehicleId were made when there was one camper: vehicle 1.
 */
export function vehicleOf(record) {
  const id = record && typeof record === "object" ? record.vehicleId : undefined;
  return typeof id === "string" && byId.has(id) ? id : DEFAULT_VEHICLE_ID;
}

/** "1022 mpg", "1022-MPG"... -> "1022MPG" (letters upper-case, no spaces or dashes). */
export function normalizePlate(value) {
  return String(value ?? "")
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "");
}

/** The camper with this number plate (any spelling), or null. */
export function vehicleByPlate(plate) {
  const p = normalizePlate(plate);
  if (!p) return null;
  return VEHICLES.find((v) => v.plate && normalizePlate(v.plate) === p) || null;
}

/** Active camper for a city slug ("alicante"), or null. */
export function vehicleByCity(slug) {
  const s = String(slug ?? "").trim().toLowerCase();
  return activeVehicles().find((v) => v.city.slug === s) || null;
}

/** City name in a language (falls back to Spanish). */
export function cityName(vehicle, lang) {
  const v = typeof vehicle === "string" ? getVehicle(vehicle) : vehicle;
  if (!v) return "";
  return v.city[String(lang || "").slice(0, 2)] || v.city.es;
}

/** "McLouis Yearling 89G · 1022 MPG" for emails and admin lists. */
export function vehicleLabel(vehicle) {
  const v = typeof vehicle === "string" ? getVehicle(vehicle) : vehicle;
  if (!v) return "";
  return [v.name || v.city.es, v.plateDisplay].filter(Boolean).join(" · ");
}
