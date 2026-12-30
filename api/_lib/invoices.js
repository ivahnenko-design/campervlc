// Invoices (facturas) for guests who ask for one: made by the owner from an order, one per
// order, numbered in the same yearly series as the ones made by hand before (2026-001...012).
// One JSON file per year holds the issued invoices: the number and the invoice are saved in
// one guarded write, so there are no gaps and no repeated numbers.
import { EXTRA_LABELS } from "../../shared/acta.js";
import { amountPaidOf, balanceDueOf, overpaidOf, paymentsOf, quoteOf } from "../../shared/booking-changes.js";
import { EXTRAS, IVA_RATE, differenceInCalendarDays, getSeason, parseIsoDate, pricesFor } from "../../shared/pricing.js";
import { getVehicle, vehicleOf } from "../../shared/vehicles.js";
import { blobStore } from "./blob.js";
import { contractOfBooking } from "./booking-contract.js";
import { brandedHtml, ownerContact } from "./contract-email.js";
import { ContractError } from "./contracts.js";
import { esc, postToResend } from "./email.js";
import { bookingOfContract } from "./staff.js";

// A Vercel preview must never take a real number.
const PREFIX = process.env.INVOICES_BLOB_PREFIX || (process.env.VERCEL_ENV === "preview" ? "campervlc-invoices-preview/" : "campervlc-invoices/");
/** Last number of the year made by hand, outside the admin. */
const MADE_BY_HAND = { 2026: 12 };
/** Every rental that ended by this day already has an invoice made by hand. */
const INVOICED_UNTIL = "2026-11-11";
const FIRST_YEAR = 2026;

const cents = (n) => Math.round((Number(n) || 0) * 100);
const euros = (c) => Math.round(c) / 100;
const sum = (list) => list.reduce((s, x) => s + x, 0);
const madridDay = (ms) => new Date(ms).toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
const isoDay = (iso) => (Number.isFinite(Date.parse(iso)) ? madridDay(Date.parse(iso)) : null);
export const dmy = (iso) => String(iso || "").split("-").reverse().join("/");
const isConflict = (err) => /precondition|already exists|conflict/i.test(`${err?.name} ${err?.code} ${err?.constructor?.name} ${err?.message}`);

// ── storage ─────────────────────────────────────────────────────────────────

export function createInvoiceStore({ prefix = PREFIX, blob = blobStore } = {}) {
  const path = (year) => `${prefix}${year}.json`;
  return {
    async read(year) {
      const r = await blob.readJson(path(year));
      return { invoices: r?.data?.invoices || [], etag: r?.etag };
    },
    /** Lands only if nobody saved since that read. */
    write: (year, invoices, etag) => blob.put(path(year), { invoices }, etag ? { ifMatch: etag } : { allowOverwrite: false }),
  };
}

export function createMemoryInvoiceStore() {
  const years = new Map();
  return {
    read: async (year) => {
      const r = years.get(year);
      return { invoices: r ? JSON.parse(r.json) : [], etag: r?.etag };
    },
    write: async (year, invoices, etag) => {
      if (years.get(year)?.etag !== etag) throw Object.assign(new Error("Precondition failed"), { code: "conflict" });
      years.set(year, { json: JSON.stringify(invoices), etag: `v${Number(etag?.slice(1) || 0) + 1}` });
    },
  };
}

const sameOrder = (invoice, orderKeys) => invoice.orderKeys.some((k) => orderKeys.includes(k));

/** The invoice of an order, whatever the year it was issued in. */
export async function findInvoice(store, orderKeys, nowMs) {
  const last = Number(madridDay(nowMs).slice(0, 4));
  for (let year = last; year >= FIRST_YEAR; year -= 1) {
    const found = (await store.read(year)).invoices.find((i) => sameOrder(i, orderKeys));
    if (found) return found;
  }
  return null;
}

// ── what the invoice says ───────────────────────────────────────────────────

