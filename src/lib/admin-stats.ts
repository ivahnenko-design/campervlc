// Pure logic of the "Статистика" screen: nights, money per night, sources, free gaps.
// No "@/" imports and no React, so `node --test` can open this file directly.
import { getMinNights, parseIsoDate } from "../../shared/pricing.js";
import type { Move } from "./admin-finance.ts";
import { addDays, takenTo, type Order, type OrderBooking, type OrderRow } from "./admin-orders.ts";

export interface StatOrder extends Order {
  row: (OrderRow & { createdAt?: number | string | null }) | null;
  booking: (OrderBooking & { createdAt?: string | null; language?: string }) | null;
}
export interface Closed {
  vehicleId: string;
  startDate: string;
  /** Closed too: both days are included. */
  endDate: string;
}
export interface Input {
  orders: StatOrder[];
  blocks: Closed[];
  /** Movements of "Финансы"; null when they could not be loaded. */
  moves: Move[] | null;
  /** Yescapa bookings from the mail that wait for a check; camper null = not recognised. */
  pending?: { vehicleId: string | null; start: string; end: string }[];
  vehicleIds: string[];
  /** "2027" or "2027-08". */
  period: string;
  today: string;
}
export interface Source {
  source: string;
  rentals: number;
  nights: number;
  money: number;
  perNight: number | null;
}
export interface Stats {
  /** First day counted when the campers' history begins inside the period. */
  since: string | null;
  nights: number;
  available: number;
  closed: number;
  pct: number | null;
  money: number;
  perNight: number | null;
  /** By source: rentals that began, but their money is not known or not all of it came. */
  unpaid: Record<string, number>;
  rentals: number;
  avgNights: number | null;
  cancelled: number;
  sources: Source[];
  lead: { long: number; middle: number; short: number };
  languages: [string, number][];
  extras: [string, number][];
}

const DAY_MS = 86_400_000;
const utc = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const between = (a: string, b: string) => Math.round((utc(b) - utc(a)) / DAY_MS);
const max = (a: string, b: string) => (a > b ? a : b);
const min = (a: string, b: string) => (a < b ? a : b);
const isTest = (name: string) => /\bTEST\b/i.test(name);
const cents = (euros: number) => Math.round(euros * 100);

/** First day of the period and the day after its last one. */
export function periodRange(period: string): [string, string] {
  if (period.length === 4) return [`${period}-01-01`, `${Number(period) + 1}-01-01`];
  const [y, m] = period.split("-").map(Number);
  return [`${period}-01`, new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10)];
}

export function shiftPeriod(period: string, by: number): string {
  if (period.length === 4) return String(Number(period) + by);
  const [y, m] = period.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
}

/** Nights of a rental inside [from, to): the day of the return is not a night. */
const nightsIn = (o: { start: string; end: string }, from: string, to: string) =>
  Math.max(0, between(max(o.start, from), min(o.end, to)));

const isRental = (o: StatOrder) => !o.cancelled && !isTest(o.name) && o.end > o.start;

/** Every day a camper is taken: rentals with their return day, and days closed by hand. */
function takenDays(orders: StatOrder[], blocks: Closed[], vehicleId: string): Set<string> {
  const days = new Set<string>();
  const add = (from: string, to: string) => {
    for (let d = from; d <= to; d = addDays(d, 1)) days.add(d);
  };
  for (const o of orders) if (!o.cancelled && o.vehicleId === vehicleId) add(o.start, takenTo(o));
  for (const b of blocks) if (b.vehicleId === vehicleId) add(b.startDate, b.endDate);
  return days;
}

const refOf = (o: StatOrder) => o.booking?.bookingRef || o.row?.bookingRef || "";
/** The same rental written twice: one camper and one booking number, or one guest and start. */
function sameOrder(a: StatOrder, b: StatOrder): boolean {
  if (a.vehicleId !== b.vehicleId) return false;
  if (refOf(a) && refOf(a) === refOf(b)) return true;
  return a.start === b.start && a.name.trim().toLowerCase() === b.name.trim().toLowerCase();
}

