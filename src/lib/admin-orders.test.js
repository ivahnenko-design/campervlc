import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addDays,
  agendaOf,
  buildOrders,
  camperNow,
  contractFor,
  filterOrders,
  handovers,
  pickupNote,
  tasksOf,
  timeline,
  toCsv,
} from "./admin-orders.ts";

// All names and addresses are made up.
const TODAY = "2027-05-10";
const day = (n) => addDays(TODAY, n);

const row = (over = {}) => ({
  id: "c1",
  vehicleId: "van-a",
  status: "pending",
  guestName: "Test Guest",
  email: "guest@example.com",
  phone: "",
  source: "yescapa",
  bookingRef: "",
  startDate: day(3),
  endDate: day(6),
  pickupTime: "10:00",
  returnTime: "18:00",
  priceTotal: 500,
  language: "es",
  ...over,
});

const booking = (over = {}) => ({
  id: "k1",
  vehicleId: "van-a",
  bookingRef: "CR-1",
  status: "confirmed",
  startDate: day(3),
  endDate: day(6),
  pickupTime: "11:00",
  returnTime: null,
  totalWithIva: 900,
  depositAmount: 300,
  remainingAmount: 600,
  guestName: "Web Guest",
  guestEmail: "Web@Example.com",
  guestPhone: "+34 600 000 000",
  extraIds: [],
  ...over,
});

const build = (rows = [], bookings = [], actaStatus = {}) =>
  buildOrders({ rows, bookings, actaStatus, today: TODAY });

/** Tasks of one contract starting and ending `from`/`to` days from today. */
const rowTasks = (status, from, to, acta = {}) =>
  tasksOf(
    build([row({ status, startDate: day(from), endDate: day(to) })], [], acta),
    [],
    TODAY,
  ).map((t) => [t.action, t.urgency, t.button]);

test("addDays crosses New Year and both Spanish clock changes", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2027-01-01", -1), "2026-12-31");
  assert.equal(addDays("2027-03-27", 1), "2027-03-28");
  assert.equal(addDays("2027-03-28", 1), "2027-03-29");
  assert.equal(addDays("2027-10-31", 1), "2027-11-01");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
});

test("contractFor: same camper, then ref or e-mail with start date; cancelled never", () => {
  const b = booking();
  const byRef = row({ id: "ref", bookingRef: "CR-1", startDate: day(9) });
  const byMail = row({ id: "mail", email: "web@example.com" });
  assert.equal(contractFor([byRef], b)?.id, "ref");
  assert.equal(contractFor([byMail], b)?.id, "mail");
  assert.equal(contractFor([{ ...byRef, vehicleId: "van-b" }], b), undefined);
  assert.equal(contractFor([{ ...byRef, status: "cancelled" }], b), undefined);
  assert.equal(contractFor([{ ...byMail, startDate: day(4) }], b), undefined);
  // An empty ref must not match contracts that also have none.
  assert.equal(contractFor([row()], booking({ bookingRef: "" })), undefined);
});

test("buildOrders joins a contract with its booking and lists it once", () => {
  const [o, ...rest] = build(
    [row({ bookingRef: "CR-1", source: "web", pickupTime: "", returnTime: "" })],
    [booking()],
  );
  assert.equal(rest.length, 0);
  assert.equal(o.key, "c1");
  assert.equal(o.booking.id, "k1");
  assert.equal(o.source, "web");
  assert.equal(o.total, 500);
  assert.equal(o.remaining, 600);
  assert.equal(o.pickupTime, "11:00");
  assert.equal(o.returnTime, "");
});

test("buildOrders: booking without a contract, live and cancelled", () => {
  const [live, gone] = build([], [booking(), booking({ id: "k2", status: "cancelled" })]);
  assert.equal(live.key, "b:k1");
  assert.equal(live.row, null);
  assert.equal(live.badge, "Нет договора");
  assert.equal(live.tone, "todo");
  assert.equal(live.hint, "Бронь сайта CR-1 · создать договор");
  assert.equal(live.todo, true);
  assert.equal(live.total, 900);
  assert.equal(live.returnTime, "");
  assert.ok(live.search.includes("web@example.com"));
  assert.equal(gone.cancelled, true);
  assert.equal(gone.todo, false);
  assert.equal(gone.badge, "Отменена");
  assert.equal(gone.tone, "muted");
});

