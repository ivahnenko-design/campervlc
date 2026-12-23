// Rental register required by Real Decreto 933/2021, art. 5 ("registro
// informático" with the data of annex II, kept 3 years after the rental). One
// row per signed contract; the admin shows it and downloads it for Excel.
import { extraReportName, reportName } from "./ses-xml.js";
import { extraAsMain, hasExtraDriver } from "./extra-driver.js";

const DOC = { dni: "DNI", nie: "NIE / TIE", passport: "Pasaporte", id_card: "Documento de identidad" };
const SEX = { M: "Hombre", F: "Mujer", X: "Otro" };
const PAY = { yescapa: "Plataforma de pago (Yescapa)", web: "Tarjeta (Stripe, campervlc.com)" };
const MIR = { ok: "Aceptada", sent: "Enviada", error: "Rechazada", needs_data: "Pendiente: faltan datos", failed: "No enviada" };
export const LESSOR = "Camper Retreat S.L., CIF B56742075, C/ Donoso Cortés 26, 5.º izq., 03012 Alicante, España";

const day = (ms) => (ms ? new Date(ms).toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" }) : "");
const stamp = (ms) =>
  ms ? new Date(ms).toLocaleString("sv-SE", { timeZone: "Europe/Madrid", hour12: false }).slice(0, 16) : "";

function person(prefix, d, n) {
  return [
    [`${prefix}: nombre`, n.given],
    [`${prefix}: primer apellido`, n.first],
    [`${prefix}: segundo apellido`, n.second],
    [`${prefix}: sexo`, SEX[d.sex] || ""],
    [`${prefix}: tipo de documento`, DOC[d.docType] || d.docType || ""],
    [`${prefix}: número de documento`, d.docNumber || ""],
    [`${prefix}: número de soporte`, d.docSupport || ""],
    [`${prefix}: documento válido hasta`, d.docExpiry || ""],
    [`${prefix}: nacionalidad`, d.nationality || ""],
    [`${prefix}: fecha de nacimiento`, d.birthDate || ""],
    [`${prefix}: dirección`, d.street || ""],
    [`${prefix}: localidad`, d.city || ""],
    [`${prefix}: código postal`, d.postalCode || ""],
    [`${prefix}: país`, d.country || ""],
    [`${prefix}: teléfono`, d.phone || ""],
    [`${prefix}: permiso tipo`, d.licenseNumber || d.licenseExpiry ? "B" : ""],
    [`${prefix}: permiso número`, d.licenseNumber || ""],
    [`${prefix}: permiso país`, d.licenseCountry || ""],
    [`${prefix}: permiso válido hasta`, d.licenseExpiry || ""],
    [`${prefix}: clase B desde`, d.licenseBSince || ""],
  ];
}

function keepUntil(endDate) {
  const end = Date.parse(`${endDate}T12:00:00Z`);
  return Number.isFinite(end) ? new Date(end + 3 * 365.25 * 864e5).toISOString().slice(0, 10) : "";
}

/**
 * @param {object} c signed contract
 * @param {{ vehicle?: object, kmPickup?: number|null, kmReturn?: number|null, booking?: object|null }} more
 * @returns {[header: string, value: string|number][]}
 */
export function registerRow(c, { vehicle = null, kmPickup = null, kmReturn = null, booking = null, card = null } = {}) {
  const d = c.signed?.data || {};
  const x = hasExtraDriver(d) && d.extraDriverDocType ? extraAsMain(d) : null;
  const pickup = vehicle?.sesPickup
    ? `${vehicle.sesPickup.direccion}, ${vehicle.sesPickup.codigoPostal} ${vehicle.city?.es || "Valencia"}`
    : vehicle?.pickupAddress || "";
  const paidAt = booking?.paidAt || booking?.createdAt || null;
  const oldExtra = hasExtraDriver(d) && !x ? [d.extraDriverName, d.extraDriverDoc, d.extraDriverLicense].filter(Boolean).join(" · ") : "";
  return [
    ["Nº contrato", c.number || c.id],
    ["Origen del registro", c.history ? `Histórico (${c.historySource || "datos de factura y reserva"})` : "Contrato firmado en campervlc.com"],
    ["Fecha del contrato", day(c.guestSignature?.at || c.signed?.at)],
    ["Lugar del contrato", pickup],
    ["Firma arrendatario", stamp(c.guestSignature?.at || c.signed?.at)],
    ["Firma arrendador", stamp(c.signed?.at)],
    ["Arrendador", LESSOR],
    ["Recogida: lugar", pickup],
    ["Recogida: fecha y hora", `${c.startDate} ${c.pickupTime || ""}`.trim()],
    ["Devolución: lugar", pickup],
    ["Devolución: país", "España"],
    ["Devolución: fecha y hora", `${c.endDate} ${c.returnTime || ""}`.trim()],
    ["Vehículo: tipo", "Autocaravana"],
    ["Vehículo: marca", vehicle?.brand || ""],
    ["Vehículo: modelo", vehicle?.model || ""],
    ["Vehículo: matrícula", vehicle?.plateDisplay || ""],
    ["Vehículo: bastidor", vehicle?.vin || ""],
    ["Vehículo: color", vehicle?.color || ""],
    ["Km recogida", kmPickup ?? ""],
    ["Km devolución", kmReturn ?? ""],
    ["Arrendatario: correo electrónico", c.email || ""],
    ...person("Arrendatario y conductor principal", d, reportName(c.ses?.names?.guest, d.fullName || "", d.surname || "", c.guestName, c.guestSurname || booking?.guestLastName)),
    ...person("Segundo conductor", x || {}, extraReportName(c.ses?.names?.extra, x?.fullName || "")),
    ["Segundo conductor (datos antiguos)", oldExtra],
    ["Pago: tipo", PAY[c.source] || ""],
    ["Pago: medio", card?.last4 ? `${(card.brand || "tarjeta").toUpperCase()} **** ${card.last4} (Stripe)` : c.source === "yescapa" ? "Yescapa" : c.source === "web" ? "Stripe" : ""],
    ["Pago: titular", card?.holder || d.fullName || c.guestName || ""],
    ["Pago: caducidad tarjeta", card?.expMonth && card?.expYear ? `${String(card.expMonth).padStart(2, "0")}/${card.expYear}` : ""],
    ["Pago: fecha", day(paidAt)],
    ["Pago: importe total (EUR, IVA incl.)", c.priceTotal ?? ""],
    ["Reserva", c.bookingRef || ""],
    ["Comunicación MIR: estado", MIR[c.ses?.status] || ""],
    ["Comunicación MIR: lote", c.ses?.lote || ""],
    ["Conservar hasta", keepUntil(c.endDate)],
  ];
}

/** Rows -> CSV for Excel (UTF-8 BOM, ";" as Spanish Excel expects). */
export function registerCsv(rows) {
  if (!rows.length) return "﻿";
  const cell = (v) => {
    const s = String(v ?? "");
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = rows[0].map(([h]) => cell(h)).join(";");
  return "﻿" + [head, ...rows.map((r) => r.map(([, v]) => cell(v)).join(";"))].join("\r\n") + "\r\n";
}
