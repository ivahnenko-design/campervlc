// Pure logic of the admin screens (today, bookings, calendar): orders built from
// contracts and site bookings, the task list, filters, handovers, timeline, CSV.
// No "@/" imports and no React, so `node --test` can open this file directly.
// Dates are "YYYY-MM-DD" strings; "today" (Europe/Madrid) is always passed in.

export type Status = "pending" | "submitted" | "verified" | "guest_signed" | "signed" | "cancelled";

/** A contract as the list endpoint returns it. */
export interface OrderRow {
  id: string;
  vehicleId: string;
  status: Status;
  guestName: string;
  email: string;
  phone: string;
  source: string;
  bookingRef: string;
  number?: string;
  startDate: string;
  endDate: string;
  pickupTime: string;
  returnTime: string;
  priceTotal: number | null;
  language: string;
  extras?: string[];
}

/** A booking made on the site. */
export interface OrderBooking {
  id: string;
  vehicleId: string;
  bookingRef: string;
  status: string;
  startDate: string;
  endDate: string;
  pickupTime: string | null;
  returnTime: string | null;
  totalWithIva: number;
  depositAmount: number;
  remainingAmount: number;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  extraIds: string[];
}

export interface Order<R extends OrderRow = OrderRow, B extends OrderBooking = OrderBooking> {
  /** Contract id, or "b:<booking id>" for a booking without a contract. */
  key: string;
  row: R | null;
  booking: B | null;
  name: string;
  start: string;
  end: string;
  pickupTime: string;
  returnTime: string;
  vehicleId: string;
  /** "web" | "yescapa" | "other" */
  source: string;
  total: number | null;
  /** Left to collect; known only from a site booking. Null once cancelled or returned. */
  remaining: number | null;
  badge: string;
  tone: "todo" | "wait" | "ok" | "muted";
  hint: string;
  returned: boolean;
  todo: boolean;
  cancelled: boolean;
  search: string;
}

export type TaskAction = "sign" | "resume" | "pickup" | "return" | "remind" | "contract" | "import";

export interface Task {
  id: string;
  urgency: "now" | "soon";
  action: TaskAction;
  orderKey: string | null;
  importId: string | null;
  /** Guest name and what is wrong. */
  title: string;
  button: string;
  start: string;
  vehicleId: string | null;
}

export interface OrderFilter {
  q: string;
  when: "todo" | "future" | "current" | "past" | "cancelled" | "all";
  /** "" = all */
  vehicleId: string;
  /** "" = all */
  source: string;
}

export interface Handover {
  date: string;
  time: string;
  kind: "Выдача" | "Возврат";
  order: Order;
  /** Only on a pickup. */
  remaining: number | null;
}

export interface Bar {
  key: string;
  label: string;
  tone: Order["tone"] | "closed";
  /** Day numbers 0..days-1, both included. */
  from: number;
  to: number;
  clippedStart: boolean;
  clippedEnd: boolean;
  orderKey: string | null;
  lane: number;
}

// ── dates ───────────────────────────────────────────────────────────────────

const DAY_MS = 86_400_000;
const utc = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
/** Whole days from a to b. UTC, so clock changes never shift the count. */
const daysBetween = (a: string, b: string) => Math.round((utc(b) - utc(a)) / DAY_MS);

