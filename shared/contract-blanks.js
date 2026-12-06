// The blanks of the particular conditions of contrato-v8.pdf (pages 1-2): where each
// value goes and what it says. Shared by the signed PDF (api/_lib/contract-pdf.js)
// and the preview on the signing page, so the guest sees the contract filled in
// exactly as it will be signed. Boxes: top-left origin, points (pdftotext -bbox).
import { kmPlanFromExtras, rentalNights } from "./acta.js";

export const DOC_LABEL = {
  dni: "DNI",
  nie: "NIE",
  passport: "Pasaporte",
  id_card: "Documento de identidad",
};

export const BLANKS_V8 = {
  hide: [],
  fields: [
    {
      page: 0,
      key: "placeDate",
      boxes: [
        [92.4, 189.7, 100.9, 110.6],
        [364.0, 461.3, 100.9, 110.6],
      ],
      maxX: [291, 558],
    },
    { page: 0, key: "fullName", line: 304.9 },
    { page: 0, key: "doc", line: 317.6 },
    { page: 0, key: "docDates", line: 329.6 },
    { page: 0, key: "licenseNumber", line: 342.4 },
    { page: 0, key: "licenseCountry", line: 365.6 },
    { page: 0, key: "licenseDates", line: 377.6 },
    { page: 0, key: "birth", line: 390.4 },
    { page: 0, key: "nationality", line: 402.4 },
    { page: 0, key: "address", line: 415.1 },
    { page: 0, key: "contact", line: 438.4 },
    { page: 0, key: "taxResidence", line: 451.1 },
    { page: 0, key: "extraDriverName", line: 481.9 },
    { page: 0, key: "extraDriverDoc", line: 493.9 },
    { page: 0, key: "extraDriverLicense", line: 506.6 },
    { page: 0, key: "extraDriverDates", line: 518.6 },
    { page: 0, key: "extraDriverAddress", line: 531.4 },
    {
      page: 0,
      key: "bookingRef",
      boxes: [
        [126.4, 161.2, 760.9, 770.6],
        [395.5, 430.3, 760.9, 770.6],
      ],
      maxX: [291, 558],
    },
    {
      page: 0,
      key: "pickup",
      boxes: [
        [126.1, 223.4, 773.6, 783.4],
        [407.5, 504.8, 773.6, 783.4],
      ],
      maxX: [291, 558],
    },
    {
      page: 1,
      key: "return",
      boxes: [
        [163.4, 260.7, 37.1, 46.9],
        [419.0, 516.3, 37.1, 46.9],
      ],
      maxX: [291, 558],
    },
    {
      page: 1,
      key: "price",
      boxes: [
        [186.2, 283.5, 73.9, 83.6],
        [434.7, 532.0, 73.9, 83.6],
      ],
      maxX: [291, 558],
    },
    {
      page: 1,
      key: "kmTotal",
      boxes: [
        [201.6, 245.6, 180.4, 190.1],
        [449.8, 493.9, 180.4, 190.1],
      ],
      maxX: [291, 558],
    },
  ],
  // A thin rule under each filled row of the parties (label on the left, value on the
  // right), so the eye follows the row. Bottom of the row's last label line (points).
  rules: {
    main: [314.6, 327.4, 339.4, 362.6, 375.4, 387.4, 400.1, 412.1, 436.1, 448.1, 460.9],
    extra: [491.6, 503.6, 516.4, 528.4, 541.1],
    x0: 36.75,
    x1: 558,
  },
  // ☐ 100 km/night / 200 km/night / unlimited (page 2), Spanish and English column
  kmBoxes: {
    100: [
      [119.4, 171.3, 126.5, 179.1],
      [374.0, 171.3, 381.1, 179.1],
    ],
    200: [
      [185.9, 171.3, 193.1, 179.1],
      [437.7, 171.3, 444.8, 179.1],
    ],
    unlimited: [
      [36.7, 182.5, 43.9, 190.4],
      [535.8, 171.3, 542.9, 179.1],
    ],
  },
  // ☐ campervlc.com / Yescapa / other (page 1), Spanish and English column
  sourceBoxes: {
    web: [
      [150.7, 751.8, 157.9, 759.6],
      [396.0, 751.8, 403.2, 759.6],
    ],
    yescapa: [
      [219.5, 751.8, 226.6, 759.6],
      [464.8, 751.8, 471.9, 759.6],
    ],
    other: [
      [261.4, 751.8, 268.5, 759.6],
      [506.7, 751.8, 513.8, 759.6],
    ],
  },
};

const dmy = (iso) =>
  /^\d{4}-\d{2}-\d{2}$/.test(iso || "") ? iso.split("-").reverse().join("/") : iso || "";

