// What goes where on contract blank v9 (public/contracts/contrato-v9.pdf): the
// positions come from shared/contract-layout-v9.js (scripts/contract-v9/build.py).
// One list of pieces serves the signed PDF (api/_lib/contract-pdf.js) and the
// preview on the signing page, so the guest sees exactly what will be signed.
// Piece kinds: text (in a cell), tick (X in a box), mark (damage on the drawing).
import layout from "./contract-layout-v9.js";
import layoutKnaus from "./contract-layout-v10-knaus.js";
import { blankValues, DOC_LABEL } from "./contract-blanks.js";
import { checklistFor, DAMAGE_TYPES, kmPlanFromExtras } from "./acta.js";
import { territoryText } from "./countries-abroad.js";
import { getVehicle, vehicleOf } from "./vehicles.js";

export const LAYOUT_V9 = layout;
export const LAYOUT_V10_KNAUS = layoutKnaus;
export const V9_PDF_PATH = "/contracts/contrato-v9.pdf";

/**
 * Blanks of another camper, by vehicle id and contract version (scripts/contract-v9/build.py
 * v10-knaus). Same legal text and lessor as the McLouis blank of that version; only the
 * camper's description, the km allowance, the place of handover and the annex rows differ.
 * Every other contract (all McLouis ones) keeps the McLouis blank of its version.
 */
export const VEHICLE_BLANKS = {
  "alc-partner": {
    "2026-12-v10": {
      pdf: "/contracts/contrato-v10-knaus.pdf",
      layout: layoutKnaus,
      preview: { base: "/contracts/v10-knaus/page-", pages: layoutKnaus.pages },
      translations: "v10-knaus",
    },
  },
};

/** The camper of a contract record or of its public view (`vehicle.id` on the signing page). */
const vehicleIdOf = (contract) => (contract?.vehicleId ? vehicleOf(contract) : contract?.vehicle?.id || vehicleOf(contract));

/** The camper-specific blank of this contract, or null (McLouis: the blank of its version). */
export function vehicleBlankOf(contract) {
  return VEHICLE_BLANKS[vehicleIdOf(contract)]?.[contract?.version] || null;
}

/** Fill layout of the contract: the camper's own blank, else the v9/v10 layout. */
export const layoutOf = (contract) => vehicleBlankOf(contract)?.layout || layout;
/**
 * Contract versions printed with this layout. v10 (2026-12-06) is the v9 blank with one
 * figure changed in 3.4 (grace 60 minutes instead of 30); scripts/contract-v9/build.py v10
 * checks that every slot and box stays where v9 has it.
 */
export const V9_LAYOUT_VERSIONS = ["2026-12-v9", "2026-12-v10"];
export const V9_LAYOUT_PDF_PATHS = [
  V9_PDF_PATH,
  "/contracts/contrato-v10.pdf",
  ...Object.values(VEHICLE_BLANKS).flatMap((byVersion) => Object.values(byVersion).map((b) => b.pdf)),
];
/** True when the contract (by version) is filled in with LAYOUT_V9. */
export const usesLayoutV9 = (version) => V9_LAYOUT_VERSIONS.includes(version);
/**
 * Informative translation of the clauses (scripts/conditions-pdf.mjs) for ru/uk/de/it/nl
 * guests, by contract version: v10 -> public/contracts/v10/ (60 min in 3.4), v9 ->
 * public/contracts/v9/ (7 working days in 5.3, 30 min in 3.4), older ones the v8 set (14 days).
 */
const TRANSLATION_DIR = { "2026-12-v10": "v10", "2026-12-v9": "v9" };
/** Polish and French came with v10: older contracts have no such file. */
export const hasTranslation = (version, lang) => !["pl", "fr"].includes(lang) || version === "2026-12-v10";
/** `vehicleId` (optional): the Knaus has its own set (200 km in 3.1, height in 6.4). */
export const translationPdfPath = (version, lang, vehicleId = null) =>
  `/contracts/${VEHICLE_BLANKS[vehicleId]?.[version]?.translations || TRANSLATION_DIR[version] || "v8"}/traduccion-${lang}.pdf`;

