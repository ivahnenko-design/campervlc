// PDF of an invoice, in the look of the ones made by hand before. The same invoice always
// gives the same bytes (fixed dates inside), so it is drawn again instead of being stored.
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { pdfText } from "./contract-pdf.js";
import { dmy } from "./invoices.js";

const [PW, PH] = [595.28, 841.89];
const M = 40;
const W = PW - M * 2;
const NAVY = rgb(0.051, 0.106, 0.165);
const AMBER = rgb(0.957, 0.659, 0.153);
const INK = rgb(0.106, 0.122, 0.141);
const GREY = rgb(0.42, 0.447, 0.502);
const LINE = rgb(0.851, 0.867, 0.89);
const WHITE = rgb(1, 1, 1);
const SUN =
  "M58 60a4 4 0 0 1 8 0a8 8 0 0 1-16 0a12 12 0 0 1 24 0a16 16 0 0 1-32 0a20 20 0 0 1 40 0M90 60h8M86.3 74l6.9 4M76 84.3l4 6.9M62 88v8M48 84.3l-4 6.9M37.7 74l-6.9 4M34 60h-8M37.7 46l-6.9-4M48 35.7l-4-6.9M62 32v-8M76 35.7l4-6.9M86.3 46l6.9-4";
const ISSUER = ["CAMPER RETREAT S.L.", "CIF: B56742075", "Calle Donoso Cortés 26, 5.º izq.", "03012 Alicante (España)", "camper.retreat.alicante@gmail.com"];

const LETTERS = { ł: "l", Ł: "L", đ: "d", Đ: "D", ı: "i", œ: "oe", Œ: "OE", "’": "'", "‘": "'", "“": '"', "”": '"', "–": "-", "—": "-" };
/** Names from all over Europe: a letter the font lacks loses its accent instead of becoming "?". */
const t = (value) =>
  pdfText(
    [...String(value ?? "").normalize("NFC")]
      .map((ch) => LETTERS[ch] ?? (/[Ā-ɏḀ-ỿ]/.test(ch) ? ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "") : ch))
      .join(""),
  );

const eur = (n) => {
  const [int, dec] = Math.abs(n).toFixed(2).split(".");
  return `${n < 0 ? "-" : ""}${int.replace(/\B(?=(\d{3})+$)/g, ".")},${dec} €`;
};

