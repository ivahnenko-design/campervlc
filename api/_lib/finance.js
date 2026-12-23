// "Финансы": money that came in and went out, built from the site bookings and the
// contracts, plus what the owner types in: expenses and payouts from Yescapa.
// Typed entries live in one JSON file; a wrong one is crossed out, never deleted.
import { amountPaidOf, paymentsOf } from "../../shared/booking-changes.js";
import { createHash } from "node:crypto";
import { VEHICLES, vehicleOf, getVehicle } from "../../shared/vehicles.js";
import { blobStore } from "./blob.js";
import { contractOfBooking } from "./booking-contract.js";
import { ContractError } from "./contracts.js";
import { bookingOfContract } from "./staff.js";
import { sharesOf } from "./shares.js";

// A Vercel preview must never write among the real entries.
const PREFIX = process.env.FINANCE_BLOB_PREFIX || (process.env.VERCEL_ENV === "preview" ? "campervlc-finance-preview/" : "campervlc-finance/");

const cents = (n) => Math.round((Number(n) || 0) * 100);
const madridDay = (ms) => new Date(ms).toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
const isoDay = (iso) => (Number.isFinite(Date.parse(iso)) ? madridDay(Date.parse(iso)) : null);
const isConflict = (err) => /precondition|already exists|conflict/i.test(`${err?.name} ${err?.code} ${err?.constructor?.name} ${err?.message}`);
const isTest = (name) => /\bTEST\b/i.test(name || "");

// ── storage ─────────────────────────────────────────────────────────────────

export function createFinanceStore({ prefix = PREFIX, blob = blobStore } = {}) {
  const path = `${prefix}entries.json`;
  return {
    async read() {
      const r = await blob.readJson(path);
      return { entries: r?.data?.entries || [], etag: r?.etag };
    },
    /** Lands only if nobody saved since that read. */
    write: (entries, etag) => blob.put(path, { entries }, etag ? { ifMatch: etag } : { allowOverwrite: false }),
    /** The private terms of the two participants; null until the owner saves them. */
    async readSettings() {
      const r = await blob.readJson(`${prefix}settings.json`);
      return { settings: r?.data || null, etag: r?.etag };
    },
    writeSettings: (settings, etag) => blob.put(`${prefix}settings.json`, settings, etag ? { ifMatch: etag } : { allowOverwrite: false }),
    /** Stripe's fee by payment id: it never changes, so it is asked for once. */
    readFees: async () => (await blob.readJson(`${prefix}fees.json`))?.data || {},
    writeFees: (fees) => blob.put(`${prefix}fees.json`, fees),
    putFile: (id, bytes, contentType) => blob.putRaw(`${prefix}files/${id}`, bytes, { contentType }),
    getFile: (id) => blob.readBuffer(`${prefix}files/${id}`),
  };
}

export function createMemoryFinanceStore() {
  let saved = null;
  let terms = null;
  let fees = {};
  const files = new Map();
  return {
    readSettings: async () => ({ settings: terms ? JSON.parse(terms.json) : null, etag: terms?.etag }),
    writeSettings: async (next, etag) => {
      if (terms?.etag !== etag) throw Object.assign(new Error("Precondition failed"), { code: "conflict" });
      terms = { json: JSON.stringify(next), etag: `s${Number(etag?.slice(1) || 0) + 1}` };
    },
    readFees: async () => ({ ...fees }),
    writeFees: async (next) => void (fees = { ...next }),
    putFile: async (id, bytes) => void files.set(id, bytes),
    getFile: async (id) => files.get(id) || null,
    read: async () => ({ entries: saved ? JSON.parse(saved.json) : [], etag: saved?.etag }),
    write: async (entries, etag) => {
      if (saved?.etag !== etag) throw Object.assign(new Error("Precondition failed"), { code: "conflict" });
      saved = { json: JSON.stringify(entries), etag: `v${Number(etag?.slice(1) || 0) + 1}` };
    },
  };
}

/** Applies `change` to the latest version; a conflicting save is read and tried again. */
async function updateWith(read, write, change) {
  for (let round = 0; round < 5; round += 1) {
    const [current, etag] = await read();
    const next = change(current);
    if (next === current) return current;
    try {
      await write(next, etag);
      return next;
    } catch (err) {
      if (!isConflict(err)) throw err;
    }
  }
  throw new ContractError("conflict", "Changed meanwhile, try again", 409);
}

const update = (store, change) => updateWith(async () => { const r = await store.read(); return [r.entries, r.etag]; }, store.write, change);
export const updateSettings = (store, change) => updateWith(async () => { const r = await store.readSettings(); return [r.settings, r.etag]; }, store.writeSettings, change);

