// Builds the signed contract: the blank contract PDF (CONTRACT_PDF_PATH) plus one extra page
// with the signer's data, the consents, the drawn signature and the audit
// facts (time, IP, hashes). pdf-lib's built-in fonts only cover WinAnsi, so
// text is transliterated for the PDF; the original Unicode data stays in the
// JSON record.
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
const hexRgb = (h) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
import { contractPdfPathOf, numberWithDate, vehicleView } from "./contracts.js";
import { V9_LAYOUT_PDF_PATHS, layoutOf, piecesV9, signatureAreasOf } from "../../shared/contract-fill-v9.js";
import { BLANKS_V8, DOC_LABEL, blankValues as sharedBlankValues, kmTotalText, rowRules } from "../../shared/contract-blanks.js";
import { CHECKLIST_PRINTED, DAMAGE_TYPES, damageColor, EXTRA_LABELS, kmPlanFromExtras, newDamageMarks, rentalNights } from "../../shared/acta.js";

const CYR = {
  а: "a", б: "b", в: "v", г: "g", ґ: "g", д: "d", е: "e", є: "ye", ё: "e", ж: "zh", з: "z", и: "i", і: "i", ї: "yi",
  й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "kh", ц: "ts",
  ч: "ch", ш: "sh", щ: "shch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
};

/** Text the standard fonts can draw: Latin-1 + euro, Cyrillic transliterated, the rest "?". */
export function pdfText(value) {
  let out = "";
  for (const ch of String(value ?? "").normalize("NFC")) {
    const lower = ch.toLowerCase();
    if (CYR[lower] !== undefined) {
      const t = CYR[lower];
      out += ch === lower ? t : t.charAt(0).toUpperCase() + t.slice(1);
    } else if (ch === "€" || (ch >= " " && ch <= "~") || (ch >= "¡" && ch <= "ÿ")) {
      out += ch;
    } else if (/\s/.test(ch)) {
      out += " ";
    } else {
      out += "?";
    }
  }
  return out;
}


function wrap(font, text, size, maxWidth) {
  const words = pdfText(text).split(" ");
  const lines = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(next, size) <= maxWidth) {
      line = next;
    } else {
      if (line) lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines;
}


// Where the blank contract has its own signature block ("FIRMAS"): the
// signatures and names are also stamped there, over the "Fdo. ____" lines.
// Coordinates in PDF points from the bottom-left, measured with pdftotext -bbox.
const SIGNATURE_BLOCKS = {
  "/contracts/contrato-v7.pdf": {
    page: 12,
    lessor: { x: 95, line: 841.92 - 211, width: 160 },
    lessee: { x: 371, line: 841.92 - 211, width: 160 },
    lessorName: { x: 37, y: 841.92 - 234 },
    lesseeDoc: { x: 432, y: 841.92 - 221.5 },
  },
  "/contracts/contrato-v8.pdf": {
    page: 12,
    lessor: { x: 95, line: 841.92 - 567.2, width: 160 },
    lessee: { x: 371, line: 841.92 - 567.2, width: 160 },
    lessorName: { x: 37, y: 841.92 - 590.3 },
    lesseeDoc: { x: 432, y: 841.92 - 577.7 },
  },
};

async function stampSignatureBlock(pdf, font, contract, data, signaturePng, owner) {
  const block = SIGNATURE_BLOCKS[contractPdfPathOf(contract)];
  if (!block) return;
  const page = pdf.getPages()[block.page];
  if (!page) return;
  const ink = rgb(0, 0, 0);
  const put = async (png, spot) => {
    if (!png) return;
    const img = await pdf.embedPng(png);
    const scale = Math.min(spot.width / img.width, 34 / img.height);
    page.drawImage(img, { x: spot.x, y: spot.line - 2, width: img.width * scale, height: img.height * scale });
  };
  await put(signaturePng, block.lessee);
  if (owner) {
    await put(owner.signaturePng, block.lessor);
    page.drawText(pdfText(owner.name), { x: block.lessorName.x, y: block.lessorName.y, size: 8.5, font, color: ink });
  }
  const docText = `${DOC_LABEL[data.docType] || ""} ${data.docNumber}`.trim();
  page.drawText(pdfText(docText), { x: block.lesseeDoc.x, y: block.lesseeDoc.y, size: 8, font, color: ink });
}