test("buildOrders: badges, hints and todo per status", () => {
  const one = (status, from, to, acta) =>
    build([row({ status, startDate: day(from), endDate: day(to) })], [], acta)[0];
  const pick = (o) => [o.badge, o.hint, o.tone, o.todo];
  assert.deepEqual(pick(one("pending", 1, 3)), [
    "Не оформлен",
    "Ждём данные от клиента",
    "todo",
    false,
  ]);
  assert.deepEqual(pick(one("pending", 0, 3)), [
    "Не оформлен",
    "Нужно оформить договор",
    "todo",
    true,
  ]);
  assert.deepEqual(pick(one("signed", -3, 1)), ["Подписан", "Договор подписан", "ok", false]);
  assert.deepEqual(pick(one("signed", -3, 0)), ["Подписан", "Нужно оформить возврат", "ok", true]);
  const done = one("signed", -3, 0, { "c1-checkout": "signed" });
  assert.deepEqual(pick(done), ["Завершён", "Возврат оформлен", "muted", false]);
  assert.equal(done.returned, true);
  assert.equal(one("signed", -3, 0, { "c1-checkout": "draft" }).returned, false);
  assert.deepEqual(pick(one("cancelled", 0, 3)), ["Отменён", "", "muted", false]);
  for (const status of ["submitted", "verified", "guest_signed"]) {
    assert.ok(!one(status, 0, 1).hint.includes("—"));
    assert.equal(one(status, 0, 1).tone, "wait");
  }
});

test("tasks: guest_signed and verified while the rental has not ended", () => {
  assert.deepEqual(rowTasks("guest_signed", 20, 25), [["sign", "now", "Подписать"]]);
  assert.deepEqual(rowTasks("guest_signed", -3, 0), [["sign", "now", "Подписать"]]);
  assert.deepEqual(rowTasks("guest_signed", -3, -1), []);
  assert.deepEqual(rowTasks("verified", 8, 9), [["resume", "now", "Продолжить выдачу"]]);
  assert.deepEqual(rowTasks("verified", -3, 0), [["resume", "now", "Продолжить выдачу"]]);
  assert.deepEqual(rowTasks("verified", -3, -1), []);
});

test("tasks: pickup inside the rental, reminder 1..7 days before", () => {
  const pickup = [["pickup", "now", "Оформить выдачу"]];
  const remind = [["remind", "soon", "Напомнить"]];
  for (const status of ["pending", "submitted"]) {
    assert.deepEqual(rowTasks(status, 0, 3), pickup);
    assert.deepEqual(rowTasks(status, -3, 0), pickup);
    assert.deepEqual(rowTasks(status, -3, -1), []);
  }
  assert.deepEqual(rowTasks("pending", 1, 3), remind);
  assert.deepEqual(rowTasks("pending", 7, 9), remind);
  assert.deepEqual(rowTasks("pending", 8, 9), []);
  assert.deepEqual(rowTasks("submitted", 1, 3), []);
});

test("tasks: missing return for 14 days, not after, not when returned", () => {
  const ret = [["return", "now", "Оформить возврат"]];
  assert.deepEqual(rowTasks("signed", -3, 1), []);
  assert.deepEqual(rowTasks("signed", -3, 0), ret);
  assert.deepEqual(rowTasks("signed", -20, -14), ret);
  assert.deepEqual(rowTasks("signed", -20, -15), []);
  assert.deepEqual(rowTasks("signed", -3, 0, { "c1-checkout": "signed" }), []);
  assert.deepEqual(rowTasks("signed", -3, 0, { "c1-checkout": "draft" }), ret);
});

test("tasks: site booking without a contract", () => {
  const of = (from, to, over) =>
    tasksOf(
      build([], [booking({ startDate: day(from), endDate: day(to), ...over })]),
      [],
      TODAY,
    ).map((t) => [t.action, t.urgency]);
  assert.deepEqual(of(-2, 0), [["contract", "now"]]);
  assert.deepEqual(of(0, 2), [["contract", "now"]]);
  assert.deepEqual(of(7, 9), [["contract", "now"]]);
  assert.deepEqual(of(8, 9), [["contract", "soon"]]);
  assert.deepEqual(of(-3, -1), []);
  assert.deepEqual(of(1, 2, { status: "cancelled" }), []);
});

