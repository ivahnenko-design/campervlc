// «Автодом вернулся раньше»: the owner marks the real return day, the days after it become free,
// while the dates, money and contract of the booking stay as they were. All data is invented.
import { blobs, reset, response, world } from "./fixtures/fake-world.js";
import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";

const NOW = Date.parse("2026-12-27T10:00:00Z");
mock.timers.enable({ apis: ["Date"], now: NOW });

const { occupiedDaysOf } = await import("../../shared/booking-changes.js");
const { bookedDays, loadBlockedDates } = await import("./availability.js");
const { createBlobStore, createMemoryStore, StoreConflictError } = await import("./store.js");
const { createMemoryBlockStore } = await import("./blocks.js");
const { createMemoryContractStore } = await import("./contracts.js");
const { createContractHandlers } = await import("./contract-handlers.js");
const { SESSION_COOKIE, newSession, sealValue } = await import("./auth.js");
const { calendarFeedKey } = await import("./calendar-key.js");
const { default: availability } = await import("../availability.js");
const { default: checkout } = await import("../create-checkout.js");
const { default: calendar } = await import("../calendar.ics.js");
const { calculateQuote, parseIsoDate } = await import("../../shared/pricing.js");
const { buildOrders, camperNow, timeline } = await import("../../src/lib/admin-orders.ts");
const { gapsOf } = await import("../../src/lib/admin-stats.ts");

beforeEach(reset);

const BOSS = "boss@example.com";
const ENV = { ADMIN_EMAILS: BOSS, MANAGER_EMAILS: "partner@example.com:vlc-yearling" };
const SECRET = "s";
const as = (email) => ({
  "content-type": "application/json",
  cookie: `${SESSION_COOKIE}=${encodeURIComponent(sealValue(newSession({ id: "u".repeat(32), email, name: "" }, NOW - 1000), SECRET))}`,
});

const makeBooking = (o = {}) => ({
  id: "cs_1",
  bookingRef: "CVLC-TEST",
  vehicleId: "vlc-yearling",
  status: "confirmed",
  createdAt: "2026-10-01T10:00:00.000Z",
  startDate: "2026-12-24",
  endDate: "2027-01-01",
  pickupTime: "10:00",
  returnTime: "10:00",
  nights: 8,
  extraIds: [],
  prepaymentOption: "deposit",
  totalWithIva: 1000,
  depositAmount: 300,
  remainingAmount: 700,
  paymentIntentId: "pi_1",
  guestEmail: "guest@example.test",
  guestFirstName: "Test",
  guestLastName: "Guest",
  ...o,
});
const contractOf = (b, status = "signed") => ({
  id: "aaaaaaaaaaaa",
  vehicleId: b.vehicleId,
  status,
  source: "web",
  guestName: "Test Guest",
  email: b.guestEmail,
  bookingRef: b.bookingRef,
  startDate: b.startDate,
  endDate: b.endDate,
  priceTotal: b.totalWithIva,
  createdAt: 1,
  audit: [],
});

const taken = (bookings) => [...bookedDays(bookings, { vehicleId: "vlc-yearling" })].sort();
const UNTIL_27 = ["2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"];
const FREED = ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01"];

function setup({
  booking = makeBooking(),
  others = [],
  contract = "signed",
  blocks = [],
  held = [],
  yescapa = [],
  yescapaOk = true,
} = {}) {
  const store = createMemoryStore([booking, ...others]);
  const contracts = createMemoryContractStore(contract ? [contractOf(booking, contract)] : []);
  const blockStore = createMemoryBlockStore(blocks);
  const h = createContractHandlers({
    store: contracts,
    provider: { name: "own", invite: async () => {} },
    loadBasePdf: async () => new Uint8Array(),
    listBookings: () => store.listBookings(),
    bookings: store,
    blocks: blockStore,
    heldDays: async () => new Set(held),
    loadBlocked: async (args) => {
      const r = await loadBlockedDates({ ...args, loadBlocks: () => blockStore.list(), env: {} });
      for (const d of yescapa) r.dates.add(d);
      return { dates: r.dates, yescapaOk };
    },
    adminToken: "tok",
    sessionSecret: SECRET,
    env: ENV,
    secret: "otp",
    now: () => NOW,
  });
  const call = async (headers, body) => {
    const r = response();
    r.setHeader = () => {};
    await h.admin(
      { method: "POST", headers, query: {}, body: { bookingId: booking.id, ...body } },
      r,
    );
    return r;
  };
  const mark = (returnedOn, who = BOSS) => call(as(who), { action: "booking_return", returnedOn });
  const get = async () => (await store.getBooking(booking.id)).booking;
  return { store, contracts, call, mark, get };
}

test("the return day stays taken, the days after it are free", () => {
  const b = makeBooking({ returnedOn: "2026-12-27" });
  assert.deepEqual(occupiedDaysOf(b), UNTIL_27);
  assert.deepEqual(taken([b]), UNTIL_27);
  assert.deepEqual(taken([makeBooking()]), [...UNTIL_27, ...FREED]);
  // A mark outside the rental (dates moved since) is ignored: never free more than asked.
  assert.equal(occupiedDaysOf(makeBooking({ returnedOn: "2026-12-01" })).length, 9);
});