// ── what the owner types in ─────────────────────────────────────────────────

/** A real calendar day, not later than today in Spain. */
function cleanDate(value, nowMs) {
  const date = String(value ?? "");
  const ms = Date.parse(`${date}T00:00:00Z`);
  const real = /^20\d\d-\d\d-\d\d$/.test(date) && Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === date;
  if (!real || date > madridDay(nowMs)) throw new ContractError("bad_date", "Wrong date");
  return date;
}

/** `contracts` are needed only for a payout: it belongs to a Yescapa rental. */
export function cleanEntry(body, { contracts, nowMs }) {
  const id = String(body.entryId ?? "");
  if (!/^[\w-]{16,64}$/.test(id)) throw new ContractError("bad_entry_id", "entryId is required");
  const amount = Number(body.amount);
  if (!(amount > 0) || amount > 1_000_000 || Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-6) throw new ContractError("bad_amount", "Wrong amount");
  const base = { id, kind: body.kind, date: cleanDate(body.date, nowMs), amount: Math.round(amount * 100) / 100 };
  if (body.kind === "payout") {
    const contract = contracts.find((c) => c.id === String(body.contractId ?? ""));
    if (!contract || contract.source !== "yescapa") throw new ContractError("not_found", "No such Yescapa rental", 404);
    return { ...base, contractId: contract.id, vehicleId: vehicleOf(contract), text: String(contract.guestName || "").slice(0, 120) };
  }
  if (body.kind !== "expense" && body.kind !== "income") throw new ContractError("bad_kind", "Unknown kind");
  const text = String(body.text ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
  if (!text) throw new ContractError("no_text", "What was it for?");
  const vehicleId = body.vehicleId ? String(body.vehicleId) : null;
  if (vehicleId && !getVehicle(vehicleId)) throw new ContractError("bad_vehicle", "Unknown camper");
  const entry = { ...base, text, vehicleId };
  if (body.owner) {
    if (!["shared", "a", "b"].includes(body.owner)) throw new ContractError("bad_owner", "Whose is it?");
    entry.owner = body.owner;
  }
  if (body.type) {
    if (!["salary", "personal", "tax"].includes(body.type)) throw new ContractError("bad_type", "Unknown type");
    entry.type = body.type;
  }
  if (entry.type === "tax") {
    // Divided by the profit of the period it was paid for, or typed in as the part of one person.
    if (entry.owner === "shared") throw new ContractError("bad_owner", "Whose is it?");
    if (entry.owner) return withFile(entry, body);
    entry.from = cleanDate(body.from, nowMs);
    entry.to = cleanDate(body.to, nowMs);
    if (entry.from > entry.to) throw new ContractError("bad_period", "Wrong period");
  } else if (entry.type && !["a", "b"].includes(entry.owner)) throw new ContractError("bad_owner", "Whose is it?");
  return withFile(entry, body);
}

function withFile(entry, body) {
  if (body.fileId) {
    if (!FILE_ID.test(body.fileId)) throw new ContractError("bad_file", "Wrong file");
    entry.fileId = body.fileId;
  }
  const number = String(body.invoiceNo ?? "").trim().slice(0, 60);
  if (number) entry.invoiceNo = number;
  return entry;
}

const SAME = ["kind", "date", "amount", "text", "vehicleId", "contractId", "owner", "type", "from", "to", "fileId", "invoiceNo"];
const plain = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const sameInvoice = (x, y) =>
  (x.fileId && x.fileId === y.fileId) || (x.invoiceNo && plain(x.invoiceNo) === plain(y.invoiceNo) && plain(x.text) === plain(y.text));

/** The same request twice is one entry; a rental has one payout at a time. */
export const addEntry = (store, entry, { by, nowMs, twice = false }) =>
  update(store, (entries) => {
    const saved = entries.find((e) => e.id === entry.id);
    if (saved) {
      if (SAME.every((k) => (saved[k] ?? null) === (entry[k] ?? null))) return entries;
      throw new ContractError("already_saved", "Already saved with other details", 409);
    }
    if (entry.kind === "payout" && entries.some((e) => e.kind === "payout" && e.contractId === entry.contractId && !e.voidedAt)) {
      throw new ContractError("already_paid", "This rental already has a payout", 409);
    }
    if (!twice && entries.some((e) => !e.voidedAt && sameInvoice(e, entry))) throw new ContractError("same_invoice", "This invoice is already here", 409);
    return [...entries, { ...entry, at: new Date(nowMs).toISOString(), by }];
  });

export const voidEntry = (store, id, { by, nowMs }) =>
  update(store, (entries) => {
    const entry = entries.find((e) => e.id === String(id ?? ""));
    if (!entry) throw new ContractError("not_found", "No such entry", 404);
    if (entry.voidedAt) return entries;
    return entries.map((e) => (e === entry ? { ...e, voidedAt: new Date(nowMs).toISOString(), voidedBy: by } : e));
  });

// ── invoices and terms ──────────────────────────────────────────────────────

const FILE_ID = /^[0-9a-f]{64}\.(pdf|jpg)$/;
const MAX_FILE = 3_000_000; // Vercel takes 4.5 MB of body, base64 adds a third

/** A photo or a PDF as a data URL. Its name is the hash of its bytes, so the same file is the same name. */
export function cleanFile(dataUrl) {
  const m = /^data:(image\/jpeg|application\/pdf);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl ?? ""));
  const bytes = m && Buffer.from(m[2], "base64");
  const pdf = m?.[1] === "application/pdf";
  if (!bytes || !(pdf ? bytes.subarray(0, 5).toString("latin1") === "%PDF-" : bytes[0] === 0xff && bytes[1] === 0xd8)) throw new ContractError("bad_file", "Only a photo or a PDF");
  if (bytes.length > MAX_FILE) throw new ContractError("big_file", "The file is too big", 413);
  return { id: `${createHash("sha256").update(bytes).digest("hex")}.${pdf ? "pdf" : "jpg"}`, bytes, type: m[1] };
}
export const fileType = (id) => (typeof id !== "string" || !FILE_ID.test(id) ? null : id.endsWith(".pdf") ? "application/pdf" : "image/jpeg");