test("tasks: cancelled contracts never; e-mail imports; order now, soon, date", () => {
  assert.deepEqual(rowTasks("cancelled", 0, 3), []);
  const orders = build([
    row({ id: "soon", startDate: day(2), endDate: day(4) }),
    row({ id: "late", status: "verified", startDate: day(5), endDate: day(6) }),
    row({ id: "early", status: "verified", startDate: day(-1), endDate: day(6) }),
  ]);
  const tasks = tasksOf(
    orders,
    [
      { id: "i1", parsed: { startDate: day(40) } },
      { id: "i2", parsed: { guestName: "Mail Guest", startDate: day(1) }, vehicleId: "van-b" },
    ],
    TODAY,
  );
  assert.deepEqual(
    tasks.map((t) => t.orderKey ?? t.importId),
    ["early", "i2", "late", "soon", "i1"],
  );
  const mail = tasks[1];
  assert.equal(mail.action, "import");
  assert.equal(mail.urgency, "now");
  assert.equal(mail.button, "Проверить");
  assert.equal(mail.vehicleId, "van-b");
  assert.ok(mail.title.startsWith("Mail Guest"));
  assert.equal(new Set(tasks.map((t) => t.id)).size, tasks.length);
});

const listed = () =>
  build(
    [
      row({ id: "far", startDate: day(30), endDate: day(32), bookingRef: "REF-9" }),
      row({ id: "near", startDate: day(1), endDate: day(2), source: "other", vehicleId: "van-b" }),
      row({ id: "now", status: "signed", startDate: day(0), endDate: day(2) }),
      row({ id: "ends", status: "signed", startDate: day(-4), endDate: day(0) }),
      row({ id: "old", status: "signed", startDate: day(-40), endDate: day(-38) }),
      row({ id: "older", status: "signed", startDate: day(-60), endDate: day(-58) }),
      row({ id: "x1", status: "cancelled", startDate: day(-9), endDate: day(-8) }),
      row({ id: "x2", status: "cancelled", startDate: day(9), endDate: day(10) }),
    ],
    [],
    { "older-checkout": "signed" },
  );

const keys = (over) =>
  filterOrders(listed(), { q: "", when: "future", vehicleId: "", source: "", ...over }, TODAY).map(
    (o) => o.key,
  );

test("filters: periods and their order", () => {
  assert.deepEqual(keys({}), ["near", "far"]);
  assert.deepEqual(keys({ when: "current" }), ["ends", "now"]);
  assert.deepEqual(keys({ when: "past" }), ["old", "older"]);
  assert.deepEqual(keys({ when: "cancelled" }), ["x2", "x1"]);
  assert.deepEqual(keys({ when: "todo" }), ["old", "ends", "near"]); // near: remind, pickup tomorrow
});

test("filters: camper, source and search", () => {
  assert.deepEqual(keys({ vehicleId: "van-b" }), ["near"]);
  assert.deepEqual(keys({ source: "other" }), ["near"]);
  assert.deepEqual(keys({ source: "yescapa" }), ["far"]);
  assert.deepEqual(keys({ q: "  ref-9 " }), ["far"]);
  assert.deepEqual(keys({ q: "nobody" }), []);
});

test("handovers: on the same day and time the return comes first", () => {
  const orders = build([
    row({ id: "next", startDate: day(2), endDate: day(4), pickupTime: "10:00" }),
    row({ id: "prev", startDate: day(-1), endDate: day(2), returnTime: "10:00" }),
  ]);
  assert.deepEqual(
    handovers(orders, TODAY, 2).map((h) => [h.order.key, h.kind]),
    [
      ["prev", "Возврат"],
      ["next", "Выдача"],
    ],
  );
});