/** @param invoice an issued invoice, or the same content without `number`: a draft */
export async function buildInvoicePdf(invoice) {
  const draft = !invoice.number;
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let page;
  let y;

  const put = (text, x, yy, { size = 9, f = font, color = INK, right = false } = {}) => {
    const s = t(text);
    page.drawText(s, { x: right ? x - f.widthOfTextAtSize(s, size) : x, y: yy, size, font: f, color });
  };
  const wrap = (text, size, width) => {
    const out = [];
    let line = "";
    // A word longer than the line (a long street or company name without spaces) is cut.
    const words = t(text).split(" ").flatMap((w) => {
      const parts = [""];
      for (const ch of w) {
        if (font.widthOfTextAtSize(parts.at(-1) + ch, size) > width) parts.push("");
        parts[parts.length - 1] += ch;
      }
      return parts;
    });
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (!line || font.widthOfTextAtSize(next, size) <= width) line = next;
      else {
        out.push(line);
        line = w;
      }
    }
    return [...out, line];
  };
  const rule = (yy, { x = M, w = W, thickness = 0.6, color = LINE } = {}) => page.drawLine({ start: { x, y: yy }, end: { x: x + w, y: yy }, thickness, color });
  const newPage = () => {
    page = pdf.addPage([PW, PH]);
    y = PH - M;
    if (draft) put("BORRADOR / DRAFT", PW / 2 - 80, PH - 26, { size: 16, f: bold, color: rgb(0.8, 0.2, 0.2) });
  };
  const ensure = (h) => {
    if (y - h < 60) newPage();
  };

  // ── header ──
  newPage();
  page.drawRectangle({ x: M, y: y - 36, width: 36, height: 36, color: NAVY });
  const k = 36 / 124;
  page.drawSvgPath(SUN, { x: M + 12 * k, y: y - 14 * k, scale: 0.8 * k, borderColor: AMBER, borderWidth: 6 });
  put("CAMPER RETREAT S.L.", M + 46, y - 17, { size: 13, f: bold, color: NAVY });
  put("Rent. Retreat. Repeat. · campervlc.com", M + 46, y - 29, { size: 8, color: GREY });
  put("FACTURA", M + W, y - 17, { size: 18, f: bold, color: NAVY, right: true });
  put("INVOICE", M + W, y - 29, { size: 7.5, color: GREY, right: true });
  put("Nº / No.", M + W - 80, y - 46, { size: 8, color: GREY, right: true });
  put(draft ? "-" : invoice.number, M + W, y - 46, { right: true });
  put("Fecha / Date", M + W - 80, y - 60, { size: 8, color: GREY, right: true });
  put(dmy(invoice.date), M + W, y - 60, { right: true });
  y -= 72;
  rule(y, { thickness: 2, color: AMBER });
  y -= 22;

  // ── issuer and customer ──
  const col = (W - 24) / 2;
  const x2 = M + col + 24;
  const title = (text, x, w) => {
    put(text, x, y, { size: 7.5, f: bold, color: NAVY });
    rule(y - 5, { x, w });
  };
  title("EMISOR / ISSUER", M, col);
  title("CLIENTE / CUSTOMER", x2, col);
  y -= 19;
  ISSUER.forEach((l, i) => put(l, M, y - i * 13, { f: i ? font : bold }));
  let cy = y;
  const c = invoice.customer;
  for (const [label, value] of [
    ["Nombre / Name", c.name],
    ["NIF / NIE / Pasaporte", c.doc],
    ["Dirección / Address", c.street],
    ["C.P., ciudad", c.city],
    ["País / Country", c.country],
  ]) {
    if (!value) continue;
    put(label, x2, cy, { size: 8, color: GREY });
    for (const l of wrap(value, 9, col - 94)) {
      put(l, x2 + 94, cy);
      cy -= 13;
    }
  }
  y = Math.min(y - ISSUER.length * 13, cy) - 14;

  // ── rental ──
  const r = invoice.rental;
  title("DATOS DEL ALQUILER / RENTAL DETAILS", M, W);
  y -= 19;
  const refLabel = { web: "Reserva web nº", yescapa: "Reserva Yescapa nº" }[r.source] || "Reserva nº";
  for (const [a, b] of [
    [[refLabel, r.ref || "-"], ["Vehículo / Vehicle", r.vehicle]],
    [["Desde / From", dmy(r.startDate)], ["Hasta / To", dmy(r.endDate)]],
  ]) {
    put(a[0], M, y, { size: 8, color: GREY });
    put(b[0], x2, y, { size: 8, color: GREY });
    const left = wrap(a[1], 9, col - 94);
    const right = wrap(b[1], 9, col - 94);
    left.forEach((s, i) => put(s, M + 94, y - i * 12));
    right.forEach((s, i) => put(s, x2 + 94, y - i * 12));
    y -= 3 + 12 * Math.max(left.length, right.length);
  }
  y -= 6;

  // ── lines ──
  const [qtyX, priceX, sumX] = [M + W - 160, M + W - 78, M + W - 6];
  const tableHead = () => {
    page.drawRectangle({ x: M, y: y - 20, width: W, height: 20, color: NAVY });
    const o = { size: 7.5, f: bold, color: WHITE };
    put("CONCEPTO / DESCRIPTION", M + 6, y - 13, o);
    put("CANT.", qtyX, y - 13, { ...o, right: true });
    put("PRECIO SIN IVA", priceX, y - 13, { ...o, right: true });
    put("IMPORTE", sumX, y - 13, { ...o, right: true });
    y -= 20;
  };
  tableHead();
  for (const l of invoice.lines) {
    const text = wrap(l.text, 9, qtyX - M - 46);
    const h = text.length * 12 + 9;
    if (y - h < 60) {
      newPage();
      tableHead();
    }
    text.forEach((s, i) => put(s, M + 6, y - 14 - i * 12));
    put(String(l.qty), qtyX, y - 14, { right: true });
    put(eur(l.price), priceX, y - 14, { right: true });
    put(eur(l.qty * l.price), sumX, y - 14, { right: true });
    y -= h;
    rule(y);
  }

  // ── totals ──
  ensure(100);
  y -= 18;
  const tx = M + W - 210;
  for (const [label, value] of [
    ...(invoice.rounding ? [["Redondeo / Rounding", `${invoice.rounding > 0 ? "+" : ""}${eur(invoice.rounding)}`]] : []),
    ["Base imponible / Tax base", eur(invoice.base)],
    ["IVA 21% / VAT 21%", eur(invoice.iva)],
  ]) {
    put(label, tx, y);
    put(value, sumX, y, { right: true });
    y -= 17;
  }
  page.drawRectangle({ x: tx - 6, y: y - 11, width: M + W - tx + 6, height: 22, color: NAVY });
  put("TOTAL", tx, y - 4, { size: 11, f: bold, color: WHITE });
  put(eur(invoice.total), sumX, y - 4, { size: 11, f: bold, color: WHITE, right: true });
  y -= 36;

  // ── payments ──
  if (invoice.payments.length || invoice.paidVia) {
    ensure(40 + invoice.payments.length * 19);
    title("PAGOS / PAYMENTS", M, W);
    y -= 19;
    for (const p of invoice.payments) {
      put(p.text, M + 6, y);
      if (p.date) put(dmy(p.date), M + W / 2, y);
      put(eur(p.amount), sumX, y, { right: true });
      rule(y - 6);
      y -= 19;
    }
    if (invoice.paidVia === "yescapa") put("Pagado a través de la plataforma Yescapa. / Paid via the Yescapa platform.", M, y);
    else put("Pagado íntegramente / Paid in full", M + W, y, { size: 8, color: GREY, right: true });
    y -= 22;
  }

  ensure(30);
  for (const l of wrap(
    "Servicio de alquiler de vehículo prestado en España (art. 70 Ley 37/1992 del IVA). La fianza no forma parte de esta factura y se devuelve según las condiciones de alquiler.",
    8,
    W,
  )) {
    put(l, M, y, { size: 8, color: GREY });
    y -= 11;
  }

  const pages = pdf.getPages();
  pages.forEach((p, i) => {
    page = p;
    rule(46);
    const foot = `CAMPER RETREAT S.L. · CIF B56742075 · Calle Donoso Cortés 26, 5.º izq., 03012 Alicante · campervlc.com${pages.length > 1 ? ` · ${i + 1}/${pages.length}` : ""}`;
    put(foot, PW / 2 - font.widthOfTextAtSize(t(foot), 7) / 2, 34, { size: 7, color: GREY });
  });

  pdf.setTitle(draft ? "Factura (borrador)" : `Factura ${invoice.number}`);
  pdf.setAuthor("CAMPER RETREAT S.L.");
  const made = new Date(invoice.issuedAt || 0);
  pdf.setCreationDate(made);
  pdf.setModificationDate(made);
  return pdf.save();
}