// The blanks of the particular conditions (pages 1-2) are filled in like a
// paper contract: the dotted line is covered with white and the value written
// over it. Boxes from pdftotext -bbox of contrato-v7.pdf (top-left origin,
// points); toPdf() flips them. The version line under the title is hidden.
const H = 841.92;
const FILL_BLANKS = {
  "/contracts/contrato-v7.pdf": {
    hide: [{ page: 0, x0: 140, x1: 456, top: 73.5, bottom: 84 }],
    fields: [
      // page 1: place and date, lessee, additional driver, booking
      { page: 0, key: "placeDate", boxes: [[92.4, 189.7, 117.4, 127.1], [364.0, 461.3, 117.4, 127.1]], maxX: [291, 558] },
      { page: 0, key: "fullName", line: 320.6 },
      { page: 0, key: "doc", line: 333.4 },
      { page: 0, key: "docDates", line: 345.4 },
      { page: 0, key: "licenseNumber", line: 358.1 },
      { page: 0, key: "licenseCountry", line: 381.4 },
      { page: 0, key: "licenseDates", line: 394.1 },
      { page: 0, key: "birth", line: 406.1 },
      { page: 0, key: "nationality", line: 418.9 },
      { page: 0, key: "address", line: 430.9 },
      { page: 0, key: "contact", line: 454.9 },
      { page: 0, key: "taxResidence", line: 466.9 },
      { page: 0, key: "extraDriverName", line: 497.6 },
      { page: 0, key: "extraDriverDoc", line: 509.6 },
      { page: 0, key: "extraDriverLicense", line: 522.4 },
      { page: 0, key: "bookingRef", boxes: [[126.4, 161.2, 776.6, 786.4], [395.5, 430.3, 776.6, 786.4]], maxX: [291, 558] },
      // page 2: dates and price
      { page: 1, key: "pickup", boxes: [[126.1, 223.4, 37.1, 46.9], [407.5, 504.8, 37.1, 46.9]], maxX: [291, 558] },
      { page: 1, key: "return", boxes: [[163.4, 260.7, 62.6, 72.4], [419.0, 516.3, 62.6, 72.4]], maxX: [291, 558] },
      { page: 1, key: "price", boxes: [[186.2, 283.5, 99.4, 109.1], [434.7, 532.0, 99.4, 109.1]], maxX: [291, 558] },
    ],
    // ☐ campervlc.com / Yescapa / other, Spanish and English column
    sourceBoxes: {
      web: [[150.7, 767.5, 157.9, 775.4], [396.0, 767.5, 403.2, 775.4]],
      yescapa: [[219.5, 767.5, 226.6, 775.4], [464.8, 767.5, 471.9, 775.4]],
      other: [[261.4, 767.5, 268.5, 775.4], [506.7, 767.5, 513.8, 775.4]],
    },
  },
  "/contracts/contrato-v8.pdf": BLANKS_V8,
};

const dmy = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso || "") ? iso.split("-").reverse().join("/") : iso || "");

/** "Camí del Ribàs, 23" out of "Camí del Ribàs, 23, 46026 València": where the contract is signed. */
function placeOf(v) {
  return String(v.pickupAddress || "").split(/,\s*\d{5}/)[0].trim();
}

/** Every page: contract number, place and date, page x of n (like a notarial copy). */
function stampHeader(pdf, font, contract, signedAt) {
  const v = vehicleView(contract);
  const date = new Date(signedAt).toLocaleDateString("es-ES", { timeZone: "Europe/Madrid", day: "2-digit", month: "2-digit", year: "numeric" });
  const pages = pdf.getPages();
  pages.forEach((page, i) => {
    // v9: page 1 has the number in its header table.
    if (isV9(contract) && i === 0) return;
    const t = pdfText(
      isV9(contract)
        ? `Contrato n.º ${numberWithDate(contract)}`
        : `Contrato n.º ${numberWithDate(contract)}  ·  ${v.city || "Valencia"}, ${date}  ·  Página ${i + 1} de ${pages.length}`,
    );
    // Page 1 carries it larger: number, place and date must be seen at a glance.
    const size = i === 0 ? 9.5 : 7.5;
    const w = font.widthOfTextAtSize(t, size);
    page.drawText(t, { x: page.getWidth() - 36.75 - w, y: page.getHeight() - 22, size, font, color: rgb(0.15, 0.15, 0.15) });
  });
}

function blankValues(contract, data, signedAt) {
  const v = vehicleView(contract);
  return sharedBlankValues(contract, data, { at: signedAt, city: v.city, place: placeOf(v) });
}

/** Options booked, in Spanish, without the mileage plan. */
function extrasText(contract) {
  return (contract.extras || [])
    .filter((x) => !x.startsWith("km_"))
    .map((x) => EXTRA_LABELS[x]?.es || x)
    .join(", ");
}

function fillBlanks(pdf, font, contract, data, signedAt) {
  const spec = FILL_BLANKS[contractPdfPathOf(contract)];
  if (!spec) return;
  const pages = pdf.getPages();
  if (pages.length < 2) return; // not the real contract (tests use a stub)
  const white = rgb(1, 1, 1);
  const ink = rgb(0, 0, 0);
  const cover = (page, x0, x1, top, bottom) =>
    page.drawRectangle({ x: x0 - 0.5, y: H - bottom, width: x1 - x0 + 1, height: bottom - top, color: white });
  // Write `text` from x0 on the line whose box is top..bottom; shrink to fit before maxX.
  const write = (page, text, x0, maxX, bottom) => {
    let size = 8.8;
    const t = pdfText(text);
    while (size > 5.5 && font.widthOfTextAtSize(t, size) > maxX - x0) size -= 0.3;
    page.drawText(t, { x: x0, y: H - bottom + 2.2, size, font, color: ink });
  };
  for (const h of spec.hide) cover(pages[h.page], h.x0, h.x1, h.top, h.bottom);
  // Thin rule under each row of the parties: label on the left, value on the right.
  if (spec.rules) {
    for (const y of rowRules(data)) {
      pages[0].drawLine({ start: { x: spec.rules.x0, y: H - y }, end: { x: spec.rules.x1, y: H - y }, thickness: 0.4, color: rgb(0.72, 0.72, 0.72) });
    }
  }
  const values = blankValues(contract, data, signedAt);
  for (const f of spec.fields) {
    const value = values[f.key];
    if (!value) continue;
    const page = pages[f.page];
    if (f.line != null) {
      // Full-width dotted line of the English column.
      cover(page, 304.2, 498.8, f.line, f.line + 9.8);
      write(page, value, 304.2, 558, f.line + 9.8);
    } else {
      f.boxes.forEach(([x0, x1, top, bottom], i) => {
        cover(page, x0, x1, top, bottom);
        write(page, value, x0, f.maxX[i], bottom);
      });
    }
  }
  const tick = (page, [x0, top, x1, bottom]) => {
    const size = 8;
    page.drawText("X", { x: x0 + (x1 - x0 - font.widthOfTextAtSize("X", size)) / 2, y: H - bottom + 1.6, size, font, color: ink });
  };
  for (const box of spec.sourceBoxes[contract.source] || spec.sourceBoxes.other) tick(pages[0], box);
  if (spec.kmBoxes) for (const box of spec.kmBoxes[kmPlanFromExtras(contract.extras)]) tick(pages[1], box);
}

