// One rental as the XML of SES.HOSPEDAJES "Alta masiva → Alquiler de vehículo"
// (template 2-plantilla.xml and "Instrucciones v1.2.0" of the Interior Ministry,
// Real Decreto 933/2021). Pure: the order page builds it from the contract data
// and offers it as a file to upload at hospedajes.ses.mir.es.
import { toIso3 } from "./iso3.js";
import { extraAsMain, hasExtraDriver } from "./extra-driver.js";
import { ineFor } from "./ine-lookup.js";
import { licenceNumberOf, extraLicenceNumberOf } from "./spanish-licence.js";

const NS = "http://www.neg.hospedajes.mir.es/altaAlquilerVehiculo";
const DOC = { dni: "NIF", nie: "NIE", passport: "PAS", id_card: "OTRO" };
const SEX = { M: "H", F: "M", X: "O" };
const PAY = { yescapa: "PLATF", web: "TARJT" };

const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
/** Latin letters only, as the ministry asks for names. */
const latin = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z' -]/g, "")
    .replace(/\s+/g, " ")
    .trim();
const tag = (name, value, pad) =>
  value === undefined || value === null || String(value).trim() === ""
    ? ""
    : `${pad}<${name}>${esc(String(value).trim())}</${name}>\n`;
const hhmm = (t) => (/^\d{1,2}:\d{2}$/.test(t || "") ? `${t.padStart(5, "0")}:00` : "00:00:00");
/** "+34 600 11 22 33" -> "+34600112233" */
const phone = (p) => String(p || "").replace(/[^\d+]/g, "").slice(0, 20);

/** Words of only K and L are "<<<" of the document misread by OCR ("LLL LKL"), not names. */
const nameWords = (s) => String(s || "").trim().split(/\s+/).filter((w) => w && !/^[KL]{3,}$/i.test(w));
const wordKey = (w) => latin(w).toUpperCase();
const sameWords = (a, b) => a.length === b.length && a.every((w, i) => wordKey(w) && wordKey(w) === wordKey(b[i]));

/**
 * Given name and two surnames. In this order: the surname stored with the data
 * (older contracts), the booking's own surname, two words in the same order as
 * on the booking. Anything else is a guess (guessed: true) and is not reported
 * to the ministry until staff has checked it.
 * Older contracts may hold the whole name as the surname ("PETRENKO OLEKSII"):
 * the order of the words on the booking settles it, or the given name stays empty.
 */
export function splitName(fullName, surname, bookingName = "", bookingSurname = "") {
  const full = nameWords(fullName);
  const sur = nameWords(surname);
  const booked = nameWords(bookingName);
  // "KL" may also be misread filler: only staff can tell.
  const filler = full.some((w) => /^[KL]{2}$/i.test(w));
  const at = (i, guessed = false, surnames = full.slice(i)) => {
    return { given: full.slice(0, i).join(" "), first: surnames[0] || "", second: surnames.slice(1).join(" "), guessed: guessed || filler };
  };
  const endsWith = (tail) => tail.length > 0 && tail.length < full.length && sameWords(full.slice(-tail.length), tail);
  if (endsWith(sur)) return at(full.length - sur.length, false, sur);
  const tail = nameWords(bookingSurname);
  const whole = sur.length > 0 && sameWords(full, sur);
  // A stored surname that is not at the end contradicts the booking: staff decides.
  if (!whole && endsWith(tail)) return at(full.length - tail.length, sur.length > 0);
  // The booking has exactly the same words with the end moved to the front, in one way only.
  const cuts = full.map((_, i) => i).filter((i) => i > 0 && sameWords([...full.slice(i), ...full.slice(0, i)], booked));
  if (cuts.length === 1 && !sameWords(full, booked)) {
    const [i] = cuts;
    // Without the document's surname it may be the booking that had the words swapped.
    return { given: full.slice(i).join(" "), first: full[0], second: full.slice(1, i).join(" "), guessed: !whole || filler };
  }
  if (whole) return at(0);
  return at(1, !(full.length === 2 && !sur.length && !tail.length && sameWords(full, booked)));
}

/** The name staff checked against the document wins over any splitting. */
export function reportName(checked, ...split) {
  if (checked?.given && checked?.first) return { given: checked.given, first: checked.first, second: checked.second || "", guessed: false };
  return splitName(...split);
}

/** The additional driver types the name once; two words are given name and surname. */
export function extraReportName(checked, fullName) {
  return reportName(checked, fullName, "", nameWords(fullName).length === 2 ? fullName : "");
}

function address(a, pad) {
  const spain = a.pais === "ESP";
  return (
    tag("direccion", a.direccion, pad) +
    (spain ? tag("codigoMunicipio", a.codigoMunicipio, pad) : tag("nombreMunicipio", a.nombreMunicipio, pad)) +
    tag("codigoPostal", a.codigoPostal, pad) +
    tag("pais", a.pais, pad)
  );
}