/** "300 km" (100 or 200 per night; the Knaus includes 200) or "ilimitado / unlimited". */
export function kmTotalText(contract) {
  const plan = kmPlanFromExtras(contract.extras, contract.vehicleId);
  if (plan === "unlimited") return "ilimitado / unlimited";
  return `${Number(plan) * rentalNights(contract.startDate, contract.endDate)} km`;
}

/** What each blank says. `city`: where the camper is handed over; `at`: signing time (ms). */
export function blankValues(contract, data, { at, city, place = "" }) {
  const docLabel = DOC_LABEL[data.docType] || "";
  const address = [data.street, data.postalCode, data.city, data.country]
    .filter(Boolean)
    .join(", ");
  return {
    placeDate: `${[city || "Valencia", place].filter(Boolean).join(", ")} - ${dmy(new Date(at).toISOString().slice(0, 10))}`,
    fullName: data.fullName,
    doc: `${docLabel} ${data.docNumber || ""}`.trim(),
    docDates: data.docExpiry ? `- / ${dmy(data.docExpiry)}` : "",
    licenseNumber: data.licenseNumber,
    licenseCountry: data.licenseCountry,
    licenseDates: `${data.licenseIssued ? dmy(data.licenseIssued) : "-"} / ${dmy(data.licenseExpiry)}`,
    birth: [dmy(data.birthDate), data.birthCountry].filter(Boolean).join(", "),
    nationality: data.nationality,
    address,
    contact: [data.phone, contract.email].filter(Boolean).join(" / "),
    taxResidence: data.taxResidence || data.country,
    extraDriverName: data.extraDriverName,
    extraDriverDoc: data.extraDriverDoc
      ? `${DOC_LABEL[data.extraDriverDocType] || ""} ${data.extraDriverDoc}`.trim()
      : "",
    extraDriverLicense: data.extraDriverName
      ? [data.extraDriverLicense, data.extraDriverLicCountry && `(${data.extraDriverLicCountry})`]
          .filter(Boolean)
          .join(" ")
      : "",
    extraDriverDates: data.extraDriverName
      ? `${data.extraDriverBSince ? dmy(data.extraDriverBSince) : "-"} / ${dmy(data.extraDriverLicExpiry)}`
      : "",
    extraDriverAddress: [
      data.extraDriverStreet,
      data.extraDriverPostalCode,
      data.extraDriverCity,
      data.extraDriverCountry,
    ]
      .filter(Boolean)
      .join(", "),
    bookingRef: contract.bookingRef || "",
    pickup: `${dmy(contract.startDate)} ${contract.pickupTime || ""}`.trim(),
    return: `${dmy(contract.endDate)} ${contract.returnTime || ""}`.trim(),
    price: contract.priceTotal != null ? `${contract.priceTotal} EUR` : "",
    kmTotal: kmTotalText(contract),
  };
}

/** Y (top-left points) of the row rules: the main driver always, the extra driver when there is one. */
export function rowRules(data) {
  const r = BLANKS_V8.rules;
  return [...r.main, ...(String(data?.extraDriverName || "").trim() ? r.extra : [])].map(
    (b) => b + 1.3,
  );
}

/**
 * The same blanks as positioned pieces of text for the page images of the preview:
 * { page, x, top, bottom, maxX, cover: [x0, x1] | null, text }. Ticks have cover null.
 */
export function blankPieces(contract, data, { at, city, place = "" }) {
  const v = blankValues(contract, data, { at, city, place });
  const out = [];
  for (const f of BLANKS_V8.fields) {
    const text = v[f.key];
    if (!text) continue;
    if (f.line != null)
      out.push({
        page: f.page,
        x: 304.2,
        top: f.line,
        bottom: f.line + 9.8,
        maxX: 558,
        cover: [304.2, 498.8],
        text,
      });
    else
      f.boxes.forEach(([x0, x1, top, bottom], i) =>
        out.push({ page: f.page, x: x0, top, bottom, maxX: f.maxX[i], cover: [x0, x1], text }),
      );
  }
  for (const y of rowRules(data))
    out.push({
      page: 0,
      x: BLANKS_V8.rules.x0,
      top: y,
      bottom: y,
      maxX: BLANKS_V8.rules.x1,
      cover: null,
      text: "",
      rule: true,
    });
  const tick = (page, [x0, top, x1, bottom]) =>
    out.push({ page, x: x0, top, bottom, maxX: x1, cover: null, text: "X", center: true });
  for (const b of BLANKS_V8.sourceBoxes[contract.source] || BLANKS_V8.sourceBoxes.other) tick(0, b);
  for (const b of BLANKS_V8.kmBoxes[kmPlanFromExtras(contract.extras)] || []) tick(1, b);
  return out;
}