// Annex I-A (handover report) of the blank, filled with the check-in report
// typed in the admin before the signatures: mileage, fuel, checklist, damage
// marks on the drawing (same picture as /images/acta/vlc-yearling.png),
// pre-existing damage in words and both signatures. Boxes from pdftotext -bbox
// / PyMuPDF of contrato-v8.pdf, top-left origin in points.
const CHECKIN_V8 = {
    page: 13,
    booking: [357.8, 403.7, 76.6, 85.8],
    datetime: [421.5, 471.3, 100.3, 109.8],
    km: [392.2, 446.6, 113.0, 122.6],
    fuel: { 1: 384.05, 2: 403.89, 3: 423.74, 4: 443.58, top: 127.9, bottom: 135.6, w: 6.97 },
    checklistX: 309.74,
    checklistTops: [152.65, 165.4, 177.4, 190.15, 202.9, 215.65, 227.65, 240.4, 265.15, 277.9, 290.65, 302.65, 315.39, 328.14],
    drawing: { x0: 36.75, x1: 297.74, top: 99.75, bottom: 425.24 },
    lines: [467.6, 480.36, 493.11],
    linesX: [36.75, 384.23],
    photosYes: [259.23, 266.36, 508.0, 515.9],
    photosNo: [330.52, 349.05, 505.86, 515.62],
    petsYes: [488.26, 495.4, 508.0, 515.9],
    petsNo: [524.9, 532.04, 508.0, 515.9],
    lessorSig: { x: 118, bottom: 611.5, width: 105 },
    lesseeSig: { x: 394, bottom: 611.5, width: 105 },
};
// Annex I-B (return): same layout, the damage lines list only NEW damage, plus
// the amounts to withhold, "inspection in the presence of the Lessee".
const CHECKOUT_V8 = {
  ...CHECKIN_V8,
  page: 14,
  amounts: [218.96, 297.73, 517.1, 526.9],
  amountsLine: [36.75, 540, 531.36, 541.12],
  photosYes: [262.13, 269.26, 545.5, 553.4],
  photosNo: [336.3, 354.83, 543.36, 553.12],
  petsYes: [496.11, 503.24, 545.5, 553.4],
  petsNo: [534.4, 541.54, 545.5, 553.4],
  presentYes: [427.14, 434.28, 556.76, 564.64],
  presentNo: [463.78, 470.92, 556.76, 564.64],
  lessorSig: { x: 118, bottom: 613, width: 105 },
  lesseeSig: { x: 394, bottom: 613, width: 105 },
};
const ACTA_PAGES = {
  "/contracts/contrato-v8.pdf": { checkin: CHECKIN_V8, checkout: CHECKOUT_V8 },
};