test("handovers: 14 days, both ends, money only at pickup", () => {
  const orders = build(
    [
      row({ id: "edge", startDate: day(14), endDate: day(15) }),
      row({ id: "out", startDate: day(15), endDate: day(16) }),
      row({ id: "back", startDate: day(-3), endDate: day(0), returnTime: "10:00" }),
      row({ id: "gone", status: "cancelled", startDate: day(1), endDate: day(2) }),
    ],
    [booking({ startDate: day(0), endDate: day(14), pickupTime: "10:00" })],
  );
  assert.deepEqual(
    handovers(orders, TODAY).map((h) => [h.order.key, h.kind, h.date, h.time, h.remaining]),
    [
      ["back", "Возврат", day(0), "10:00", null],
      ["b:k1", "Выдача", day(0), "10:00", 600],
      ["b:k1", "Возврат", day(14), "", null],
      ["edge", "Выдача", day(14), "10:00", null],
    ],
  );
  assert.equal(handovers(orders, TODAY, 0).length, 2);
});

const bars = (rows, blocks = [], start = TODAY, days = 7) =>
  timeline({ orders: build(rows), blocks, vehicleId: "van-a", start, days });
const block = (id, from, to, vehicleId = "van-a") => ({
  id,
  vehicleId,
  startDate: from,
  endDate: to,
});

test("timeline: return day included, clipped at both edges, outside skipped", () => {
  const { bars: b } = bars([
    row({ id: "exact", startDate: day(0), endDate: day(6) }),
    row({ id: "whole", startDate: day(-2), endDate: day(10) }),
    row({ id: "first", startDate: day(-3), endDate: day(0) }),
    row({ id: "last", startDate: day(6), endDate: day(8) }),
    row({ id: "before", startDate: day(-3), endDate: day(-1) }),
    row({ id: "after", startDate: day(7), endDate: day(9) }),
    row({ id: "gone", status: "cancelled", startDate: day(1), endDate: day(2) }),
    row({ id: "other", vehicleId: "van-b", startDate: day(1), endDate: day(2) }),
  ]);
  const got = Object.fromEntries(
    b.map((x) => [x.key, [x.from, x.to, x.clippedStart, x.clippedEnd]]),
  );
  assert.deepEqual(got, {
    exact: [0, 6, false, false],
    whole: [0, 6, true, true],
    first: [0, 0, true, false],
    last: [6, 6, false, true],
  });
});

test("timeline: return and pickup on one day take two lanes, the next day reuses one", () => {
  const { bars: b, lanes } = bars([
    row({ id: "a", startDate: day(0), endDate: day(2) }),
    row({ id: "b", startDate: day(2), endDate: day(4) }),
    row({ id: "c", startDate: day(3), endDate: day(5) }),
  ]);
  assert.equal(lanes, 2);
  assert.deepEqual(
    b.map((x) => [x.key, x.lane]),
    [
      ["a", 0],
      ["b", 1],
      ["c", 0],
    ],
  );
});

test("timeline: closed dates of this camper, empty camper, New Year", () => {
  const closed = bars([], [block("1", day(1), day(1)), block("2", day(1), day(3), "van-b")]);
  assert.deepEqual(closed.bars, [
    {
      key: "block:1",
      label: "Закрыто",
      tone: "closed",
      orderKey: null,
      from: 1,
      to: 1,
      clippedStart: false,
      clippedEnd: false,
      lane: 0,
    },
  ]);
  assert.deepEqual(bars([]), { bars: [], lanes: 1 });
  const [ny] = bars([], [block("3", "2026-12-31", "2027-01-02")], "2026-12-28", 42).bars;
  assert.deepEqual([ny.from, ny.to], [3, 5]);
});

const name = (id) => (id === "van-a" ? "Camper A" : "Camper B");
const csvLines = (orders) => toCsv(orders, name).slice(1).split("\r\n");