const numberIn = (value, min, max) => {
  const n = typeof value === "number" ? value : NaN;
  if (!(n >= min && n <= max)) throw new ContractError("bad_terms", "Check the numbers");
  return Math.round(n * 100) / 100;
};

/** New terms count from their day on and replace any later ones; what came before keeps its own. */
export function cleanSettings(body, saved, nowMs) {
  const name = (v) => {
    const s = String(v ?? "").trim().slice(0, 40);
    if (!s) throw new ContractError("bad_terms", "Both names are needed");
    return s;
  };
  const startDate = cleanDate(body.startDate, nowMs);
  const from = saved ? cleanDate(body.from, nowMs) : startDate;
  const vehicles = {};
  for (const { id } of VEHICLES) {
    const v = body.vehicles?.[id] || {};
    vehicles[id] = { incomeA: numberIn(v.incomeA, 0, 100), expenseA: numberIn(v.expenseA, 0, 100), cleaning: numberIn(v.cleaning, 0, 1000) };
  }
  return {
    startDate,
    names: { a: name(body.names?.a), b: name(body.names?.b) },
    opening: { a: numberIn(body.opening?.a, -1e7, 1e7), b: numberIn(body.opening?.b, -1e7, 1e7) },
    terms: [...(saved?.terms || []).filter((t) => t.from < from), { from, sharedA: numberIn(body.sharedA, 0, 100), vehicles }],
    noCleaning: saved?.noCleaning || [],
  };
}

/** Fees of card payments not asked for before; a failed one is left out and asked for next time. */
export async function feesOf(store, bookings, feeOf) {
  const fees = await store.readFees();
  const missing = [...new Set(bookings.flatMap((b) => paymentsOf(b).map((p) => p.paymentIntentId)))].filter((id) => id && !(id in fees));
  if (!missing.length || !feeOf) return fees;
  const got = await Promise.all(missing.slice(0, 40).map((id) => feeOf(id).catch(() => null)));
  let fresh = false;
  got.forEach((fee, i) => {
    if (!Number.isFinite(fee)) return;
    fees[missing[i]] = fee;
    fresh = true;
  });
  if (fresh) await store.writeFees(fees).catch((err) => console.error("fees not saved:", err.message));
  return fees;
}

// ── the money ───────────────────────────────────────────────────────────────

const METHOD = { cash: "Наличные", card: "Карта на месте", transfer: "Перевод", bizum: "Bizum" };