/** "2026-11-27T14:05" -> "27/11/2026 14:05". */
const wallText = (v) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})$/.exec(String(v || ""));
  return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}` : "";
};

/** The damage in words: numbered marks first, then what staff wrote (interior). */
export function actaDamageText(acta, { checkin = null } = {}) {
  const marks = acta?.marks || [];
  // Return: only the damage that was not on the check-in report (same numbers as the drawing).
  const fresh = checkin ? new Set(newDamageMarks(checkin.marks || [], marks).map((m) => m.id)) : null;
  const items = marks
    .map((m, i) => ({ m, n: i + 1 }))
    .filter(({ m }) => !fresh || fresh.has(m.id))
    .map(({ m, n }) => `${n}. ${DAMAGE_TYPES[m.type]?.es || m.type}${m.note ? `: ${m.note}` : ""}`);
  const notes = String(acta?.notes || "").trim();
  if (notes) items.push(`${checkin ? "Otros" : "Interior / otros"}: ${notes}`);
  return items.length ? items.join("; ") : checkin ? "Sin daños nuevos." : "Sin daños preexistentes.";
}

/** @returns {string[]} the lines that did not fit on the annex (for the data sheet) */
export async function fillActaPage(pdf, font, contract, acta, { lesseePng, lessorPng, kind = "checkin", checkin = null }) {
  const spec = ACTA_PAGES[contractPdfPathOf(contract)]?.[kind];
  const page = spec && pdf.getPages()[spec.page];
  if (!page || !acta) return [];
  const white = rgb(1, 1, 1);
  const ink = rgb(0, 0, 0);
  const cover = ([x0, x1, top, bottom]) =>
    page.drawRectangle({ x: x0 - 0.5, y: H - bottom, width: x1 - x0 + 1, height: bottom - top, color: white });
  const write = (box, text, maxX = box[1] + 60) => {
    const t = pdfText(text);
    if (!t) return;
    cover(box);
    let size = 8.8;
    while (size > 5.5 && font.widthOfTextAtSize(t, size) > maxX - box[0]) size -= 0.3;
    page.drawText(t, { x: box[0], y: H - box[3] + 2.2, size, font, color: ink });
  };
  const tickAt = (x0, w, top, bottom) => {
    const size = 8;
    page.drawText("X", { x: x0 + (w - font.widthOfTextAtSize("X", size)) / 2, y: H - bottom + 1.2, size, font, color: ink });
  };
  write(spec.booking, contract.bookingRef || contract.number || "", 405);
  write(spec.datetime, wallText(acta.datetime), 560);
  if (Number.isInteger(acta.odometerKm)) write(spec.km, `${acta.odometerKm.toLocaleString("es-ES")} km`, 520);
  const fx = spec.fuel[acta.fuel];
  if (fx) tickAt(fx, spec.fuel.w, spec.fuel.top, spec.fuel.bottom);
  CHECKLIST_PRINTED.forEach((c, i) => {
    const top = spec.checklistTops[i];
    if (top == null) return;
    // A retired row (vehicle papers) is blanked out on the annex.
    if (c.retired) cover([spec.checklistX - 0.5, 502, top - 2.4, top + 8.6]);
    else if (acta.checklist?.[c.key] === true) tickAt(spec.checklistX, 6.97, top, top + 7.7);
  });
  // Marks on the drawing, numbered like the list below and the admin editor.
  const d = spec.drawing;
  const GREY = rgb(0.55, 0.55, 0.55);
  const fresh = kind === "checkout" && checkin ? new Set(newDamageMarks(checkin.marks || [], acta.marks || []).map((m) => m.id)) : null;
  (acta.marks || []).forEach((m, i) => {
    // On the return, damage already on the check-in report is grey.
    const MARK = fresh && !fresh.has(m.id) ? GREY : hexRgb(damageColor(m.type));
    const cx = d.x0 + m.x * (d.x1 - d.x0);
    const cy = H - (d.top + m.y * (d.bottom - d.top));
    const label = String(i + 1);
    page.drawCircle({ x: cx, y: cy, size: 6, color: white, borderColor: MARK, borderWidth: 1.2 });
    const sym = DAMAGE_TYPES[m.type]?.symbol === "●" ? "" : DAMAGE_TYPES[m.type]?.symbol || "";
    const tw = font.widthOfTextAtSize(label, 6.5);
    page.drawText(label, { x: cx - tw / 2, y: cy - 2.3, size: 6.5, font, color: MARK });
    if (sym) page.drawText(sym, { x: cx + 7, y: cy + 2, size: 7, font, color: MARK });
  });
  // Damage in words on the three dotted lines; what does not fit goes to the data sheet.
  const [lx0, lx1] = spec.linesX;
  const lines = wrap(font, actaDamageText(acta, { checkin: kind === "checkout" ? checkin : null }), 8.3, 540 - lx0);
  const fits = lines.length <= spec.lines.length ? lines : [...lines.slice(0, spec.lines.length - 1), "(continúa en la hoja de datos / continued on the data sheet)"];
  spec.lines.forEach((top, i) => {
    cover([lx0, Math.max(lx1, 540), top, top + 9.8]);
    if (fits[i]) page.drawText(fits[i], { x: lx0, y: H - top - 9.8 + 2.2, size: 8.3, font, color: ink });
  });
  const photos = (acta.photos || []).length;
  if (photos) {
    tickAt(spec.photosYes[0], spec.photosYes[1] - spec.photosYes[0], spec.photosYes[2], spec.photosYes[3]);
    write(spec.photosNo, String(photos), 356);
  }
  if (acta.petsOnBoard === true) tickAt(spec.petsYes[0], spec.petsYes[1] - spec.petsYes[0], spec.petsYes[2], spec.petsYes[3]);
  if (acta.petsOnBoard === false) tickAt(spec.petsNo[0], spec.petsNo[1] - spec.petsNo[0], spec.petsNo[2], spec.petsNo[3]);
  if (spec.amounts) {
    // Only what staff wrote as agreed amounts (the tariff hints are never printed by themselves).
    const amounts = String(acta.chargesText || "").trim() || "0 €";
    const [first, ...rest] = wrap(font, amounts, 8.3, 300);
    cover([spec.amounts[0], 300, spec.amounts[2], spec.amounts[3]]);
    page.drawText(first, { x: spec.amounts[0] + 1, y: H - spec.amounts[3] + 2.2, size: 8.3, font, color: ink });
    cover(spec.amountsLine);
    if (rest.length) page.drawText(wrap(font, rest.join(" "), 8.3, 500)[0], { x: spec.amountsLine[0], y: H - spec.amountsLine[3] + 2.2, size: 8.3, font, color: ink });
  }
  if (spec.presentYes && acta.guestPresent === true) tickAt(spec.presentYes[0], 7.1, spec.presentYes[2], spec.presentYes[3]);
  if (spec.presentNo && acta.guestPresent === false) tickAt(spec.presentNo[0], 7.1, spec.presentNo[2], spec.presentNo[3]);
  const sig = async (png, spot) => {
    if (!png) return;
    const img = await pdf.embedPng(png);
    const scale = Math.min(spot.width / img.width, 26 / img.height);
    page.drawImage(img, { x: spot.x, y: H - spot.bottom, width: img.width * scale, height: img.height * scale });
  };
  await sig(lessorPng, spec.lessorSig);
  if (lesseePng || kind !== "checkout") await sig(lesseePng, spec.lesseeSig);
  else page.drawText(pdfText(NOT_SIGNED), { x: spec.lesseeSig.x, y: H - spec.lesseeSig.bottom + 6, size: 8, font, color: GREY });
  return lines.length > spec.lines.length ? lines : [];
}

const fmtTime = (ms) => new Date(ms).toISOString().replace("T", " ").replace(/\.\d+Z$/, " UTC");

/**
 * @param {object} args
 * @param {Uint8Array} args.basePdfBytes blank contract
 * @param {object} args.contract the record (before it is marked signed)
 * @param {object} args.data cleaned signer data
 * @param {Buffer} args.signaturePng drawn signature
 * @param {Record<string, Buffer>} [args.docs] JPEG photos of the ID and licence by slot
 * @param {{name: string, signaturePng: Buffer|null}} [args.owner] who signs for the company
 * @param {object} args.meta { signedAt, ip, userAgent, basePdfHash, signatureHash }
 * @returns {Promise<Uint8Array>}
 */
/**
 * The contract as it will be signed, before the signatures: blanks and annex I-A
 * filled in, marked as a draft. Shown to the guest on the staff device before signing.
 */
// ── blank v9 (scripts/contract-v9/build.py): cells, tick boxes, signature boxes ──

// v9 and v10 share the layout (v10 = v9 with the 60-minute grace in 3.4).
const isV9 = (contract) => V9_LAYOUT_PDF_PATHS.includes(contractPdfPathOf(contract));

/** Draw the pieces of shared/contract-fill-v9.js on the pages of the blank. */
function drawPiecesV9(pdf, font, regular, pieces) {
  const pages = pdf.getPages();
  const ink = rgb(0, 0, 0);
  const GREY = rgb(0.55, 0.55, 0.55);
  for (const p of pieces) {
    const page = pages[p.page];
    if (!page) continue;
    const H = page.getHeight();
    if (p.kind === "text") {
      const t = pdfText(p.text);
      let size = 8.6;
      const room = p.x1 - p.x - 1;
      while (size > 5 && font.widthOfTextAtSize(t, size) > room) size -= 0.2;
      const mid = (p.top + p.bottom) / 2;
      page.drawText(t, { x: p.x, y: H - mid - size * 0.33, size, font, color: ink });
    } else if (p.kind === "tick") {
      const size = 8.5;
      const w = font.widthOfTextAtSize("X", size);
      page.drawText("X", { x: p.cx - w / 2, y: H - p.cy - size * 0.36, size, font, color: ink });
    } else if (p.kind === "strike") {
      // Empty cell, crossed out from corner to corner.
      page.drawLine({ start: { x: p.x0 + 1.5, y: H - p.bottom + 1.5 }, end: { x: p.x1 - 1.5, y: H - p.top - 1.5 }, thickness: 0.6, color: ink });
    } else if (p.kind === "mark") {
      const MARK = p.old ? GREY : hexRgb(damageColor(p.type));
      const cy = H - p.cy;
      page.drawCircle({ x: p.cx, y: cy, size: 5.5, color: rgb(1, 1, 1), borderColor: MARK, borderWidth: 1.1 });
      const tw = font.widthOfTextAtSize(p.text, 6.3);
      page.drawText(p.text, { x: p.cx - tw / 2, y: cy - 2.2, size: 6.3, font, color: MARK });
      if (p.symbol) page.drawText(p.symbol, { x: p.cx + 6.5, y: cy + 2, size: 7, font: regular, color: MARK });
    }
  }
}

/** A signature fitted into its box (top-left points), centred, with a little air. */
/** In place of the guest's signature on a return closed without it. */
const NOT_SIGNED = "Sin firma · Not signed";

async function signatureInArea(pdf, png, area) {
  if (!png || !area) return null;
  const page = pdf.getPages()[area.page];
  if (!page) return null;
  const img = await pdf.embedPng(png);
  const pad = 4;
  const w0 = area.x1 - area.x0 - pad * 2;
  const h0 = area.bottom - area.top - pad * 2;
  const scale = Math.min(w0 / img.width, h0 / img.height);
  const w = img.width * scale;
  const h = img.height * scale;
  page.drawImage(img, { x: area.x0 + pad + (w0 - w) / 2, y: page.getHeight() - area.bottom + pad + (h0 - h) / 2, width: w, height: h });
  return img;
}

/** Both signatures, small, next to "Initials:" at the foot of every page of the contract. */
function stampInitialsV9(pdf, contract, lessorImg, lesseeImg) {
  const pages = pdf.getPages();
  layoutOf(contract).initials.forEach((spot, i) => {
    const page = spot && pages[i];
    if (!page) return;
    let x = spot.x;
    for (const img of [lessorImg, lesseeImg]) {
      if (!img) continue;
      const h = 13;
      const w = Math.min(40, (img.width / img.height) * h);
      const hh = w < 40 ? h : (img.height / img.width) * w;
      page.drawImage(img, { x, y: page.getHeight() - spot.y - 1, width: w, height: hh });
      x += 44;
    }
  });
}

function v9Pieces(contract, data, { at, checkin = null, checkout = null, lessorName = "", draft = false, card = "" }) {
  const v = vehicleView(contract);
  return piecesV9({ contract, data, at, city: v.city, place: placeOf(v), checkin, checkout, lessorName, draft, card });
}

export async function buildDraftPdf({ basePdfBytes, contract, data, acta = null, at = Date.now() }) {
  const pdf = await PDFDocument.load(basePdfBytes);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  if (isV9(contract)) {
    const regular = await pdf.embedFont(StandardFonts.Helvetica);
    drawPiecesV9(pdf, bold, regular, v9Pieces(contract, data, { at, checkin: acta, draft: true }));
  } else {
    fillBlanks(pdf, bold, contract, data, at);
    if (acta) await fillActaPage(pdf, bold, contract, acta, { lesseePng: null, lessorPng: null });
  }
  const first = pdf.getPages()[0];
  if (first) {
    first.drawText("BORRADOR - pendiente de firma / DRAFT - not signed yet", {
      x: 36,
      y: first.getHeight() - 22,
      size: 9,
      font: bold,
      color: rgb(0.75, 0.1, 0.1),
    });
  }
  return pdf.save();
}

export async function buildSignedPdf({ basePdfBytes, contract, data, signaturePng, docs = {}, owner = null, acta = null, meta, card = "" }) {
  const pdf = await PDFDocument.load(basePdfBytes);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  // Filled-in values: bold black, like a typed paper contract.
  let actaOverflow = [];
  if (isV9(contract)) {
    const at = meta?.guestSignedAt ?? meta?.signedAt ?? Date.now();
    const pieces = v9Pieces(contract, data, { at, checkin: acta, lessorName: owner?.name || "", card });
    drawPiecesV9(pdf, bold, font, pieces);
    const areas = signatureAreasOf(contract);
    const lessorImg = await signatureInArea(pdf, owner?.signaturePng, areas.contract.lessor);
    const lesseeImg = await signatureInArea(pdf, signaturePng, areas.contract.lessee);
    if (acta) {
      await signatureInArea(pdf, owner?.signaturePng, areas.checkin.lessor);
      await signatureInArea(pdf, signaturePng, areas.checkin.lessee);
      // More than three damage lines: the whole list goes on a continuation page.
      if ((acta.marks || []).length + (acta.notes ? 1 : 0) > 3) actaOverflow = [true];
    }
    stampInitialsV9(pdf, contract, lessorImg, lesseeImg);
  } else {
    fillBlanks(pdf, bold, contract, data, meta?.guestSignedAt ?? meta?.signedAt ?? Date.now());
    await stampSignatureBlock(pdf, bold, contract, data, signaturePng, owner);
    actaOverflow = await fillActaPage(pdf, bold, contract, acta, { lesseePng: signaturePng, lessorPng: owner?.signaturePng || null });
  }
  let page = pdf.addPage([595.28, 841.89]);
  const M = 48;
  const W = page.getWidth() - M * 2;
  let y = page.getHeight() - M;
  const ink = rgb(0.1, 0.1, 0.1);
  const grey = rgb(0.4, 0.4, 0.4);
  // The data sheet runs onto a second page when it is long (e.g. an additional driver).
  const ensure = (h) => {
    if (y - h >= M) return;
    page = pdf.addPage([595.28, 841.89]);
    y = page.getHeight() - M;
  };

  const text = (t, { size = 9.5, f = font, x = M, color = ink } = {}) => {
    ensure(size + 4);
    page.drawText(pdfText(t), { x, y, size, font: f, color });
    y -= size + 4;
  };
  const para = (t, opts = {}) => {
    const size = opts.size || 9;
    for (const l of wrap(font, t, size, W - (opts.indent || 0))) {
      ensure(size + 3);
      page.drawText(l, { x: M + (opts.indent || 0), y, size, font: opts.f || font, color: opts.color || ink });
      y -= size + 3;
    }
  };
  const row = (label, value) => {
    const lines = wrap(font, value || "-", 9.5, W - 150);
    ensure(Math.max(1, lines.length) * 12 + 2);
    page.drawText(pdfText(label), { x: M, y, size: 9, font: bold, color: grey });
    lines.forEach((l, i) => page.drawText(l, { x: M + 150, y: y - i * 12, size: 9.5, font, color: ink }));
    y -= Math.max(1, lines.length) * 12 + 2;
  };
  const rule = () => {
    page.drawLine({ start: { x: M, y: y + 2 }, end: { x: M + W, y: y + 2 }, thickness: 0.5, color: grey });
    y -= 8;
  };

  text("HOJA DE DATOS Y FIRMA ELECTRONICA", { size: 14, f: bold });
  text(`Contrato de alquiler de autocaravana sin conductor - version ${contract.version} - CAMPER RETREAT S.L.`, { size: 8.5, color: grey });
  text(`Contrato n.º ${numberWithDate(contract)}${contract.bookingRef ? ` - Reserva ${contract.bookingRef}` : ""}`, { size: 8.5, color: grey });
  y -= 6;
  rule();

  text("Arrendatario (conductor principal)", { size: 10.5, f: bold });
  row("Nombre y apellidos", data.fullName);
  row("Documento", `${DOC_LABEL[data.docType] || data.docType} ${data.docNumber}${data.docExpiry ? `, caduca ${data.docExpiry}` : ""}`);
  row("Fecha de nacimiento", data.birthDate);
  row("Nacionalidad", data.nationality);
  row("Domicilio", `${data.street}, ${data.postalCode} ${data.city}, ${data.country}`);
  row("Telefono", data.phone);
  row("Email", contract.email);
  row(
    "Permiso de conducir",
    `${data.licenseNumber ? `${data.licenseNumber} ` : ""}(${data.licenseCountry})${data.licenseIssued ? `, expedido ${data.licenseIssued}` : ""}, caduca ${data.licenseExpiry}${data.licenseBSince ? `, clase B desde ${data.licenseBSince}` : ""}`,
  );
  if (data.extraDriverName) {
    y -= 4;
    text("Conductor adicional", { size: 10.5, f: bold });
    row("Nombre y apellidos", data.extraDriverName);
    if (data.extraDriverDocType) {
      // Full data (contract v8+, Real Decreto 933/2021).
      row("Documento", `${DOC_LABEL[data.extraDriverDocType] || data.extraDriverDocType} ${data.extraDriverDoc}${data.extraDriverDocExpiry ? `, caduca ${data.extraDriverDocExpiry}` : ""}`);
      row("Fecha de nacimiento", data.extraDriverBirthDate);
      row("Nacionalidad", data.extraDriverNationality);
      row("Domicilio", `${data.extraDriverStreet}, ${data.extraDriverPostalCode} ${data.extraDriverCity}, ${data.extraDriverCountry}`);
      row("Telefono", data.extraDriverPhone);
      row(
        "Permiso de conducir",
        `${data.extraDriverLicense} (${data.extraDriverLicCountry}), caduca ${data.extraDriverLicExpiry}, clase B desde ${data.extraDriverBSince}`,
      );
    } else {
      row("Documento / permiso", `doc. ${data.extraDriverDoc || "-"} - permiso ${data.extraDriverLicense || "-"}`);
    }
  }
  y -= 4;
  rule();

  text("Alquiler", { size: 10.5, f: bold });
  const vehicle = vehicleView(contract);
  row("Vehiculo", [vehicle.name, vehicle.plate && `matricula ${vehicle.plate}`].filter(Boolean).join(" - "));
  row("Entrega", `${contract.startDate} ${contract.pickupTime}`);
  row("Devolucion", `${contract.endDate} ${contract.returnTime}`);
  row("Precio total (IVA incl.)", contract.priceTotal != null ? `${contract.priceTotal} EUR` : "segun reserva");
  row("Origen de la reserva", contract.source);
  row("Kilometraje incluido", kmTotalText(contract));
  if (extrasText(contract)) row("Opciones contratadas", extrasText(contract));
  y -= 4;
  rule();

  text("Declaraciones del Arrendatario", { size: 10.5, f: bold });
  para("- Ha leido y acepta el contrato (version indicada) y ha recibido una copia.", { indent: 4 });
  para("- Acepta firmar electronicamente con la misma validez que la firma en papel (apdo. 16).", { indent: 4 });
  para(
    meta.cardAuthorization === false
      ? "- NO autoriza cargos posteriores en su tarjeta (apdo. 5.6): los importes del apdo. 5.6 se reclaman por otra via (fianza, plataforma o pago directo)."
      : meta.cardAuthorization === "contract"
        ? "- Los cargos posteriores en la tarjeta se rigen por el apdo. 5.6 del contrato aceptado."
      : "- Autoriza el uso de la tarjeta aportada para los cargos posteriores del apdo. 5.6.",
    { indent: 4 },
  );
  para(
    "- Acepta expresamente que, si la causa le es imputable a el o a sus conductores, paga la grua, el deposito y la recuperacion del vehiculo, los abogados y gastos judiciales, los danos durante el transporte en ferry y la indemnizacion por paralizacion (apdos. 5.5, 5.9, 7.4 y 11.7).",
    { indent: 4 },
  );
  para("- Ha sido informado del tratamiento de sus datos personales (apdo. 15).", { indent: 4 });
  para(
    "- Ha podido leer las condiciones en un idioma que comprende y sabe que prevalece la version en espanol del contrato (apdo. 17).",
    { indent: 4 },
  );
  y -= 6;
  rule();

  // Two signatures side by side: the guest (drawn now) and the company.
  const boxW = (W - 20) / 2;
  const boxH = 84;
  ensure(boxH + 60);
  const top = y;
  const sigBox = async (x, title, name, png) => {
    page.drawText(pdfText(title), { x, y: top, size: 10.5, font: bold, color: ink });
    const by = top - 14 - boxH;
    page.drawRectangle({ x, y: by, width: boxW, height: boxH, borderColor: grey, borderWidth: 0.5 });
    if (png) {
      const img = await pdf.embedPng(png);
      const scale = Math.min((boxW - 12) / img.width, (boxH - 12) / img.height, 1);
      const w = img.width * scale;
      const h = img.height * scale;
      page.drawImage(img, { x: x + (boxW - w) / 2, y: by + (boxH - h) / 2, width: w, height: h });
    }
    page.drawText(pdfText(name), { x, y: by - 12, size: 9, font, color: ink });
  };
  // Lessor on the left, lessee on the right, as in the FIRMAS block of the contract.
  if (owner) {
    await sigBox(M, "Por el Arrendador, CAMPER RETREAT S.L.", owner.name, owner.signaturePng);
  }
  await sigBox(M + boxW + 20, "Firma del Arrendatario", data.fullName, signaturePng);
  y = top - 14 - boxH - 30;

  text("Registro de la firma", { size: 10.5, f: bold });
  if (meta.verified) {
    row(
      "Verificacion presencial",
      `${fmtTime(meta.verified.at)} - datos y documentos verificados con los originales por ${meta.verified.name || meta.verified.by}`,
    );
  }
  if (meta.guestSignedAt) {
    row("Firma del Arrendatario", `${fmtTime(meta.guestSignedAt)} - en presencia del Arrendador, en su dispositivo`);
    row("Firma del Arrendador", fmtTime(meta.signedAt));
  } else {
    row("Fecha y hora", fmtTime(meta.signedAt));
  }
  if (meta.readAt) {
    row("Lectura del contrato", `${fmtTime(meta.readAt)} - el Arrendatario recorrio el texto completo del contrato en la pagina de firma`);
  }
  row("Direccion IP", meta.ip || "-");
  row("Dispositivo", meta.userAgent || "-");
  row(
    "Verificacion",
    meta.emailCode === false
      ? "Presencial: identidad comprobada con los documentos originales (sin codigo por email)"
      : "Codigo de un solo uso enviado al email del Arrendatario",
  );
  row("Huella SHA-256 contrato", meta.basePdfHash);
  row("Huella SHA-256 firma", meta.signatureHash);
  y -= 4;
  para(
    "Los datos originales del Arrendatario se conservan en el registro electronico de Camper Retreat S.L. junto con el historial de la operacion. Este documento se envia a ambas partes por email.",
    { size: 8, color: grey },
  );

  if (actaOverflow.length) {
    const more = pdf.addPage([595.28, 841.89]);
    let my = more.getHeight() - M;
    more.drawText("ANEXO I-A (CONTINUACION) - DANOS PREEXISTENTES", { x: M, y: my, size: 12, font: bold, color: ink });
    my -= 20;
    for (const l of wrap(font, actaDamageText(acta), 9.5, W)) {
      more.drawText(l, { x: M, y: my, size: 9.5, font, color: ink });
      my -= 13;
    }
  }

  const DOC_TITLES = {
    idFront: "Documento de identidad - anverso",
    idBack: "Documento de identidad - reverso",
    licenseFront: "Permiso de conducir - anverso",
    licenseBack: "Permiso de conducir - reverso",
  };
  const photos = Object.keys(DOC_TITLES).filter((k) => docs[k]);
  if (photos.length) {
    const annex = pdf.addPage([595.28, 841.89]);
    let ay = annex.getHeight() - M;
    annex.drawText("ANEXO: COPIA DE LOS DOCUMENTOS DEL ARRENDATARIO", { x: M, y: ay, size: 13, font: bold, color: ink });
    ay -= 14;
    annex.drawText(pdfText(`${data.fullName} - contrato ${contract.number || contract.id} - aportadas por el Arrendatario al firmar (apdo. 15.4)`), {
      x: M, y: ay, size: 8.5, font, color: grey,
    });
    ay -= 16;
    const cellW = (W - 16) / 2;
    const cellH = (ay - M - 2 * 16) / 2;
    for (let i = 0; i < photos.length; i++) {
      const slot = photos[i];
      const cx = M + (i % 2) * (cellW + 16);
      const cyTop = ay - Math.floor(i / 2) * (cellH + 16);
      annex.drawText(DOC_TITLES[slot], { x: cx, y: cyTop - 10, size: 9, font: bold, color: grey });
      // A fresh copy: pdf-lib's JPEG reader ignores the byteOffset of a Buffer view.
      const img = await pdf.embedJpg(new Uint8Array(docs[slot]));
      const areaH = cellH - 18;
      const scale = Math.min(cellW / img.width, areaH / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      annex.drawImage(img, { x: cx + (cellW - w) / 2, y: cyTop - 16 - areaH + (areaH - h), width: w, height: h });
    }
  }

  stampHeader(pdf, bold, contract, meta?.signedAt ?? Date.now());
  pdf.setTitle(`Contrato de alquiler ${contract.number || contract.id}`);
  pdf.setAuthor("CAMPER RETREAT S.L.");
  pdf.setSubject(`Contrato firmado electronicamente - version ${contract.version}`);
  return pdf.save();
}

/**
 * The signed contract with annex I-B (page 15) filled in at the return, signed
 * on the staff device (`guestSignature: null` when the guest was not there). The original signed PDF is kept as it was; this
 * is a new copy. Returns null when the blank has no annex I-B page we know.
 */
export async function buildContractWithReturn({ signedPdfBytes, contract, acta, checkin, staffSignature, guestSignature }) {
  if (!isV9(contract) && !ACTA_PAGES[contractPdfPathOf(contract)]?.checkout) return null;
  const pdf = await PDFDocument.load(signedPdfBytes);
  const font = await pdf.embedFont(StandardFonts.HelveticaBold);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  let overflow = [];
  if (isV9(contract)) {
    // Only the return report page: the contract pages were signed as they are.
    const data = contract.signed?.data || contract.verification?.data || {};
    const page = layoutOf(contract).annexPages.checkout;
    const pieces = v9Pieces(contract, data, { at: Date.now(), checkin, checkout: acta }).filter((p) => p.page === page);
    drawPiecesV9(pdf, font, regular, pieces);
    await signatureInArea(pdf, staffSignature, signatureAreasOf(contract).checkout.lessor);
    const lessee = signatureAreasOf(contract).checkout.lessee;
    if (guestSignature) await signatureInArea(pdf, guestSignature, lessee);
    else if (lessee) {
      const p = pdf.getPages()[lessee.page];
      p?.drawText(NOT_SIGNED, { x: lessee.x0 + 6, y: p.getHeight() - (lessee.top + lessee.bottom) / 2 - 3, size: 8, font: regular, color: rgb(0.35, 0.35, 0.35) });
    }
    if ((acta.marks || []).length + (acta.notes ? 1 : 0) > 3) overflow = [true];
  } else {
    overflow = await fillActaPage(pdf, font, contract, acta, {
      kind: "checkout",
      checkin,
      lesseePng: guestSignature,
      lessorPng: staffSignature,
    });
  }
  if (overflow.length) {
    const more = pdf.addPage([595.28, 841.89]);
    let y = more.getHeight() - 48;
    more.drawText("ANEXO I-B (CONTINUACION) - DANOS NUEVOS EN LA DEVOLUCION", { x: 48, y, size: 12, font, color: rgb(0.1, 0.1, 0.1) });
    y -= 20;
    for (const l of wrap(regular, actaDamageText(acta, { checkin }), 9.5, 499)) {
      more.drawText(l, { x: 48, y, size: 9.5, font: regular, color: rgb(0.1, 0.1, 0.1) });
      y -= 13;
    }
  }
  pdf.setSubject(`Contrato firmado con acta de devolucion - version ${contract.version}`);
  return pdf.save();
}