test("public calendar and payment check see the freed days", async () => {
  await createBlobStore().saveBooking(makeBooking({ returnedOn: "2026-12-27" }));
  const res = response();
  res.setHeader = () => {};
  await availability({ method: "GET", query: {} }, res);
  for (const day of UNTIL_27) assert.ok(res.body.dates.includes(day), day);
  for (const day of FREED) assert.ok(!res.body.dates.includes(day), day);

  const trip = { startDate: "2026-12-29", endDate: "2027-01-12" };
  const quote = calculateQuote({
    start: parseIsoDate(trip.startDate),
    end: parseIsoDate(trip.endDate),
    extraIds: [],
    prepaymentOption: "deposit",
    vehicleId: "vlc-yearling",
  });
  const order = {
    ...trip,
    extraIds: [],
    prepaymentOption: "deposit",
    totalWithIva: quote.finalTotalWithIva,
    acceptedTerms: true,
    portugalTrip: false,
    mountainTrip: false,
    pickupTime: "10:00",
    returnTime: "10:00",
    guest: { firstName: "Other", lastName: "Person", email: "other@example.test", adults: 2 },
  };
  const paid = response();
  paid.setHeader = () => {};
  await checkout({ method: "POST", headers: {}, body: order }, paid);
  assert.equal(paid.statusCode, 200, JSON.stringify(paid.body));

  // The same order without the mark: the days are still taken.
  reset();
  await createBlobStore().saveBooking(makeBooking());
  const refused = response();
  refused.setHeader = () => {};
  await checkout({ method: "POST", headers: {}, body: order }, refused);
  assert.equal(refused.body.code, "dates_unavailable", JSON.stringify(refused.body));
});

test("the calendar feed for Yescapa ends the day after the return", async () => {
  await createBlobStore().saveBooking(makeBooking({ returnedOn: "2026-12-27" }));
  const res = response();
  res.setHeader = () => {};
  await calendar({ method: "GET", query: { key: calendarFeedKey() } }, res);
  assert.match(res.body, /DTSTART;VALUE=DATE:20261224\r\nDTEND;VALUE=DATE:20261228/);
});

test("the owner marks the return: money, dates and contract stay", async () => {
  const s = setup();
  const before = await s.get();
  const contractBefore = await s.contracts.list();
  const res = await s.mark("2026-12-27");
  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  assert.equal(res.body.booking.returnedOn, "2026-12-27");
  const after = await s.get();
  assert.deepEqual(after, {
    ...before,
    returnedOn: "2026-12-27",
    returnedOnSetAt: new Date(NOW).toISOString(),
    returnedOnBy: BOSS,
  });
  assert.deepEqual(await s.contracts.list(), contractBefore);
  assert.deepEqual(taken([after]), UNTIL_27);
});

test("manager, guest and nobody are refused", async () => {
  const s = setup();
  assert.equal((await s.mark("2026-12-27", "partner@example.com")).statusCode, 403);
  assert.equal((await s.mark("2026-12-27", "guest@example.test")).statusCode, 401);
  assert.equal(
    (
      await s.call(
        { "content-type": "application/json" },
        { action: "booking_return", returnedOn: "2026-12-27" },
      )
    ).statusCode,
    401,
  );
  assert.equal((await s.get()).returnedOn, undefined);
});

test("future days and days outside the rental are refused", async () => {
  const s = setup();
  for (const day of [
    "2026-12-28",
    "2026-12-23",
    "2027-01-01",
    "2027-01-05",
    "27.12.2026",
    "2026-12-32",
    5,
  ]) {
    const res = await s.mark(day);
    assert.equal(res.statusCode, 400, String(day));
    assert.equal(res.body.code, "return_date");
  }
  assert.equal((await s.get()).returnedOn, undefined);
});

test("only a started, live booking with a signed contract", async () => {
  for (const [options, code] of [
    [{ contract: "guest_signed" }, "not_signed"],
    [{ contract: null }, "not_signed"],
    [{ booking: makeBooking({ status: "cancelled" }) }, "booking_cancelled"],
    [{ booking: makeBooking({ startDate: "2026-12-28", endDate: "2027-01-05" }) }, "not_started"],
  ]) {
    const res = await setup(options).mark("2026-12-27");
    assert.equal(res.body.code, code);
    assert.equal(res.statusCode, 409);
  }
});