test("CSV: BOM, columns, semicolons, CRLF", () => {
  const orders = build(
    [row({ number: "7", startDate: "2026-12-30", endDate: "2027-01-02", priceTotal: 499.5 })],
    [booking()],
  );
  const csv = toCsv(orders, name);
  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.ok(csv.endsWith("\r\n"));
  const [head, first, second] = csvLines(orders);
  assert.equal(
    head,
    '"Номер";"Клиент";"Телефон";"Почта";"Выдача";"Время";"Возврат";"Время";"Ночей";"Автодом";"Источник";"Сумма";"Осталось взять";"Состояние";"Номер брони"',
  );
  assert.equal(
    first,
    '"7";"Test Guest";"";"guest@example.com";"2026-12-30";"10:00";"2027-01-02";"18:00";"3";"Camper A";"Yescapa";"499,5";"";"Не оформлен";""',
  );
  assert.ok(second.includes(`"'+34 600 000 000"`));
  assert.ok(second.endsWith('"900";"600";"Нет договора";"CR-1"'));
});

test("CSV: formulas are defused, quotes doubled, semicolons stay inside the cell", () => {
  for (const start of ["=", "+", "-", "@", "\t", "\r"]) {
    const csv = toCsv(build([row({ guestName: `${start}cmd` })]), name);
    assert.ok(csv.includes(`"'${start}cmd"`), JSON.stringify(start));
  }
  const csv = toCsv(build([row({ guestName: 'Ann "A"; B', priceTotal: -5 })]), name);
  assert.ok(csv.includes('"Ann ""A""; B"'));
  assert.ok(csv.includes('"-5"'), "a number is not a formula");
});

test("filterOrders: every order with a task on the today screen is under 'todo'", () => {
  const today = "2026-12-22";
  const make = (id, status, startDate, endDate) => ({
    id,
    status,
    startDate,
    endDate,
    vehicleId: "vlc-yearling",
    guestName: id,
    email: `${id}@example.com`,
    phone: "",
    source: "web",
    bookingRef: id,
    pickupTime: "",
    returnTime: "",
    priceTotal: null,
    language: "es",
  });
  const rows = [
    make("sign", "guest_signed", "2026-12-29", "2027-01-03"),
    make("resume", "verified", "2026-12-24", "2026-12-28"),
    make("remind", "pending", "2026-12-29", "2027-01-05"),
    make("later", "pending", "2026-12-30", "2027-01-05"),
    make("signed", "signed", "2026-12-24", "2026-12-28"),
  ];
  const orders = buildOrders({ rows, bookings: [], actaStatus: {}, today });
  const found = filterOrders(orders, { q: "", when: "todo", vehicleId: "", source: "" }, today).map(
    (o) => o.key,
  );
  assert.deepEqual([...found].sort(), ["remind", "resume", "sign"]);
});

test("remaining: nothing is owed on a cancelled booking or a finished rental", () => {
  const [cancelled] = build([], [booking({ status: "cancelled" })]);
  assert.equal(cancelled.remaining, null);
  const contract = row({
    status: "signed",
    bookingRef: "CR-1",
    startDate: day(-6),
    endDate: day(-2),
  });
  const [done] = build([contract], [booking()], { "c1-checkout": "signed" });
  assert.equal(done.remaining, null);
  const [open] = build([contract], [booking()]);
  assert.equal(open.remaining, 600);
});

test("buildOrders: a cancelled booking is not tied to a live contract", () => {
  const list = build(
    [row({ bookingRef: "CR-1", priceTotal: null })],
    [booking({ status: "cancelled" })],
  );
  assert.equal(list[0].booking, null);
  assert.equal(list[0].total, null);
});

test("buildOrders: the guest cancelled on the site, the contract is still there", () => {
  const c = row({ source: "web", bookingRef: "CR-1", status: "submitted", startDate: TODAY });
  const off = booking({ status: "cancelled", startDate: TODAY });
  const [o, ...rest] = build([c], [off]);
  assert.equal(rest.length, 0);
  assert.deepEqual([o.cancelled, o.todo, o.given, o.remaining, o.badge], [true, false, false, null, "Бронь отменена"]);
  assert.deepEqual(tasksOf([o], [], TODAY), []);
  // Signed and begun by date, but never handed over: cancelled too.
  assert.deepEqual(build([{ ...c, status: "signed" }], [off]).map((x) => [x.cancelled, x.given]), [[true, false]]);
  // The camper is with the guest: the rental goes on.
  assert.equal(build([{ ...c, status: "signed" }], [off], { "c1-checkin": "signed" })[0].cancelled, false);
  // Booked again under the same number, another camper, other dates, no number.
  assert.equal(build([c], [off, booking({ id: "k2", startDate: TODAY })])[0].cancelled, false);
  assert.equal(build([c], [{ ...off, vehicleId: "van-b" }])[0].cancelled, false);
  assert.equal(build([c], [{ ...off, startDate: day(1) }])[0].cancelled, false);
  assert.equal(build([{ ...c, bookingRef: "" }], [{ ...off, bookingRef: "" }])[0].cancelled, false);
});