/**
 * @param {object} p
 * @param {object} p.contract  number/id, startDate, endDate, pickupTime, returnTime, email, phone, guestName, guestSurname, source, signedAt/guestSignedAt (ms)
 * @param {Record<string,string>} p.data  the checked guest data (fullName, surname, sex, docType, docNumber, ...)
 * @param {object} p.vehicle  brand, model, plateDisplay, vin, color, sesBrand, sesPickup {direccion, codigoMunicipio, codigoPostal}
 * @param {number|null} p.kmPickup  odometer at handover (acta)
 * @param {number|null} [p.kmReturn]
 * @param {string} [p.guestIne]  INE code of the guest's town when they live in Spain
 * @param {{guest?: object|null, extra?: object|null}} [p.names]  names checked by staff: { given, first, second }
 * @returns {{ xml: string, problems: string[] }} problems: what the ministry will reject
 */
export function buildSesRentalXml({ contract, data, vehicle, kmPickup, kmReturn = null, guestIne = "", extraIne = "", names = null }) {
  // Guests living in Spain: the INE code comes from their town and postal code
  // unless staff typed one (shared/ine-lookup.js).
  guestIne = guestIne || ineFor(data?.city, data?.postalCode);
  extraIne = extraIne || ineFor(data?.extraDriverCity, data?.extraDriverPostalCode);
  const d0 = data || {};
  // Spanish licence: its number is the DNI/NIE (older contracts may lack it).
  const d = { ...d0, licenseNumber: licenceNumberOf(d0), extraDriverLicense: hasExtraDriver(d0) ? extraLicenceNumberOf(d0) : d0.extraDriverLicense };
  const problems = [];
  const need = (ok, what) => {
    if (!ok) problems.push(what);
  };
  const n = reportName(names?.guest, d.fullName, d.surname, contract.guestName, contract.guestSurname);
  const nombre = latin(n.given);
  const ap1 = latin(n.first);
  const ap2 = latin(n.second);
  const tipoDoc = DOC[d.docType] || "";
  const nat = toIso3(d.nationality);
  const pais = toIso3(d.country);
  const spainHome = pais === "ESP";
  const signedAt = contract.guestSignedAt || contract.signedAt || null;
  const fechaContrato = signedAt
    ? new Date(signedAt).toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" })
    : contract.startDate;
  const pick = vehicle?.sesPickup || null;
  const color = String(vehicle?.color || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase();

  need(signedAt, "договор ещё не подписан");
  need(nombre && ap1, "имя и фамилия");
  need(!(nombre && ap1 && n.guessed), "проверка имени и фамилии по документу");
  need(tipoDoc === "NIF" ? !!ap2 : true, "вторая фамилия (обязательна для DNI)");
  need(tipoDoc && d.docNumber, "тип и номер документа");
  need(d.phone || contract.phone || contract.email, "телефон или e-mail");
  need((d.street || "").trim() && (d.postalCode || "").trim(), "адрес и индекс клиента");
  need(pais, `страна проживания («${d.country || ""}» не распознана)`);
  need(!spainHome || /^\d{5}$/.test(guestIne || ""), "код муниципалитета INE (клиент живёт в Испании)");
  need(spainHome || (d.city || "").trim(), "город клиента");
  need(d.licenseNumber, "номер водительского удостоверения");
  need(d.licenseExpiry, "срок действия водительского удостоверения");
  need(pick, "адрес выдачи автодома (код INE) в настройках автодома");
  need(vehicle?.sesBrand && vehicle?.vin && vehicle?.plateDisplay, "марка, номер кузова (VIN) и номер автодома");
  need(Number.isFinite(kmPickup), "пробег при выдаче (акт выдачи)");
  need(PAY[contract.source], "способ оплаты");
  if (d.nationality && !nat) problems.push(`гражданство «${d.nationality}» не распознано`);

  const P = "            ";
  const person = (rol, x = null) => (x ? personXml(rol, x) : mainXml(rol));
  const mainXml = (rol) =>
    `      <persona>\n        <datosPersona>\n` +
    tag("rol", rol, "          ") +
    tag("nombre", nombre, "          ") +
    tag("apellido1", ap1, "          ") +
    tag("apellido2", ap2, "          ") +
    tag("tipoDocumento", tipoDoc, "          ") +
    tag("numeroDocumento", String(d.docNumber || "").replace(/\s/g, "").toUpperCase(), "          ") +
    tag("fechaNacimiento", d.birthDate, "          ") +
    tag("nacionalidad", nat, "          ") +
    tag("sexo", SEX[d.sex], "          ") +
    `          <direccion>\n` +
    address(
      {
        direccion: [d.street].filter(Boolean).join(", "),
        codigoMunicipio: guestIne,
        nombreMunicipio: d.city,
        codigoPostal: d.postalCode,
        pais,
      },
      P,
    ) +
    `          </direccion>\n` +
    tag("telefono", phone(d.phone || contract.phone), "          ") +
    tag("correo", contract.email, "          ") +
    `        </datosPersona>\n` +
    `        <permisoConducir>\n` +
    tag("tipo", "B", "          ") +
    tag("validez", d.licenseExpiry, "          ") +
    tag("numero", d.licenseNumber, "          ") +
    `        </permisoConducir>\n` +
    `      </persona>\n`;

  // Additional driver (conductor secundario), same blocks as the main one.
  const personXml = (rol, x) => {
    const xn = extraReportName(names?.extra, x.fullName);
    const xpais = toIso3(x.country);
    return (
      `      <persona>\n        <datosPersona>\n` +
      tag("rol", rol, "          ") +
      tag("nombre", latin(xn.given), "          ") +
      tag("apellido1", latin(xn.first), "          ") +
      tag("apellido2", latin(xn.second), "          ") +
      tag("tipoDocumento", DOC[x.docType] || "", "          ") +
      tag("numeroDocumento", String(x.docNumber || "").replace(/\s/g, "").toUpperCase(), "          ") +
      tag("fechaNacimiento", x.birthDate, "          ") +
      tag("nacionalidad", toIso3(x.nationality), "          ") +
      tag("sexo", SEX[x.sex], "          ") +
      `          <direccion>\n` +
      address({ direccion: x.street, codigoMunicipio: extraIne, nombreMunicipio: x.city, codigoPostal: x.postalCode, pais: xpais }, P) +
      `          </direccion>\n` +
      tag("telefono", phone(x.phone), "          ") +
      `        </datosPersona>\n        <permisoConducir>\n` +
      tag("tipo", "B", "          ") +
      tag("validez", x.licenseExpiry, "          ") +
      tag("numero", x.licenseNumber, "          ") +
      `        </permisoConducir>\n      </persona>\n`
    );
  };
  const extra = hasExtraDriver(d) ? extraAsMain(d) : null;
  if (extra) {
    const xn = extraReportName(names?.extra, extra.fullName);
    need(latin(xn.given) && latin(xn.first), "имя и фамилия второго водителя");
    need(!(latin(xn.given) && latin(xn.first) && xn.guessed), "проверка имени и фамилии второго водителя по документу");
    need(DOC[extra.docType] !== "NIF" || latin(xn.second), "вторая фамилия второго водителя (DNI)");
    need(DOC[extra.docType] && extra.docNumber, "документ второго водителя");
    need(extra.street && extra.postalCode, "адрес второго водителя");
    need(toIso3(extra.country), `страна второго водителя («${extra.country}» не распознана)`);
    need(toIso3(extra.country) !== "ESP" || /^\d{5}$/.test(extraIne || ""), "код INE города второго водителя");
    need(extra.licenseNumber && extra.licenseExpiry, "права второго водителя");
  }

  const place = (name) =>
    pick
      ? `        <${name}>\n` +
        address({ direccion: pick.direccion, codigoMunicipio: pick.codigoMunicipio, codigoPostal: pick.codigoPostal, pais: "ESP" }, "          ") +
        `        </${name}>\n`
      : "";

  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<ns2:peticion xmlns:ns2="${NS}">\n  <solicitud>\n    <comunicacion>\n      <contrato>\n` +
    tag("referencia", contract.number || contract.id, "        ") +
    tag("fechaContrato", fechaContrato, "        ") +
    tag("fechaRecogida", `${contract.startDate}T${hhmm(contract.pickupTime)}`, "        ") +
    place("direccionRecogida") +
    place("direccionDevolucion") +
    tag("fechaDevolucion", `${contract.endDate}T${hhmm(contract.returnTime)}`, "        ") +
    `        <pago>\n` +
    tag("tipoPago", PAY[contract.source] || "OTRO", "          ") +
    tag("medioPago", contract.source === "yescapa" ? "Yescapa" : contract.source === "web" ? "Stripe" : "", "          ") +
    tag("titular", [nombre, ap1, ap2].filter(Boolean).join(" "), "          ") +
    `        </pago>\n      </contrato>\n      <vehiculo>\n` +
    tag("categoria", "Autocaravana", "        ") +
    tag("tipo", "CAMPER", "        ") +
    tag("marca", vehicle?.sesBrand, "        ") +
    tag("modelo", vehicle?.model, "        ") +
    tag("matricula", String(vehicle?.plateDisplay || "").replace(/\s/g, ""), "        ") +
    tag("numeroBastidor", vehicle?.vin, "        ") +
    tag("color", color || "OTRO", "        ") +
    tag("kmRecogida", Number.isFinite(kmPickup) ? Math.round(kmPickup) : "", "        ") +
    tag("kmDevolucion", Number.isFinite(kmReturn) ? Math.round(kmReturn) : "", "        ") +
    `      </vehiculo>\n` +
    person("TI") +
    person("CP") +
    (extra ? person("CS", extra) : "") +
    `    </comunicacion>\n  </solicitud>\n</ns2:peticion>\n`;
  return { xml, problems };
}