/** The order as the invoice sees it: the site booking, its contract, or both. */
export function orderOf({ id, bookingId }, { contracts, bookings }) {
  let contract = id ? contracts.find((c) => c.id === String(id)) || null : null;
  const booking = contract ? bookingOfContract(contract, bookings) || null : bookings.find((b) => b.id === String(bookingId || "")) || null;
  if (booking && (!contract || contract.status === "cancelled")) contract = contractOfBooking(booking, contracts);
  if (!contract && !booking) return null;
  return {
    contract,
    booking,
    // Any of these is the same trip: an invoice made from the contract alone stays with the
    // order, and a Yescapa contract made again (same number) does not get a second one.
    keys: [
      booking && `b:${booking.id}`,
      contract && `c:${contract.id}`,
      contract?.source === "yescapa" && contract.bookingRef?.trim() && `y:${contract.bookingRef.trim().toUpperCase()}`,
    ].filter(Boolean),
    vehicle: getVehicle(vehicleOf(booking || contract)),
    startDate: (booking || contract).startDate,
    endDate: (booking || contract).endDate,
    email: contract?.email || booking?.guestEmail || "",
    language: contract?.language || booking?.language || "es",
    guestName: contract?.guestName || [booking?.guestFirstName, booking?.guestLastName].filter(Boolean).join(" "),
  };
}

/** Why this order can not get an invoice now, or null. */
export function invoiceProblem(order, nowMs) {
  const { booking, contract } = order;
  if ((booking || contract).status === "cancelled") return "cancelled";
  if (order.endDate <= INVOICED_UNTIL) return "made_by_hand";
  // Until the pickup day the guest may still change or cancel the trip.
  if (order.startDate > madridDay(nowMs)) return "not_started";
  if (booking && balanceDueOf(booking) > 0) return "balance_due";
  if (booking && overpaidOf(booking) > 0) return "overpaid";
  if (/\bTEST\b/i.test(order.guestName)) return "test";
  return null;
}

const SEASON_ES = { low: "baja", mid: "media", high: "alta", super: "súper alta" };
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const carName = (v) => (v ? `${v.name} (${v.plateDisplay})` : "autocaravana");

/** Lines before IVA that make up the price of a site booking, by the same rules as the site. */
function bookingLines(booking, vehicle) {
  const quote = quoteOf(booking);
  const start = parseIsoDate(booking.startDate);
  const nights = differenceInCalendarDays(parseIsoDate(booking.endDate), start);
  const prices = pricesFor(vehicleOf(booking), Date.parse(booking.createdAt));
  const lines = [];
  for (let i = 0; i < nights; ) {
    const season = getSeason(addDays(start, i));
    let n = 1;
    while (i + n < nights && getSeason(addDays(start, i + n)) === season) n += 1;
    lines.push({
      text: `Alquiler autocaravana ${carName(vehicle)}: ${n === 1 ? "noche" : "noches"} temporada ${SEASON_ES[season]}, del ${dmy(iso(addDays(start, i)))} al ${dmy(iso(addDays(start, i + n)))}`,
      qty: n,
      price: prices[season],
    });
    i += n;
  }
  const one = (text, price) => price && lines.push({ text, qty: 1, price });
  one("Suplemento por devolución tardía", quote.surcharge);
  one(`Descuento por estancia larga (${quote.discountPct}%)`, -quote.discountAmount);
  for (const e of EXTRAS.filter((x) => quote.cleanExtraIds.includes(x.id) || x.mandatory)) {
    lines.push({ text: e.id === "cleaning_fee" ? "Costes de limpieza" : EXTRA_LABELS[e.id]?.es || e.id, qty: e.perNight ? nights : 1, price: e.price });
  }
  one(
    quote.memberDiscountApplied ? `Descuento cliente registrado (${quote.promoDiscountPct}%)` : `Descuento código promocional (${quote.promoDiscountPct}%)`,
    -quote.promoDiscountAmount,
  );
  one("Descuento pago íntegro por adelantado", -quote.prepaymentDiscountAmount);
  const kept = Number(booking.retainedTotal) || 0;
  one("Noches canceladas (condiciones de alquiler, apdo. 4.1)", euros(cents(kept / (1 + IVA_RATE))));
  return lines;
}

const RECEIVED_ES = { cash: "Efectivo", card: "Tarjeta (datáfono)", transfer: "Transferencia", bizum: "Bizum" };