/** Card payments, refunds and money marked by hand of one site booking. */
function bookingMoves(b, fees) {
  const made = isoDay(b.createdAt) || b.startDate;
  const changeDay = (id) => isoDay((b.changes || []).find((c) => c.id === id)?.at);
  const paid = paymentsOf(b);
  // Very old bookings have no payment id, only the amount.
  const payments = paid.length ? paid : [{ amount: amountPaidOf(b) }];
  const moves = [
    ...payments.map((p, i) => ({
      kind: "in",
      what: i > 0 ? "доплата" : b.prepaymentOption === "full" ? "полная оплата" : "задаток",
      via: "Карта, сайт",
      date: isoDay(p.at) || changeDay(p.changeId) || made,
      amount: p.amount,
      ...(p.paymentIntentId in fees ? { fee: fees[p.paymentIntentId] } : p.paymentIntentId ? { noFee: true } : {}),
    })),
    ...(b.refunds || []).map((r) => ({ kind: "refund", what: "возврат", via: "Карта, сайт", date: changeDay(r.changeId) || isoDay(b.updatedAt) || made, amount: -r.amount })),
    ...(b.received || [])
      .filter((r) => !r.voidedAt)
      .map((r) => ({ kind: "in", what: "остаток", via: METHOD[r.method] || "Другое", date: isoDay(r.at) || made, amount: r.amount })),
  ];
  const card = moves.filter((m) => m.via === "Карта, сайт").reduce((s, m) => s + cents(m.amount), 0);
  if (b.status === "cancelled" && b.refundAmount > 0) {
    moves.push({ kind: "refund", what: "возврат, бронь отменена", via: "Карта, сайт", date: isoDay(b.cancelledAt) || made, amount: -b.refundAmount });
  }
  const net = moves.map((m) => (m.fee ? { ...m, amount: (cents(m.amount) - cents(m.fee)) / 100 } : m));
  return { moves: net.filter((m) => cents(m.amount) !== 0), adds: card === cents(amountPaidOf(b)) };
}

/**
 * Every movement (newest first), the Yescapa rentals whose payout is not typed in yet,
 * and what to check by eye: bookings whose payments do not add up to what they say was
 * paid, and site contracts whose booking is not found, contracts without an amount.
 */
export function financeView({ bookings, contracts, entries, nowMs, fees = {}, settings = null }) {
  const today = madridDay(nowMs);
  const rows = [];
  const mismatch = [];
  for (const b of bookings) {
    const name = [b.guestFirstName, b.guestLastName].filter(Boolean).join(" ");
    if (isTest(name)) continue;
    const { moves, adds } = bookingMoves(b, fees);
    if (!adds) mismatch.push(b.bookingRef || b.id);
    const orderKey = contractOfBooking(b, contracts)?.id || `b:${b.id}`;
    moves.forEach((m, i) => rows.push({ id: `${b.id}:${i}`, name, vehicleId: vehicleOf(b), orderKey, rentalKey: b.id, ...(b.status === "cancelled" ? { cancelled: true } : {}), ...m }));
  }
  const live = entries.filter((e) => !e.voidedAt);
  const waiting = [];
  for (const c of contracts) {
    if (c.status === "cancelled" || c.startDate > today || isTest(c.guestName)) continue;
    const row = { name: c.guestName || "", vehicleId: vehicleOf(c), orderKey: c.id };
    if (c.source === "yescapa") {
      if (!live.some((e) => e.kind === "payout" && e.contractId === c.id)) {
        waiting.push({ ...row, contractId: c.id, startDate: c.startDate, endDate: c.endDate });
      }
    } else if (bookingOfContract(c, bookings)) {
      continue; // counted by the booking
    } else if (c.source === "web") {
      mismatch.push(c.number || c.guestName || c.id); // its payments are nowhere to be found
    } else if (c.status === "signed" && c.priceTotal == null) {
      mismatch.push(c.number || c.guestName || c.id);
    } else if (c.status === "signed" && c.priceTotal > 0) {
      rows.push({ ...row, id: `c:${c.id}`, rentalKey: c.id, kind: "in", what: "сумма заказа", via: "Другое", date: c.startDate, amount: c.priceTotal });
    }
  }
  for (const e of entries) {
    const payout = e.kind === "payout";
    const income = e.kind !== "expense";
    rows.push({
      id: e.id,
      kind: income ? "in" : "expense",
      name: e.text,
      what: payout ? "выплата" : "",
      via: payout ? "Yescapa" : income ? "Приход" : "Расход",
      vehicleId: e.vehicleId,
      orderKey: payout && contracts.some((c) => c.id === e.contractId) ? e.contractId : null,
      date: e.date,
      amount: income ? e.amount : -e.amount,
      entryId: e.id,
      ...(payout ? { rentalKey: e.contractId } : {}),
      ...Object.fromEntries(["owner", "type", "from", "to", "fileId", "invoiceNo"].filter((k) => e[k]).map((k) => [k, e[k]])),
      ...(e.voidedAt ? { voided: true } : {}),
    });
  }
  rows.sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1));
  waiting.sort((a, b) => (a.startDate < b.startDate ? -1 : 1));
  return { rows, waiting, mismatch, ...(settings ? { settings, shares: sharesOf(rows, settings) } : {}) };
}
