// "Финансы": money that came in and went out, built from the site bookings and the
// contracts, plus what the owner types in: expenses and payouts from Yescapa.
// Typed entries live in one JSON file; a wrong one is crossed out, never deleted.
import { amountPaidOf, paymentsOf } from "../../shared/booking-changes.js";
import { vehicleOf, getVehicle } from "../../shared/vehicles.js";
import { blobStore } from "./blob.js";
import { contractOfBooking } from "./booking-contract.js";
import { ContractError } from "./contracts.js";
import { bookingOfContract } from "./staff.js";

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
  };
}

export function createMemoryFinanceStore() {
  let saved = null;
  return {
    read: async () => ({ entries: saved ? JSON.parse(saved.json) : [], etag: saved?.etag }),
    write: async (entries, etag) => {
      if (saved?.etag !== etag) throw Object.assign(new Error("Precondition failed"), { code: "conflict" });
      saved = { json: JSON.stringify(entries), etag: `v${Number(etag?.slice(1) || 0) + 1}` };
    },
  };
}

/** Applies `change` to the latest entries; a conflicting save is read and tried again. */
async function update(store, change) {
  for (let round = 0; round < 5; round += 1) {
    const { entries, etag } = await store.read();
    const next = change(entries);
    if (next === entries) return entries;
    try {
      await store.write(next, etag);
      return next;
    } catch (err) {
      if (!isConflict(err)) throw err;
    }
  }
  throw new ContractError("conflict", "Changed meanwhile, try again", 409);
}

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
  if (body.kind !== "expense") throw new ContractError("bad_kind", "Unknown kind");
  const text = String(body.text ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
  if (!text) throw new ContractError("no_text", "What was it for?");
  const vehicleId = body.vehicleId ? String(body.vehicleId) : null;
  if (vehicleId && !getVehicle(vehicleId)) throw new ContractError("bad_vehicle", "Unknown camper");
  return { ...base, text, vehicleId };
}

const SAME = ["kind", "date", "amount", "text", "vehicleId", "contractId"];

/** The same request twice is one entry; a rental has one payout at a time. */
export const addEntry = (store, entry, { by, nowMs }) =>
  update(store, (entries) => {
    const saved = entries.find((e) => e.id === entry.id);
    if (saved) {
      if (SAME.every((k) => (saved[k] ?? null) === (entry[k] ?? null))) return entries;
      throw new ContractError("already_saved", "Already saved with other details", 409);
    }
    if (entry.kind === "payout" && entries.some((e) => e.kind === "payout" && e.contractId === entry.contractId && !e.voidedAt)) {
      throw new ContractError("already_paid", "This rental already has a payout", 409);
    }
    return [...entries, { ...entry, at: new Date(nowMs).toISOString(), by }];
  });

export const voidEntry = (store, id, { by, nowMs }) =>
  update(store, (entries) => {
    const entry = entries.find((e) => e.id === String(id ?? ""));
    if (!entry) throw new ContractError("not_found", "No such entry", 404);
    if (entry.voidedAt) return entries;
    return entries.map((e) => (e === entry ? { ...e, voidedAt: new Date(nowMs).toISOString(), voidedBy: by } : e));
  });

// ── the money ───────────────────────────────────────────────────────────────

const METHOD = { cash: "Наличные", card: "Карта на месте", transfer: "Перевод", bizum: "Bizum" };

/** Card payments, refunds and money marked by hand of one site booking. */
function bookingMoves(b) {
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
  return { moves: moves.filter((m) => cents(m.amount) !== 0), adds: card === cents(amountPaidOf(b)) };
}

/**
 * Every movement (newest first), the Yescapa rentals whose payout is not typed in yet,
 * and what to check by eye: bookings whose payments do not add up to what they say was
 * paid, and site contracts whose booking is not found, contracts without an amount.
 */
export function financeView({ bookings, contracts, entries, nowMs }) {
  const today = madridDay(nowMs);
  const rows = [];
  const mismatch = [];
  for (const b of bookings) {
    const name = [b.guestFirstName, b.guestLastName].filter(Boolean).join(" ");
    if (isTest(name)) continue;
    const { moves, adds } = bookingMoves(b);
    if (!adds) mismatch.push(b.bookingRef || b.id);
    const orderKey = contractOfBooking(b, contracts)?.id || `b:${b.id}`;
    moves.forEach((m, i) => rows.push({ id: `${b.id}:${i}`, name, vehicleId: vehicleOf(b), orderKey, ...m }));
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
      rows.push({ ...row, id: `c:${c.id}`, kind: "in", what: "сумма заказа", via: "Другое", date: c.startDate, amount: c.priceTotal });
    }
  }
  for (const e of entries) {
    const payout = e.kind === "payout";
    rows.push({
      id: e.id,
      kind: payout ? "in" : "expense",
      name: e.text,
      what: payout ? "выплата" : "",
      via: payout ? "Yescapa" : "Расход",
      vehicleId: e.vehicleId,
      orderKey: payout && contracts.some((c) => c.id === e.contractId) ? e.contractId : null,
      date: e.date,
      amount: payout ? e.amount : -e.amount,
      entryId: e.id,
      ...(e.voidedAt ? { voided: true } : {}),
    });
  }
  rows.sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1));
  waiting.sort((a, b) => (a.startDate < b.startDate ? -1 : 1));
  return { rows, waiting, mismatch };
}