/** Money received and given back; one plain line when the parts do not add up to the total. */
function bookingPayments(booking, total) {
  const changeDay = (id) => isoDay((booking.changes || []).find((c) => c.id === id)?.at);
  const rows = [
    ...paymentsOf(booking).map((p, i) => ({
      text: i > 0 ? "Pago con tarjeta (Stripe)" : booking.prepaymentOption === "full" ? "Pago íntegro (tarjeta, Stripe)" : "Señal (tarjeta, Stripe)",
      date: isoDay(p.at) || (p.changeId && changeDay(p.changeId)) || (i === 0 ? isoDay(booking.createdAt) : null),
      amount: p.amount,
    })),
    ...(booking.refunds || []).map((r) => ({ text: "Devolución a la tarjeta (Stripe)", date: changeDay(r.changeId), amount: -r.amount })),
    ...(booking.received || []).filter((r) => !r.voidedAt).map((r) => ({ text: RECEIVED_ES[r.method] || "Pago", date: isoDay(r.at), amount: r.amount })),
  ].filter((r) => cents(r.amount) !== 0);
  if (sum(rows.map((r) => cents(r.amount))) === cents(total)) return rows;
  console.error("invoice payments do not add up for", booking.bookingRef, "-", amountPaidOf(booking), "of", total);
  return [{ text: "Pagado", date: null, amount: total }];
}

/** Everything about the money and the trip; `total` (IVA included) only for orders without a site booking. */
export function invoiceContent(order, { total: given = null } = {}) {
  const { booking, contract, vehicle } = order;
  const total = booking ? Number(booking.totalWithIva) : Number(given);
  if (!(total > 0) || Math.abs(total * 100 - cents(total)) > 1e-6) throw new ContractError("bad_amount", "Wrong amount");
  const base = euros(cents(total / (1 + IVA_RATE)));
  const iva = euros(cents(total) - cents(base));
  const source = contract?.source;
  const ref = booking?.bookingRef || contract?.bookingRef || "";
  const whole = {
    text: `Alquiler de autocaravana ${carName(vehicle)}, del ${dmy(order.startDate)} al ${dmy(order.endDate)}${!booking && source === "yescapa" && ref ? ` (reserva Yescapa nº ${ref})` : ""}`,
    qty: 1,
    price: base,
  };
  let lines = booking ? bookingLines(booking, vehicle) : [whole];
  let rounding = euros(cents(base) - sum(lines.map((l) => l.qty * cents(l.price))));
  // The site rounds the total to whole euros: more than that means the booking was priced otherwise.
  if (Math.abs(rounding) > 0.45) {
    lines = [whole];
    rounding = 0;
  }
  return {
    lines,
    rounding,
    base,
    iva,
    total,
    payments: booking ? bookingPayments(booking, total) : [],
    paidVia: !booking && source === "yescapa" ? "yescapa" : null,
    rental: {
      ref,
      source: booking ? "web" : source || "other",
      vehicle: vehicle ? `${vehicle.name} · ${vehicle.plateDisplay}` : "",
      startDate: order.startDate,
      endDate: order.endDate,
    },
  };
}

const FIELDS = { name: 120, doc: 40, street: 160, city: 120, country: 60 };
const REQUIRED = ["name", "doc", "street", "city"];

/** Customer data for the form: what was signed, checked or sent for the contract. */
export function customerOf(order) {
  const c = order.contract;
  const d = c?.signed?.data || c?.verification?.data || c?.submission?.data || {};
  return {
    name: d.fullName || order.guestName || "",
    doc: d.docNumber || "",
    street: d.street || "",
    city: [d.postalCode, d.city].filter(Boolean).join(" "),
    country: d.country || "",
  };
}

export function cleanCustomer(raw) {
  const out = {};
  for (const [k, max] of Object.entries(FIELDS)) {
    out[k] = String(raw?.[k] ?? "").replace(/\s+/g, " ").trim().slice(0, max);
    if (!out[k] && REQUIRED.includes(k)) throw new ContractError("customer_incomplete", `Missing: ${k}`);
  }
  return out;
}

// ── issuing ─────────────────────────────────────────────────────────────────

/**
 * Gives the order its invoice. Two presses at once end with one invoice: the loser of the
 * write reads again and finds it. @returns { invoice, fresh }
 */
export async function issueInvoice(store, order, { customer, content, by, nowMs }) {
  const date = madridDay(nowMs);
  const year = Number(date.slice(0, 4));
  for (let round = 0; ; round += 1) {
    const found = await findInvoice(store, order.keys, nowMs);
    if (found) return { invoice: found, fresh: false };
    const { invoices, etag } = await store.read(year);
    if (invoices.some((i) => sameOrder(i, order.keys))) continue;
    const last = Math.max(MADE_BY_HAND[year] || 0, ...invoices.map((i) => Number(i.number.slice(5))));
    const invoice = {
      number: `${year}-${String(last + 1).padStart(3, "0")}`,
      date,
      issuedAt: nowMs,
      by,
      orderKeys: order.keys,
      customer,
      ...content,
      sent: [],
    };
    try {
      await store.write(year, [...invoices, invoice], etag);
      return { invoice, fresh: true };
    } catch (err) {
      if (!isConflict(err)) throw err;
      if (round >= 29) throw new ContractError("conflict", "Try again", 409);
      await new Promise((r) => setTimeout(r, Math.random() * 100));
    }
  }
}