/** Money of a rental in euros, and whether all of it is there. */
function moneyOf(
  o: StatOrder,
  moves: Move[],
  orders: StatOrder[],
): { money: number; full: boolean } {
  // A contract made anew: the payout may be written on the cancelled one.
  const old = orders.filter((x) => x.cancelled && sameOrder(x, o));
  const keys = [o, ...old].flatMap((x) => [x.row?.id, x.booking?.id]).filter(Boolean);
  const own = moves.filter(
    // What was kept from a cancelled booking is not the price of the new one.
    (m) =>
      m.kind !== "expense" &&
      !m.voided &&
      !(m.cancelled && o.booking) &&
      m.rentalKey &&
      keys.includes(m.rentalKey),
  );
  const money = own.reduce((s, m) => s + cents(m.amount), 0) / 100;
  return { money, full: money > 0 && !(o.booking && o.booking.remainingAmount > 0) };
}

/** Cancelled orders of the period; one that was made again, or is listed twice, counts once. */
function cancelledOf(orders: StatOrder[], from: string, to: string): number {
  const gone = orders.filter((o) => o.cancelled && !isTest(o.name));
  return gone.filter(
    (o, i) =>
      o.start >= from &&
      o.start < to &&
      !orders.some((x) => isRental(x) && sameOrder(x, o)) &&
      !gone.slice(0, i).some((x) => sameOrder(x, o)),
  ).length;
}

const madridDay = (at: number | string) =>
  new Date(at).toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });

const ranked = (keys: string[]): [string, number][] => {
  const n = new Map<string, number>();
  for (const k of keys) n.set(k, (n.get(k) || 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
};

export function statsOf({ orders, blocks, moves, vehicleIds, period, today }: Input): Stats {
  const [from, to] = periodRange(period);
  const mine = orders.filter((o) => vehicleIds.includes(o.vehicleId));
  // Two live contracts of one booking are one rental: the one that holds the booking stays.
  const rentals = mine
    .filter(isRental)
    .sort((a, b) => Number(!!b.booking) - Number(!!a.booking))
    .filter(
      (o, i, all) =>
        !refOf(o) ||
        !all
          .slice(0, i)
          .some((x) => sameOrder(x, o) && refOf(x) === refOf(o) && x.start === o.start),
    );

  // Nights per camper as sets of dates: two orders on one night are still one night.
  let nights = 0;
  let available = 0;
  let closed = 0;
  let since: string | null = null;
  for (const id of vehicleIds) {
    const own = rentals.filter((o) => o.vehicleId === id);
    // Before its first rental in the admin nothing is known about a camper.
    const first = own.reduce<string>((m, o) => (!m || o.start < m ? o.start : m), "");
    if (!first || first >= to) continue;
    const begin = max(first, from);
    if (begin > from) since = since ? min(since, begin) : begin;
    const busy = new Set<string>();
    for (const o of own)
      for (let d = max(o.start, begin); d < o.end && d < to; d = addDays(d, 1)) busy.add(d);
    const shut = new Set<string>();
    for (const b of blocks)
      if (b.vehicleId === id)
        for (let d = max(b.startDate, begin); d <= b.endDate && d < to; d = addDays(d, 1))
          if (!busy.has(d)) shut.add(d);
    nights += busy.size;
    closed += shut.size;
    available += between(begin, to) - shut.size;
  }

  const sources = new Map<string, Source & { fullMoney: number; fullNights: number }>();
  const unpaid: Record<string, number> = {};
  for (const o of rentals) {
    const n = nightsIn(o, from, to);
    if (!n) continue;
    const s = sources.get(o.source) || {
      source: o.source,
      rentals: 0,
      nights: 0,
      money: 0,
      perNight: null,
      fullMoney: 0,
      fullNights: 0,
    };
    sources.set(o.source, s);
    s.nights += n;
    if (o.start >= from) s.rentals += 1;
    if (!moves) continue;
    const { money, full } = moneyOf(o, moves, mine);
    const part = (money * n) / between(o.start, o.end);
    s.money += part;
    if (full) {
      s.fullMoney += part;
      s.fullNights += n;
    } else if (o.start <= today) unpaid[o.source] = (unpaid[o.source] || 0) + 1;
  }
  const list = [...sources.values()].sort((a, b) => b.nights - a.nights);
  const sum = (pick: (s: (typeof list)[number]) => number) => list.reduce((n, s) => n + pick(s), 0);
  const rate = (money: number, n: number) => (n ? money / n : null);

  const began = rentals.filter((o) => o.start >= from && o.start < to);
  const lead = { long: 0, middle: 0, short: 0 };
  for (const o of began) {
    const made = o.booking?.createdAt || (o.source === "yescapa" ? o.row?.createdAt : null);
    if (!made) continue;
    const days = between(madridDay(made), o.start);
    if (days < 0) continue; // typed in after the rental began
    lead[days >= 30 ? "long" : days >= 7 ? "middle" : "short"] += 1;
  }

  return {
    since,
    nights,
    available,
    closed,
    pct: available ? Math.round((nights / available) * 100) : null,
    money: sum((s) => s.money),
    perNight: rate(
      sum((s) => s.fullMoney),
      sum((s) => s.fullNights),
    ),
    unpaid,
    rentals: began.length,
    avgNights: rate(
      began.reduce((n, o) => n + between(o.start, o.end), 0),
      began.length,
    ),
    cancelled: cancelledOf(mine, from, to),
    sources: list.map(({ fullMoney, fullNights, ...s }) => ({
      ...s,
      perNight: rate(fullMoney, fullNights),
    })),
    lead,
    languages: ranked(began.flatMap((o) => o.row?.language || o.booking?.language || [])),
    extras: ranked(
      began
        .flatMap((o) => o.booking?.extraIds || o.row?.extras || [])
        .filter((id) => id !== "cleaning_fee"),
    ),
  };
}

export interface Gap {
  vehicleId: string;
  from: string;
  to: string;
  nights: number;
  /** Long enough for the shortest stay the site sells. */
  sells: boolean;
}

const LOOK_AHEAD = 60;

/** Free gaps of a month from tomorrow on, with their real ends, also outside the month. */
export function gapsOf({ orders, blocks, pending = [], vehicleIds, period, today }: Input): Gap[] {
  const [first, to] = periodRange(period);
  const begin = max(first, addDays(today, 1));
  const gaps: Gap[] = [];
  for (const vehicleId of vehicleIds) {
    const waiting = pending
      .filter((p) => !p.vehicleId || p.vehicleId === vehicleId)
      .map((p) => ({ vehicleId, startDate: p.start, endDate: p.end }));
    const taken = takenDays(orders, [...blocks, ...waiting], vehicleId);
    let d = begin;
    while (d < to) {
      if (taken.has(d)) {
        d = addDays(d, 1);
        continue;
      }
      let a = d;
      while (a > addDays(today, 1) && between(a, d) < LOOK_AHEAD && !taken.has(addDays(a, -1)))
        a = addDays(a, -1);
      let b = d;
      while (between(d, b) < LOOK_AHEAD && !taken.has(addDays(b, 1))) b = addDays(b, 1);
      const nights = between(a, b);
      let sells = false;
      for (let s = a; s < b && !sells; s = addDays(s, 1))
        sells = getMinNights(parseIsoDate(s)!) <= between(s, b);
      gaps.push({ vehicleId, from: a, to: b, nights, sells });
      d = addDays(b, 1);
    }
  }
  return gaps.sort((x, y) => (x.from < y.from ? -1 : x.from > y.from ? 1 : 0));
}

/** 1 ночь, 2 ночи, 5 ночей. */
export function count(n: number, one: string, few: string, many: string): string {
  const d = n % 100;
  const u = n % 10;
  return `${n} ${d > 10 && d < 20 ? many : u === 1 ? one : u >= 2 && u <= 4 ? few : many}`;
}