const dmy = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso || "") ? iso.split("-").reverse().join("/") : iso || "");
/** "2026-11-27T14:05" -> "27/11/2026 14:05". */
const wall = (v) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})$/.exec(String(v || ""));
  return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}` : "";
};
const dateOf = (ms) =>
  new Date(ms).toLocaleDateString("es-ES", { timeZone: "Europe/Madrid", day: "2-digit", month: "2-digit", year: "numeric" });
const FUEL = { 0: "vacío · empty", 1: "1/4", 2: "1/2", 3: "3/4", 4: "lleno · full" };
const PAYMENT = {
  web: "Tarjeta bancaria (campervlc.com) · Bank card",
  yescapa: "A través de Yescapa · Via Yescapa",
};
const SOURCE = { web: "campervlc.com", yescapa: "Yescapa" };

/** Break `text` into lines of at most `n` characters (word boundaries). */
function lines(text, n) {
  const out = [];
  let cur = "";
  for (const w of String(text || "").split(/\s+/).filter(Boolean)) {
    if (cur && (cur + " " + w).length > n) {
      out.push(cur);
      cur = w;
    } else cur = cur ? `${cur} ${w}` : w;
  }
  if (cur) out.push(cur);
  return out;
}

/** Damage of a report in words, one line per mark (numbers as on the drawing). */
function damageRows(acta, { checkinMarks = null } = {}) {
  const marks = acta?.marks || [];
  const rows = marks.map((m, i) => ({
    n: String(i + 1),
    type: DAMAGE_TYPES[m.type]?.es || m.type,
    text: m.note || "",
    old: checkinMarks ? checkinMarks.has(m.id) : false,
  }));
  return rows;
}

/**
 * Every piece of a v9 contract.
 * @param {object} o
 * @param {object} o.contract   contract record (number, bookingRef, source, dates, price, extras, email)
 * @param {object} o.data       the checked guest data
 * @param {number} o.at         signing time (ms)
 * @param {string} [o.city]     city of the pickup ("Valencia")
 * @param {string} [o.place]    pickup street ("Camí del Ribàs, 23")
 * @param {object} [o.checkin]  check-in report fields (annex I-A)
 * @param {object} [o.checkout] return report fields (annex I-B)
 * @param {string} [o.lessorName] who signs for the lessor
 * @param {string} [o.card]     "VISA •••• 4242 · Holder"
 * @param {boolean} [o.draft]   before signing: no contract number yet
 */
export function piecesV9(o) {
  const { contract, data = {}, at = Date.now(), city = "Valencia", place = "", checkin = null, checkout = null } = o;
  const L = layoutOf(contract);
  const vehicleId = vehicleIdOf(contract);
  const vehicle = getVehicle(vehicleId);
  const out = [];
  const text = (k, value, opts = {}) => {
    const s = L.slots[k];
    if (!s || value == null || String(value).trim() === "") return;
    out.push({ kind: "text", page: s.page, x: s.x0, x1: s.x1, top: s.top, bottom: s.bottom, text: String(value), ...opts });
  };
  const tick = (k) => {
    const b = L.boxes[k];
    if (b) out.push({ kind: "tick", page: b.page, cx: b.cx, cy: b.cy, text: "X" });
  };

  // Numbered at creation (2026-01 of 03.12.2026): final from the start, drafts included.
  // Older contracts got their number at signing, so their drafts show a placeholder.
  const seq = /^\d{4}-\d{2,}$/.test(String(contract.number || "")) && contract.numberDate;
  const number = seq
    ? `${contract.number} de ${contract.numberDate.split("-").reverse().join(".")}`
    : o.draft
      ? "(se asigna al firmar · assigned on signing)"
      : contract.number || contract.id;
  const date = dateOf(at);
  const v = blankValues(contract, data, { at, city, place });

  // Header
  text("hdNumber", number);
  text("hdPlace", [city, place].filter(Boolean).join(", "));
  text("hdDate", date);
  text("hdBooking", [contract.bookingRef, SOURCE[contract.source]].filter(Boolean).join(" · "));

  // Parties
  for (const k of ["fullName", "doc", "docDates", "licenseNumber", "licenseCountry", "licenseDates", "birth", "nationality", "address", "contact", "taxResidence",
    "extraDriverName", "extraDriverDoc", "extraDriverLicense", "extraDriverDates", "extraDriverAddress"]) {
    text(k, v[k]);
  }

  // Particular conditions
  tick(SOURCE[contract.source] ? `src_${contract.source}` : "src_other");
  text("bookingRef", contract.bookingRef);
  text("pickup", v.pickup);
  text("return", v.return);
  text("price", v.price);
  // The Knaus includes 200 km per night (its blank has no 100 km box).
  tick(`km_${kmPlanFromExtras(contract.extras, vehicleId)}`);
  text("kmTotal", v.kmTotal);
  const kmOut = Number.isInteger(checkin?.odometerKm) ? `${checkin.odometerKm.toLocaleString("es-ES")} km` : "";
  const kmIn = Number.isInteger(checkout?.odometerKm) ? `${checkout.odometerKm.toLocaleString("es-ES")} km` : "";
  if (kmOut || kmIn) text("odometer", `${kmOut || "-"} / ${kmIn || "-"}`);
  const fOut = Number.isInteger(checkin?.fuel) ? FUEL[checkin.fuel] : "";
  const fIn = Number.isInteger(checkout?.fuel) ? FUEL[checkout.fuel] : "";
  if (fOut || fIn) text("fuelLevels", `${fOut || "-"} / ${fIn || "-"}`);
  // Clause 7.1: unless agreed otherwise in writing, Spain only (7.2 lists the countries that need it).
  text("territory", o.territory || territoryText(data.countries));
  text("payment", PAYMENT[contract.source] || "");
  text("card", o.card || (contract.source === "yescapa" ? "Pago a través de Yescapa · Paid via Yescapa" : ""));
  if (checkin) {
    const rows = damageRows(checkin);
    const summary = rows.length
      ? rows.map((r) => `${r.n}. ${r.type}${r.text ? `: ${r.text}` : ""}`).join("; ") + (checkin.notes ? `; Interior / otros: ${checkin.notes}` : "")
      : checkin.notes
        ? `Interior / otros: ${checkin.notes}`
        : "Sin daños preexistentes (Anexo I-A) · No pre-existing damage (Annex I-A)";
    const ls = lines(summary, 118);
    text("damage1", ls[0]);
    text("damage2", ls.length > 2 ? `${ls[1]} …` : ls[1]);
  }

  // Camper-specific blanks (Knaus): plate and place of handover from shared/vehicles.js.
  // Not known yet: the line stays empty on the blank and is filled in by hand.
  text("vehPlate", vehicle?.plateDisplay);
  text("a1_plate", vehicle?.plateDisplay);
  text("a2_plate", vehicle?.plateDisplay);
  text("pickupPlace", vehicle?.pickupAddress);

  // Signatures page
  text("sigLessorName", o.lessorName || "");
  text("sigLesseeName", data.fullName);
  text("sigPlaceDate1", `${city}, ${date}`);
  text("sigLesseeDoc", `${DOC_LABEL[data.docType] || ""} ${data.docNumber || ""}`.trim());

  // Annexes
  const annex = (p, acta, kind) => {
    if (!acta) return;
    text(p + "number", number);
    text(p + "booking", contract.bookingRef || "");
    text(p + "when", wall(acta.datetime) || (kind === "checkin" ? `${dmy(contract.startDate)} ${contract.pickupTime || ""}` : ""));
    if (Number.isInteger(acta.odometerKm)) text(p + "km", `${acta.odometerKm.toLocaleString("es-ES")} km`);
    if (Number.isInteger(acta.fuel) && acta.fuel > 0) tick(p + "fuel" + acta.fuel);
    // The rows printed on the v9/v10 annex are the McLouis ones; another camper's
    // report ticks only the rows the blank has (tick() skips unknown boxes).
    for (const c of checklistFor(contract.vehicleId)) {
      const val = acta.checklist?.[c.key];
      if (val === true) tick(p + "y_" + c.key);
      else if (val === false) tick(p + "n_" + c.key);
    }
    // Damage: on the return report only the new marks are listed (the old ones stay grey on the drawing).
    const oldIds = kind === "checkout" && checkin ? new Set((checkin.marks || []).map((m) => m.id)) : null;
    const rows = damageRows(acta, { checkinMarks: oldIds }).filter((r) => !r.old);
    if (acta.notes) rows.push({ n: "-", type: "Interior / otros", text: acta.notes });
    if (!rows.length) {
      text(p + "dn1", "-");
      text(p + "dd1", kind === "checkout" ? "Sin daños nuevos · No new damage" : "Sin daños preexistentes · No pre-existing damage");
    }
    rows.slice(0, 3).forEach((r, i) => {
      text(p + "dn" + (i + 1), r.n);
      text(p + "dt" + (i + 1), r.type);
      text(p + "dd" + (i + 1), i === 2 && rows.length > 3 ? `${r.text} … (+${rows.length - 3}, ver hoja de datos · see data sheet)` : r.text);
    });
    const marks = acta.marks || [];
    const d = L.areas[p + "drawing"];
    if (d) {
      marks.forEach((m, i) => {
        out.push({
          kind: "mark",
          page: d.page,
          cx: d.x0 + m.x * (d.x1 - d.x0),
          cy: d.top + m.y * (d.bottom - d.top),
          text: String(i + 1),
          type: m.type,
          symbol: DAMAGE_TYPES[m.type]?.symbol === "●" ? "" : DAMAGE_TYPES[m.type]?.symbol || "",
          old: !!(oldIds && oldIds.has(m.id)),
        });
      });
    }
    const photos = (acta.photos || []).length > 0;
    tick(p + (photos ? "photos_y" : "photos_n"));
    if (acta.petsOnBoard === true) tick(p + "pets_y");
    else if (acta.petsOnBoard === false) tick(p + "pets_n");
    if (kind === "checkout") {
      if (acta.guestPresent === true) tick(p + "present_y");
      else if (acta.guestPresent === false) tick(p + "present_n");
      const charges = String(acta.chargesText || "")
        .split(/[;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      let total = 0;
      let allPriced = charges.length > 0;
      charges.slice(0, 3).forEach((c, i) => {
        const m = /(\d+(?:[.,]\d{1,2})?)\s*€/.exec(c);
        const amount = m ? Number(m[1].replace(",", ".")) : null;
        if (amount == null) allPriced = false;
        else total += amount;
        text(p + "ac" + (i + 1), m ? c.replace(m[0], "").replace(/[:\s-]+$/, "").trim() : c);
        if (amount != null) text(p + "aa" + (i + 1), `${amount.toFixed(2).replace(".", ",")} €`);
      });
      if (charges.length > 3) allPriced = false;
      if (charges.length === 0) text(p + "ac1", "Ninguno · None");
      if (allPriced) text(p + "atotal", `${total.toFixed(2).replace(".", ",")} €`);
    }
    text(p + "lessorName", acta.staffName || o.lessorName || "");
    text(p + "lesseeName", acta.guestName || data.fullName || "");
  };
  annex("a1_", checkin, "checkin");
  annex("a2_", checkout, "checkout");

  // Signed contract: a cell of the contract pages left empty is crossed out corner
  // to corner, so nothing can be added after signing (owner, 2026-12-04). The annexes
  // are filled at pickup and return, so they are left alone.
  if (!o.draft) {
    const annexPages = new Set(Object.values(L.annexPages || {}));
    const filled = new Set(out.filter((x) => x.kind === "text").map((x) => `${x.page}:${x.top}:${x.x}`));
    const cells = new Map();
    for (const [key, s] of Object.entries(L.slots)) {
      // The camper's own lines (place of handover) are left to fill in by hand while unknown.
      if (!s.cell || annexPages.has(s.page) || KEEP_OPEN.has(key)) continue;
      const id = `${s.page}:${s.cell.join(",")}`;
      const has = filled.has(`${s.page}:${s.top}:${s.x0}`);
      const c = cells.get(id) || { page: s.page, cell: s.cell, has: false };
      c.has = c.has || has;
      cells.set(id, c);
    }
    for (const c of cells.values()) {
      if (!c.has) out.push({ kind: "strike", page: c.page, x0: c.cell[0], top: c.cell[1], x1: c.cell[2], bottom: c.cell[3] });
    }
  }
  return out;
}

/** Slots never crossed out when empty. */
const KEEP_OPEN = new Set(["vehPlate", "pickupPlace", "a1_plate", "a2_plate"]);

/** "VISA **** 4242 · Juan Perez" from the Stripe card of the booking (shared with the rental register). */
export function cardText(card) {
  if (!card?.last4) return "";
  const brand = String(card.brand || "tarjeta").toUpperCase();
  return [`${brand} **** ${card.last4}`, card.holder].filter(Boolean).join(" · ");
}

/** Where the signatures go: { key: area } for the PDF code. */
const signatureAreas = (l) => ({
  contract: { lessor: l.areas.sigLessor, lessee: l.areas.sigLessee },
  checkin: { lessor: l.areas.a1_sigLessor, lessee: l.areas.a1_sigLessee },
  checkout: { lessor: l.areas.a2_sigLessor, lessee: l.areas.a2_sigLessee },
});
export const SIGNATURE_AREAS_V9 = signatureAreas(layout);
/** Signature boxes of the contract's own blank (McLouis v9/v10 or Knaus). */
export const signatureAreasOf = (contract) => signatureAreas(layoutOf(contract));

/**
 * The same pieces for the page images of the signing page (ContractPreview):
 * text and ticks as positioned text, damage marks as `mark` pieces.
 */
export function previewPiecesV9(o) {
  return piecesV9(o).filter((p) => p.kind !== "strike").map((p) => {
    if (p.kind === "text") return { page: p.page, x: p.x, top: p.top, bottom: p.bottom - 2.6, maxX: p.x1, cover: null, text: p.text };
    if (p.kind === "tick") return { page: p.page, x: p.cx - 4.25, top: p.cy - 4.5, bottom: p.cy + 3.6, maxX: p.cx + 4.25, cover: null, text: "X", center: true };
    return { page: p.page, x: p.cx, top: p.cy, bottom: p.cy, maxX: p.cx, cover: null, text: p.text, mark: true, old: p.old, symbol: p.symbol, color: DAMAGE_TYPES[p.type]?.color };
  });
}