/** A note that the invoice was emailed; the invoice itself never changes. */
export async function noteSent(store, number, entry) {
  const year = Number(number.slice(0, 4));
  for (let round = 0; round < 5; round += 1) {
    const { invoices, etag } = await store.read(year);
    const next = invoices.map((i) => (i.number === number ? { ...i, sent: [...i.sent, entry] } : i));
    try {
      await store.write(year, next, etag);
      return next.find((i) => i.number === number);
    } catch (err) {
      if (!isConflict(err)) throw err;
    }
  }
  throw new Error(`invoice ${number}: the sending was not recorded`);
}

// ── email ───────────────────────────────────────────────────────────────────

const MAIL = {
  es: { subject: (n) => `Factura ${n} de tu alquiler`, hi: "Hola:", text: (n, a, b) => `Te enviamos en PDF la factura ${n} de tu alquiler del ${a} al ${b}.` },
  en: { subject: (n) => `Invoice ${n} for your rental`, hi: "Hello,", text: (n, a, b) => `Attached is invoice ${n} (PDF) for your rental from ${a} to ${b}.` },
  de: { subject: (n) => `Rechnung ${n} für deine Miete`, hi: "Hallo,", text: (n, a, b) => `im Anhang findest du die Rechnung ${n} (PDF) für deine Miete vom ${a} bis ${b}.` },
  it: { subject: (n) => `Fattura ${n} del tuo noleggio`, hi: "Ciao,", text: (n, a, b) => `in allegato trovi la fattura ${n} (PDF) del tuo noleggio dal ${a} al ${b}.` },
  nl: { subject: (n) => `Factuur ${n} voor je huur`, hi: "Hallo,", text: (n, a, b) => `In de bijlage vind je factuur ${n} (PDF) voor je huur van ${a} tot ${b}.` },
  pl: { subject: (n) => `Faktura ${n} za Twój wynajem`, hi: "Dzień dobry,", text: (n, a, b) => `przesyłamy w PDF fakturę ${n} za Twój wynajem od ${a} do ${b}.` },
  fr: { subject: (n) => `Facture ${n} de votre location`, hi: "Bonjour,", text: (n, a, b) => `Vous trouverez ci-joint, en PDF, la facture ${n} de votre location du ${a} au ${b}.` },
  ru: { subject: (n) => `Счет ${n} за аренду`, hi: "Здравствуйте!", text: (n, a, b) => `Отправляем счет ${n} в PDF за аренду с ${a} по ${b}.` },
  uk: { subject: (n) => `Рахунок ${n} за оренду`, hi: "Вітаємо!", text: (n, a, b) => `Надсилаємо рахунок ${n} у PDF за оренду з ${a} до ${b}.` },
};

export const invoiceFile = (invoice) => `Factura-${invoice.number}.pdf`;

export function buildInvoiceEmail(invoice, pdf, { email, language }, { owner = ownerContact() } = {}) {
  const lang = MAIL[language] ? language : "en";
  const t = MAIL[lang];
  const text = t.text(invoice.number, dmy(invoice.rental.startDate), dmy(invoice.rental.endDate));
  return {
    from: "Camper Retreat VLC <info@campervlc.com>",
    to: email,
    bcc: owner,
    reply_to: owner, // campervlc.com has no incoming mail
    subject: t.subject(invoice.number),
    text: `${t.hi}\n\n${text}\n\nCamper Retreat VLC`,
    html: brandedHtml({ lang, title: t.subject(invoice.number), preheader: text, body: `<p>${esc(t.hi)}</p><p>${esc(text)}</p>` }),
    attachments: [{ filename: invoiceFile(invoice), content: Buffer.from(pdf).toString("base64") }],
  };
}

/** The same sendId never sends twice (Resend keeps the key for 24 hours). */
export const sendInvoiceEmail = (invoice, pdf, target, { sendId, send = postToResend }) =>
  send(buildInvoiceEmail(invoice, pdf, target), { idempotencyKey: `invoice/${invoice.number}/${sendId}` });