test("buildOrders: without a contract price the total comes from the booking", () => {
  const [o] = build([row({ bookingRef: "CR-1", priceTotal: null })], [booking()]);
  assert.equal(o.total, 900);
});

test("filters: 'all' covers every period and cancelled orders, newest first", () => {
  assert.deepEqual(keys({ when: "all" }), [
    "far",
    "x2",
    "near",
    "now",
    "ends",
    "x1",
    "old",
    "older",
  ]);
});

test("camperNow: at home, with the guest, late, not handed over, closed", () => {
  const at = (rows, { acta = {}, blocks = [], incomplete = false, bookings = [] } = {}) => {
    const c = camperNow({
      orders: build(rows, bookings, acta),
      blocks,
      vehicleId: "van-a",
      today: TODAY,
      incomplete,
    });
    return [c.state, c.order?.key || null, c.next?.key || null];
  };
  const r = (id, status, from, to, over = {}) =>
    row({ id, status, startDate: day(from), endDate: day(to), ...over });
  assert.deepEqual(at([]), ["home", null, null]);
  assert.deepEqual(at([], { incomplete: true }), ["unknown", null, null]);
  assert.deepEqual(at([r("x", "signed", -1, 2, { vehicleId: "van-b" })]), ["home", null, null]);
  assert.deepEqual(at([r("x", "cancelled", -1, 2)]), ["home", null, null]);
  // signed at the pickup: from that moment the camper is with the guest
  assert.deepEqual(at([r("x", "pending", 0, 2)]), ["home", null, "x"]);
  assert.deepEqual(at([r("x", "signed", 0, 2)]), ["out", "x", null]);
  assert.deepEqual(at([r("x", "signed", -3, 0)]), ["out", "x", null]);
  assert.deepEqual(at([r("x", "signed", -3, 0)], { acta: { "x-checkout": "signed" } }), [
    "home",
    null,
    null,
  ]);
  // the owner's case: an old return without a report, the next guest in two days
  const old = r("old", "signed", -20, -14);
  assert.deepEqual(at([old, r("n", "pending", 2, 5)]), ["late", "old", "n"]);
  assert.deepEqual(at([old, r("n", "signed", -1, 5)]), ["out", "n", null]);
  assert.deepEqual(at([r("x", "signed", -20, -15)]), ["home", null, null]);
  assert.deepEqual(at([r("x", "submitted", -1, 2)]), ["waiting", "x", null]);
  assert.deepEqual(at([], { bookings: [booking({ startDate: day(-1) })] }), [
    "waiting",
    "b:k1",
    null,
  ]);
  assert.deepEqual(at([], { bookings: [booking({ startDate: day(-3), endDate: day(-1) })] }), [
    "home",
    null,
    null,
  ]);
  assert.deepEqual(at([r("x", "submitted", -3, -1)]), ["home", null, null]);
  // begun, never signed by the company, the last day is over
  assert.deepEqual(at([r("x", "guest_signed", -3, -1)]), ["waiting", "x", null]);
  assert.deepEqual(at([r("x", "verified", -20, -15)]), ["home", null, null]);
  // handed over the evening before; signed in advance without the pickup report
  assert.deepEqual(at([r("x", "signed", 1, 3)], { acta: { "x-checkin": "signed" } }), [
    "out",
    "x",
    null,
  ]);
  assert.deepEqual(at([r("x", "signed", 1, 3)], { acta: { "x-checkin": "draft" } }), [
    "home",
    null,
    "x",
  ]);
  // out now, the next guest is known too
  assert.deepEqual(at([r("x", "signed", -1, 2), r("n", "pending", 4, 6)]), ["out", "x", "n"]);
  // returned: neither out nor next
  assert.deepEqual(at([r("x", "signed", 0, 3)], { acta: { "x-checkout": "signed" } }), [
    "home",
    null,
    null,
  ]);
  assert.deepEqual(at([r("x", "pending", 1, 3)], { acta: { "x-checkout": "signed" } }), [
    "home",
    null,
    null,
  ]);
  // reports did not load: a missing return is not a fact
  assert.deepEqual(at([old], { incomplete: true }), ["unknown", "old", null]);
  const blocks = [{ vehicleId: "van-a", startDate: day(-1), endDate: day(1) }];
  assert.deepEqual(at([r("n", "pending", 3, 5)], { blocks }), ["closed", null, "n"]);
  assert.deepEqual(at([], { blocks: [{ ...blocks[0], vehicleId: "van-b" }] }), [
    "home",
    null,
    null,
  ]);
});