export function addDays(iso: string, n: number): string {
  return new Date(utc(iso) + n * DAY_MS).toISOString().slice(0, 10);
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// ── orders ──────────────────────────────────────────────────────────────────

const STATUS_LABEL: Record<Status, string> = {
  pending: "Не оформлен",
  submitted: "Данные от клиента",
  verified: "Идёт выдача",
  guest_signed: "Ждёт вашей подписи",
  signed: "Подписан",
  cancelled: "Отменён",
};

const STATUS_TONE: Record<Status, Order["tone"]> = {
  pending: "todo",
  submitted: "wait",
  verified: "wait",
  guest_signed: "wait",
  signed: "ok",
  cancelled: "muted",
};

const SOURCE_LABEL: Record<string, string> = { web: "Сайт", yescapa: "Yescapa", other: "Другое" };

/** The contract of a site booking: same camper, then same ref or same e-mail and start. */
export function contractFor<R extends OrderRow>(rows: R[], booking: OrderBooking): R | undefined {
  return rows.find(
    (r) =>
      r.status !== "cancelled" &&
      r.vehicleId === booking.vehicleId &&
      ((booking.bookingRef && r.bookingRef === booking.bookingRef) ||
        (r.email === booking.guestEmail.toLowerCase() && r.startDate === booking.startDate)),
  );
}

function hintOf(r: OrderRow, returned: boolean, today: string): string {
  switch (r.status) {
    case "signed":
      if (returned) return "Возврат оформлен";
      return r.endDate <= today ? "Нужно оформить возврат" : "Договор подписан";
    case "guest_signed":
      return "Клиент подписал: нужна ваша подпись";
    case "verified":
      return "Выдача начата: продолжить";
    case "submitted":
      return "Клиент прислал данные: оформить при выдаче";
    case "pending":
      return r.startDate <= today ? "Нужно оформить договор" : "Ждём данные от клиента";
    default:
      return "";
  }
}

const searchText = (parts: (string | undefined)[]) => parts.join(" ").toLowerCase();

/** Every contract plus every site booking that has no contract yet. */
export function buildOrders<R extends OrderRow, B extends OrderBooking>(input: {
  rows: R[];
  bookings: B[];
  /** "<contract id>-checkout" etc. */
  actaStatus: Record<string, "draft" | "signed">;
  today: string;
}): Order<R, B>[] {
  const { rows, bookings, actaStatus, today } = input;
  const list: Order<R, B>[] = [];
  for (const r of rows) {
    const b =
      bookings.find((x) => x.status !== "cancelled" && contractFor(rows, x)?.id === r.id) || null;
    const returned = actaStatus[`${r.id}-checkout`] === "signed";
    const cancelled = r.status === "cancelled";
    list.push({
      key: r.id,
      row: r,
      booking: b,
      name: r.guestName,
      start: r.startDate,
      end: r.endDate,
      pickupTime: r.pickupTime || b?.pickupTime || "",
      returnTime: r.returnTime || b?.returnTime || "",
      vehicleId: r.vehicleId,
      source: r.source === "web" || r.source === "yescapa" ? r.source : "other",
      total: r.priceTotal ?? b?.totalWithIva ?? null,
      remaining: cancelled || returned ? null : (b?.remainingAmount ?? null),
      badge: returned ? "Завершён" : STATUS_LABEL[r.status],
      tone: returned ? "muted" : STATUS_TONE[r.status],
      hint: hintOf(r, returned, today),
      returned,
      todo:
        !cancelled &&
        (r.status !== "signed" ? r.startDate <= today : !returned && r.endDate <= today),
      cancelled,
      search: searchText([r.guestName, r.email, r.bookingRef, r.phone, r.number]),
    });
  }
  for (const b of bookings) {
    if (contractFor(rows, b)) continue;
    const cancelled = b.status === "cancelled";
    list.push({
      key: `b:${b.id}`,
      row: null,
      booking: b,
      name: b.guestName || "—",
      start: b.startDate,
      end: b.endDate,
      pickupTime: b.pickupTime || "",
      returnTime: b.returnTime || "",
      vehicleId: b.vehicleId,
      source: "web",
      total: b.totalWithIva ?? null,
      remaining: cancelled ? null : (b.remainingAmount ?? null),
      badge: cancelled ? "Отменена" : "Нет договора",
      tone: cancelled ? "muted" : "todo",
      hint: `Бронь сайта ${b.bookingRef}${cancelled ? "" : " · создать договор"}`,
      returned: false,
      todo: !cancelled,
      cancelled,
      search: searchText([b.guestName, b.guestEmail, b.bookingRef, b.guestPhone]),
    });
  }
  return list;
}

// ── tasks ───────────────────────────────────────────────────────────────────

const TASK: Record<TaskAction, { button: string; what: string }> = {
  sign: { button: "Подписать", what: "клиент подписал, нужна ваша подпись" },
  resume: { button: "Продолжить выдачу", what: "выдача начата" },
  pickup: { button: "Оформить выдачу", what: "договор ещё не оформлен" },
  return: { button: "Оформить возврат", what: "возврат не оформлен" },
  remind: { button: "Напомнить", what: "ждём данные от клиента" },
  contract: { button: "Создать договор", what: "бронь сайта без договора" },
  import: { button: "Проверить", what: "новая бронь Yescapa из почты" },
};

/** How long a missing return stays on the "today" screen. */
const RETURN_DAYS = 14;
/** How far ahead a pickup counts as close. */
const SOON_DAYS = 7;

function orderAction(o: Order, today: string): [TaskAction, Task["urgency"]] | null {
  if (o.cancelled) return null;
  const startsIn = daysBetween(today, o.start);
  if (!o.row) return o.end >= today ? ["contract", startsIn <= SOON_DAYS ? "now" : "soon"] : null;
  switch (o.row.status) {
    case "guest_signed":
      return o.end >= today ? ["sign", "now"] : null;
    case "verified":
      return o.end >= today ? ["resume", "now"] : null;
    case "pending":
    case "submitted":
      if (o.start <= today) return o.end >= today ? ["pickup", "now"] : null;
      return o.row.status === "pending" && startsIn <= SOON_DAYS ? ["remind", "soon"] : null;
    case "signed":
      return !o.returned && o.end <= today && daysBetween(o.end, today) <= RETURN_DAYS
        ? ["return", "now"]
        : null;
    default:
      return null;
  }
}

/** What has to be done: "now" first, then by start date (unknown dates last). */
export function tasksOf(
  orders: Order[],
  imports: {
    id: string;
    parsed: { guestName?: string; startDate?: string };
    vehicleId?: string | null;
  }[],
  today: string,
): Task[] {
  const tasks: Task[] = [];
  for (const o of orders) {
    const found = orderAction(o, today);
    if (!found) continue;
    const [action, urgency] = found;
    tasks.push({
      id: `${action}:${o.key}`,
      urgency,
      action,
      orderKey: o.key,
      importId: null,
      title: `${o.name}: ${TASK[action].what}`,
      button: TASK[action].button,
      start: o.start,
      vehicleId: o.vehicleId,
    });
  }
  for (const d of imports) {
    tasks.push({
      id: `import:${d.id}`,
      urgency: "soon",
      action: "import",
      orderKey: null,
      importId: d.id,
      title: `${d.parsed.guestName || "Без имени"}: ${TASK.import.what}`,
      button: TASK.import.button,
      start: d.parsed.startDate || "",
      vehicleId: d.vehicleId ?? null,
    });
  }
  return tasks.sort(
    (a, b) =>
      (a.urgency === "now" ? 0 : 1) - (b.urgency === "now" ? 0 : 1) ||
      cmp(a.start || "9999", b.start || "9999"),
  );
}

// ── filters and handovers ───────────────────────────────────────────────────

function inPeriod(o: Order, when: OrderFilter["when"], today: string): boolean {
  if (when === "all") return true;
  if (when === "cancelled") return o.cancelled;
  if (o.cancelled) return false;
  // Also what the today screen lists before the pickup day (sign, resume, remind).
  if (when === "todo") return o.todo || orderAction(o, today) !== null;
  if (when === "future") return o.start > today;
  if (when === "current") return o.start <= today && o.end >= today;
  return o.end < today;
}

/** Past, cancelled and all: newest first; the rest: earliest first. */
export function filterOrders(orders: Order[], f: OrderFilter, today: string): Order[] {
  const q = f.q.trim().toLowerCase();
  const sign = ["past", "cancelled", "all"].includes(f.when) ? -1 : 1;
  return orders
    .filter(
      (o) =>
        inPeriod(o, f.when, today) &&
        (!f.vehicleId || o.vehicleId === f.vehicleId) &&
        (!f.source || o.source === f.source) &&
        (!q || o.search.includes(q)),
    )
    .sort((a, b) => sign * (cmp(a.start, b.start) || cmp(a.pickupTime, b.pickupTime)));
}

/** Pickups and returns from today to today + days, both included. */
export function handovers(orders: Order[], today: string, days = 14): Handover[] {
  const limit = addDays(today, days);
  const items: Handover[] = [];
  for (const order of orders) {
    if (order.cancelled) continue;
    if (order.start >= today && order.start <= limit) {
      items.push({
        date: order.start,
        time: order.pickupTime,
        kind: "Выдача",
        order,
        remaining: order.remaining,
      });
    }
    if (order.end >= today && order.end <= limit) {
      items.push({
        date: order.end,
        time: order.returnTime,
        kind: "Возврат",
        order,
        remaining: null,
      });
    }
  }
  // Same date and time: the return comes first, the camper has to be back.
  return items.sort((a, b) => cmp(a.date, b.date) || cmp(a.time, b.time) || cmp(a.kind, b.kind));
}

// ── timeline ────────────────────────────────────────────────────────────────

/** Bars of one camper for `days` days from `start`; overlapping bars get their own lane. */
export function timeline(input: {
  orders: Order[];
  blocks: { id: string; vehicleId: string; startDate: string; endDate: string }[];
  vehicleId: string;
  start: string;
  days: number;
}): { bars: Bar[]; lanes: number } {
  const { orders, blocks, vehicleId, start, days } = input;
  const bars: Bar[] = [];
  const add = (s: string, e: string, bar: Pick<Bar, "key" | "label" | "tone" | "orderKey">) => {
    const from = daysBetween(start, s);
    const to = daysBetween(start, e);
    if (to < 0 || from > days - 1 || to < from) return;
    bars.push({
      ...bar,
      from: Math.max(from, 0),
      to: Math.min(to, days - 1),
      clippedStart: from < 0,
      clippedEnd: to > days - 1,
      lane: 0,
    });
  };
  for (const o of orders) {
    if (o.cancelled || o.vehicleId !== vehicleId) continue;
    add(o.start, o.end, { key: o.key, label: o.name, tone: o.tone, orderKey: o.key });
  }
  for (const b of blocks) {
    if (b.vehicleId !== vehicleId) continue;
    add(b.startDate, b.endDate, {
      key: `block:${b.id}`,
      label: "Закрыто",
      tone: "closed",
      orderKey: null,
    });
  }
  bars.sort((a, b) => a.from - b.from || a.to - b.to);
  const ends: number[] = []; // last day taken in each lane
  for (const bar of bars) {
    let lane = ends.findIndex((end) => end < bar.from);
    if (lane < 0) lane = ends.length;
    bar.lane = lane;
    ends[lane] = bar.to;
  }
  // An empty camper still has one (empty) lane to draw.
  return { bars, lanes: Math.max(ends.length, 1) };
}

// ── CSV ─────────────────────────────────────────────────────────────────────

const CSV_HEAD = [
  "Номер",
  "Клиент",
  "Телефон",
  "Почта",
  "Выдача",
  "Время",
  "Возврат",
  "Время",
  "Ночей",
  "Автодом",
  "Источник",
  "Сумма",
  "Осталось взять",
  "Состояние",
  "Номер брони",
];

/** One quoted cell. Text that Excel would run as a formula gets a leading apostrophe. */
function csvCell(v: string | number | null | undefined): string {
  let s: string;
  if (typeof v === "number")
    s = String(v).replace(".", ","); // Spanish Excel: decimal comma
  else {
    s = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  }
  return `"${s.replace(/"/g, '""')}"`;
}

/** CSV for Excel: UTF-8 BOM, ";" separator, CRLF. */
export function toCsv(orders: Order[], vehicleName: (id: string) => string): string {
  const lines = orders.map((o) => [
    o.row?.number,
    o.name,
    o.row?.phone || o.booking?.guestPhone,
    o.row?.email || o.booking?.guestEmail,
    o.start,
    o.pickupTime,
    o.end,
    o.returnTime,
    daysBetween(o.start, o.end),
    vehicleName(o.vehicleId),
    SOURCE_LABEL[o.source] || o.source,
    o.total,
    o.remaining,
    o.badge,
    o.row?.bookingRef || o.booking?.bookingRef,
  ]);
  return "\uFEFF" + [CSV_HEAD, ...lines].map((l) => l.map(csvCell).join(";")).join("\r\n") + "\r\n";
}