test("a later day or removing the mark is refused when the days are taken again", async () => {
  const booking = makeBooking({ returnedOn: "2026-12-25" });
  const sources = {
    booking: {
      others: [
        makeBooking({
          id: "cs_2",
          bookingRef: "CVLC-OTHR",
          startDate: "2026-12-29",
          endDate: "2026-12-31",
        }),
      ],
    },
    block: {
      blocks: [
        { id: "b1", vehicleId: "vlc-yearling", startDate: "2026-12-29", endDate: "2026-12-29" },
      ],
    },
    hold: { held: ["2026-12-29"] },
    change: {
      others: [
        makeBooking({
          id: "cs_3",
          startDate: "2027-02-01",
          endDate: "2027-02-05",
          pendingChange: {
            expiresAt: new Date(NOW + 60_000).toISOString(),
            plan: { after: { startDate: "2026-12-29", endDate: "2026-12-31" } },
          },
        }),
      ],
    },
    yescapa: { yescapa: ["2026-12-29"] },
  };
  for (const [name, options] of Object.entries(sources)) {
    const s = setup({ booking, ...options });
    for (const day of [null, "2026-12-27"]) {
      // 27.12 adds only the 26th and 27th, which are free here.
      const res = await s.mark(day);
      if (day === null) {
        assert.equal(res.statusCode, 409, name);
        assert.equal(res.body.code, "dates_booked", name);
        assert.deepEqual(
          res.body.dates,
          name === "booking"
            ? ["2026-12-29", "2026-12-30", "2026-12-31"]
            : name === "change"
              ? ["2026-12-29", "2026-12-30", "2026-12-31"]
              : ["2026-12-29"],
          name,
        );
        assert.equal((await s.get()).returnedOn, "2026-12-25", name);
      } else assert.equal(res.statusCode, 200, name);
    }
  }
});

test("the mark can move and be removed while the days are free", async () => {
  const s = setup();
  assert.equal((await s.mark("2026-12-25")).statusCode, 200);
  assert.equal((await s.mark("2026-12-27")).statusCode, 200);
  // The admin sends "" to take the mark off; a request without the field changes nothing.
  assert.equal((await s.call(as(BOSS), { action: "booking_return" })).body.code, "return_date");
  assert.equal((await s.mark("")).statusCode, 200);
  assert.equal((await s.get()).returnedOn, null);
  assert.equal(taken([await s.get()]).length, 9);
});

test("an earlier day needs no calendar; a later one does", async () => {
  const s = setup({ booking: makeBooking({ returnedOn: "2026-12-26" }), yescapaOk: false });
  assert.equal((await s.mark("2026-12-25")).statusCode, 200);
  const res = await s.mark(null);
  assert.equal(res.statusCode, 503);
  assert.equal(res.body.code, "availability_unavailable");
});

test("days that Yescapa or a closed date still holds are named after the mark", async () => {
  const s = setup({
    yescapa: ["2026-12-26", "2026-12-28", "2026-12-30"],
    blocks: [
      { id: "b1", vehicleId: "vlc-yearling", startDate: "2027-01-01", endDate: "2027-01-03" },
    ],
  });
  const res = await s.mark("2026-12-27");
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.stillClosed, ["2026-12-28", "2026-12-30", "2027-01-01"]);
  assert.equal(res.body.calendarOk, true);
  assert.equal((await s.get()).returnedOn, "2026-12-27");

  assert.deepEqual((await setup().mark("2026-12-27")).body.stillClosed, []);
  const blind = await setup({ yescapaOk: false }).mark("2026-12-27");
  assert.equal(blind.statusCode, 200);
  assert.equal(blind.body.calendarOk, false);
});

test("a signed contract without the booking number counts, as in the admin", async () => {
  const booking = makeBooking({ guestEmail: "Guest@Example.test" });
  const mine = {
    ...contractOf(booking),
    id: "bbbbbbbbbbbb",
    bookingRef: "",
    email: "guest@example.test",
  };
  for (const [contract, status] of [
    [mine, 200],
    [{ ...mine, status: "guest_signed" }, 409],
    [{ ...mine, email: "other@example.test" }, 409],
    [{ ...mine, startDate: "2026-12-25" }, 409],
    [{ ...mine, vehicleId: "alc-partner" }, 409],
  ]) {
    const s = setup({ booking, contract: null });
    await s.contracts.save(contract);
    assert.equal((await s.mark("2026-12-27")).statusCode, status, JSON.stringify(contract));
  }
});

test("a booking saved in between: conflict, nothing overwritten", async () => {
  const s = setup();
  const save = s.store.saveBooking;
  s.store.saveBooking = async () => {
    throw new StoreConflictError("cs_1");
  };
  const res = await s.mark("2026-12-27");
  s.store.saveBooking = save;
  assert.equal(res.statusCode, 409);
  assert.equal(res.body.code, "conflict");
  assert.equal((await s.get()).returnedOn, undefined);
});

test("admin calendar, «today» and free gaps follow the return day", () => {
  const b = makeBooking({ returnedOn: "2026-12-26" });
  const orders = buildOrders({
    rows: [contractOf(b)],
    bookings: [b],
    actaStatus: {},
    today: "2026-12-27",
  });
  const { bars } = timeline({
    orders,
    blocks: [],
    vehicleId: "vlc-yearling",
    start: "2026-12-24",
    days: 14,
  });
  assert.equal(bars[0].to, 2);
  assert.equal(
    camperNow({ orders, blocks: [], vehicleId: "vlc-yearling", today: "2026-12-27" }).state,
    "home",
  );
  const gaps = gapsOf({
    orders,
    blocks: [],
    moves: null,
    vehicleIds: ["vlc-yearling"],
    period: "2026-12",
    today: "2026-12-27",
  });
  assert.equal(gaps[0].from, "2026-12-28");
});