test("agendaOf: every thing once", () => {
  const agenda = (rows, bookings = [], imports = [], acta = {}) => {
    const orders = build(rows, bookings, acta);
    const a = agendaOf(orders, tasksOf(orders, imports, TODAY), TODAY);
    return {
      now: a.now.map((t) => t.id),
      days: a.days.map((d) => [d.handover.kind, d.handover.order.key, d.task?.action || null]),
      later: a.later.map((t) => t.id),
    };
  };
  const r = (id, status, from, to) => row({ id, status, startDate: day(from), endDate: day(to) });
  // today's pickup is urgent, so only its return is in the days; the reminder sits on its own line
  assert.deepEqual(agenda([r("a", "pending", 0, 3), r("b", "pending", 5, 8)]), {
    now: ["pickup:a"],
    days: [
      ["Возврат", "a", null],
      ["Выдача", "b", "remind"],
      ["Возврат", "b", null],
    ],
    later: [],
  });
  // handed over today: nothing to give; returned today: nothing to take
  assert.deepEqual(agenda([r("a", "signed", 0, 3)]).days, [["Возврат", "a", null]]);
  assert.deepEqual(agenda([r("a", "signed", -3, 0)]), { now: ["return:a"], days: [], later: [] });
  assert.deepEqual(agenda([r("a", "signed", -3, 0)], [], [], { "a-checkout": "signed" }).days, []);
  // a signature needed for a later date does not hide that date
  assert.deepEqual(agenda([r("a", "guest_signed", 4, 6)]).days[0], ["Выдача", "a", null]);
  // no line in these days: a mail import and a booking far ahead
  assert.deepEqual(
    agenda(
      [],
      [booking({ startDate: day(30), endDate: day(33) })],
      [{ id: "m", parsed: { startDate: day(40) } }],
    ).later,
    ["contract:b:k1", "import:m"],
  );
});

test("agendaOf: unchecked mail bookings and a camper given in advance", () => {
  const agenda = (rows, startDate, acta = {}) => {
    const orders = build(rows, [], acta);
    const imports = startDate === null ? [] : [{ id: "m", parsed: { startDate } }];
    return agendaOf(orders, tasksOf(orders, imports, TODAY), TODAY);
  };
  // no other line shows it: urgent when the date is close, past or missing
  for (const startDate of [day(0), day(7), day(-1), undefined])
    assert.deepEqual(
      agenda([], startDate).now.map((x) => x.id),
      ["import:m"],
    );
  assert.deepEqual(
    agenda([], day(8)).later.map((x) => x.id),
    ["import:m"],
  );
  const given = agenda([row({ status: "signed", startDate: day(1), endDate: day(3) })], null, {
    "c1-checkin": "signed",
  });
  assert.deepEqual(
    given.days.map((d) => d.handover.kind),
    ["Возврат"],
  );
});

test("pickupNote: what is missing is marked", () => {
  const ok = (status) => pickupNote(build([row({ status })])[0]).ok;
  assert.deepEqual(["pending", "submitted", "verified", "guest_signed", "signed"].map(ok), [
    false,
    true,
    true,
    false,
    true,
  ]);
  assert.equal(pickupNote(build([], [booking()])[0]).ok, false);
});
