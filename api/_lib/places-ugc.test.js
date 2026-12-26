// Places and reviews added by guests on /mapa (stage В): nothing is public before the owner approves.
import { test } from "node:test";
import assert from "node:assert/strict";
import { SESSION_COOKIE, newSession, sealValue, userIdFor } from "./auth.js";
import { createContractHandlers } from "./contract-handlers.js";
import { createMemoryContractStore } from "./contracts.js";
import { createMemoryUgcStore, createPlacesUgc } from "./places-ugc.js";
import { createPlacesHandler } from "./places-ugc-handlers.js";

const SECRET = "session-secret";
const ENV = { ADMIN_EMAILS: "boss@example.com", MANAGER_EMAILS: "partner@example.com:alc-partner" };
const T0 = Date.parse("2026-12-25T10:00:00Z");
const DAY = 24 * 3_600_000;
const PLACE = "area-bellus";

const cookieFor = (email, name = "") =>
  `${SESSION_COOKIE}=${encodeURIComponent(sealValue(newSession({ id: userIdFor(email), email, name }, T0), SECRET))}`;
const as = (email, name) => ({ cookie: cookieFor(email, name), "content-type": "application/json" });
const GUEST = as("anna@example.com", "Anna Petrova");
const OTHER = as("bob@example.com", "Bob");

function res() {
  const r = { code: 0, body: null, headers: {} };
  r.status = (c) => ((r.code = c), r);
  r.json = (b) => ((r.body = b), r);
  r.send = (b) => ((r.body = b), r);
  r.setHeader = (k, v) => (r.headers[k] = v);
  return r;
}

function setup({ store = createMemoryUgcStore() } = {}) {
  let clock = T0;
  const ugc = createPlacesUgc({ store, knownIds: new Set([PLACE]), now: () => clock });
  const guest = createPlacesHandler({ ugc, secret: SECRET, now: () => clock });
  const { admin } = createContractHandlers({
    store: createMemoryContractStore([]),
    provider: { name: "own", invite: async () => {} },
    placesUgc: ugc,
    adminToken: "tok",
    sessionSecret: SECRET,
    env: ENV,
    secret: "otp",
    now: () => clock,
  });
  const run = async (handler, req) => {
    const r = res();
    await handler(req, r);
    return r;
  };
  const get = (action, headers = {}) => run(guest, { method: "GET", headers, query: { scope: "places", action } });
  const post = (action, body, headers = GUEST) => run(guest, { method: "POST", headers, query: { scope: "places", action }, body });
  const pub = async () => (await get("public")).body;
  const queue = (email = "boss@example.com") => run(admin, { method: "GET", headers: as(email), query: { view: "places-ugc" } });
  const act = (body, email = "boss@example.com") => run(admin, { method: "POST", headers: as(email), query: {}, body });
  const decide = (item, decision = "approve", userId = userIdFor("anna@example.com")) =>
    act({ action: "ugc_decide", userId, id: item.id, decision });
  return { store, ugc, get, post, pub, queue, act, decide, tick: (ms) => (clock += ms) };
}

const review = (over = {}) => ({ placeId: PLACE, lang: "es", rating: 5, text: "Agua limpia y sitio tranquilo.", ...over });
const newPlace = (over = {}) => ({ lang: "ru", lat: 39.1, lon: -0.5, kind: "area", name: "Новая стоянка", town: "Xàtiva", water: true, grey: null, black: false, electricity: null, overnight: "yes", fee: "free", price: null, text: "Тихо", ...over });

test("a review is hidden until the owner approves it, then shown with first name and date, no email", async () => {
  const s = setup();
  const sent = await s.post("review", review());
  assert.equal(sent.code, 200, JSON.stringify(sent.body));
  assert.equal(sent.body.item.status, "pending");
  assert.equal(sent.body.item.createdAt, "2026-12-25T10:00:00.000Z");
  assert.equal((await s.get("mine", GUEST)).body.items[0].updatedAt, "2026-12-25T10:00:00.000Z");
  assert.deepEqual(await s.pub(), { updatedAt: null, places: [], reviews: {}, checks: {} });
  const q = await s.queue();
  assert.equal(q.code, 200);
  assert.equal(q.body.pending.length, 1);
  assert.equal(q.body.pending[0].userId, userIdFor("anna@example.com"));
  assert.equal((await s.decide(sent.body.item)).code, 200);
  const p = await s.pub();
  assert.deepEqual(p.reviews[PLACE], [{ id: sent.body.item.id, name: "Anna", rating: 5, text: "Agua limpia y sitio tranquilo.", lang: "es", date: "2026-12-25T10:00:00.000Z" }]);
  assert.ok(!JSON.stringify(p).includes("@"), "no email in the public file");
  assert.ok(!JSON.stringify(p).includes(userIdFor("anna@example.com")), "no user id in the public file");
  const after = await s.queue();
  assert.equal(after.body.pending.length, 0);
  assert.equal(after.body.decided[0].status, "approved");
});

test("checks and new places: approved ones are public; reviews can go to an approved guest place", async () => {
  const s = setup();
  const check = (await s.post("check", { placeId: "osm-n123", lang: "en", water: true, grey: false, black: null, overnight: true, fee: "paid", price: 12 })).body.item;
  const place = (await s.post("place", newPlace())).body.item;
  assert.equal(place.placeId, `g-${place.id}`);
  assert.equal((await s.post("review", review({ placeId: place.placeId }))).code, 400, "not approved yet");
  await s.decide(check);
  await s.decide(place);
  const p = await s.pub();
  assert.deepEqual(p.checks["osm-n123"], { date: "2026-12-25T10:00:00.000Z", name: "Anna", water: true, grey: false, black: null, overnight: true, fee: "paid", price: 12 });
  assert.equal(p.places.length, 1);
  assert.equal(p.places[0].id, place.placeId);
  assert.equal(p.places[0].placeName, "Новая стоянка");
  assert.equal(p.places[0].name, undefined);
  assert.equal(p.places[0].author, "Anna");
  const on = await s.post("review", review({ placeId: place.placeId }), OTHER);
  assert.equal(on.code, 200);
  await s.decide(on.body.item, "approve", userIdFor("bob@example.com"));
  assert.equal((await s.pub()).reviews[place.placeId].length, 1);
  // Without the place its reviews have nowhere to show.
  await s.decide(place, "delete");
  assert.deepEqual((await s.pub()).places, []);
  assert.deepEqual((await s.pub()).reviews, {});
});

test("a repeated review replaces the earlier one and waits for approval again", async () => {
  const s = setup();
  const first = (await s.post("review", review())).body.item;
  await s.decide(first);
  const second = (await s.post("review", review({ rating: 2, text: "Cerrado" }))).body.item;
  assert.equal(second.status, "pending");
  assert.deepEqual((await s.pub()).reviews, {});
  const mine = await s.get("mine", GUEST);
  assert.deepEqual(mine.body.items.map((i) => i.data.text), ["Cerrado"]);
  // An approval of the text the owner saw before does not let the new one through.
  assert.equal((await s.decide(first)).code, 404);
  assert.deepEqual((await s.pub()).reviews, {});
});

test("an empty name stays empty; a check and a review of one place live side by side", async () => {
  const s = setup();
  const h = as("anna@example.com", "");
  const a = (await s.post("review", review({ text: "" }), h)).body.item;
  const b = (await s.post("check", { placeId: PLACE, lang: "es" }, h)).body.item;
  assert.equal(a.name, "");
  assert.equal((await s.get("mine", h)).body.items.length, 2);
  assert.equal(b.data.water, null);
});

test("the 11th submission within 24 hours is refused; replacements count, deleting does not reset", async () => {
  const s = setup();
  for (let i = 0; i < 10; i += 1) assert.equal((await s.post("review", review({ text: `n ${i}` }))).code, 200, String(i));
  const over = await s.post("review", review());
  assert.equal(over.code, 429);
  assert.equal(over.body.code, "too_many");
  await s.post("delete-all", {});
  assert.equal((await s.post("review", review())).code, 429);
  s.tick(DAY + 1);
  assert.equal((await s.post("review", review())).code, 200);
});

test("links, domains and emails are refused; ordinary text passes", async () => {
  const s = setup();
  for (const text of ["mira http://spam.example", "www.spam.org", "visit cheap-camper.com now", "ЗАХОДИ НА SITE.RU", "сайт.рф", "write me at a.b@mail.xyz", "look at park4night.com/x"]) {
    const r = await s.post("review", review({ text }));
    assert.equal(r.code, 400, text);
    assert.equal(r.body.code, "links_not_allowed", text);
  }
  assert.equal((await s.post("place", newPlace({ name: "spam.es" }))).body.code, "links_not_allowed");
  assert.equal((await s.post("place", newPlace({ town: "spam.es" }))).body.code, "links_not_allowed");
  for (const text of ["Muy bien.De noche tranquilo", "Cost 3.50 eur, height 2.9m.", "Calle S.L., km 4.5"]) {
    assert.equal((await s.post("review", review({ text }))).code, 200, text);
  }
});

test("bad input is refused and does not count", async () => {
  const s = setup();
  const bad = [
    ["review", review({ rating: 0 })],
    ["review", review({ rating: 4.5 })],
    ["review", review({ text: "x".repeat(1001) })],
    ["review", review({ lang: "fr" })],
    ["review", review({ placeId: "nowhere" })],
    ["review", review({ placeId: "g-nope" })],
    ["check", { placeId: PLACE, lang: "es", water: "yes" }],
    ["check", { placeId: PLACE, lang: "es", price: -1 }],
    ["place", newPlace({ lat: 48.85, lon: 2.35 })],
    ["place", newPlace({ kind: "hotel" })],
    ["place", newPlace({ name: " " })],
    ["place", newPlace({ overnight: "day_only" })],
    ["place", newPlace({ text: "x".repeat(501) })],
  ];
  for (const [action, body] of bad) {
    const r = await s.post(action, body);
    assert.equal(r.code, 400, `${action} ${JSON.stringify(body).slice(0, 80)}`);
    assert.equal(r.body.code, "bad_input");
  }
  assert.equal((await s.post("place", newPlace({ lat: 28.1, lon: -15.4 }))).code, 200, "Canary Islands");
  assert.equal(s.store.sentCount(userIdFor("anna@example.com")), 1);
});

test("without a session: 401; public needs none; only JSON posts", async () => {
  const s = setup();
  const anon = { "content-type": "application/json" };
  for (const action of ["review", "check", "place", "delete", "delete-all"]) {
    const r = await s.post(action, review(), anon);
    assert.equal(r.code, 401, action);
    assert.equal(r.body.code, "login_required");
  }
  assert.equal((await s.get("mine")).code, 401);
  const open = await s.get("public");
  assert.equal(open.code, 200);
  assert.equal(open.headers["Cache-Control"], "public, s-maxage=60, stale-while-revalidate=600");
  assert.equal((await s.get("mine", GUEST)).headers["Cache-Control"], "no-store");
  const form = await s.post("review", review(), { cookie: GUEST.cookie, "content-type": "application/x-www-form-urlencoded" });
  assert.equal(form.code, 415);
  assert.equal((await s.get("review", GUEST)).code, 405);
});

test("the guest deletes their own entry and all of them; public is rebuilt; others stay", async () => {
  const s = setup();
  const a = (await s.post("review", review())).body.item;
  const c = (await s.post("check", { placeId: PLACE, lang: "es", water: true })).body.item;
  const b = (await s.post("review", review(), OTHER)).body.item;
  await s.decide(a);
  await s.decide(c);
  await s.decide(b, "approve", userIdFor("bob@example.com"));
  // Another guest's id is not theirs to delete.
  assert.equal((await s.post("delete", { id: a.id }, OTHER)).code, 200);
  assert.equal((await s.pub()).reviews[PLACE].length, 2);
  assert.equal((await s.post("delete", { id: a.id })).code, 200);
  assert.deepEqual((await s.pub()).reviews[PLACE].map((r) => r.name), ["Bob"]);
  assert.equal((await s.post("delete-all", {})).code, 200);
  assert.deepEqual((await s.pub()).checks, {});
  assert.deepEqual((await s.get("mine", GUEST)).body.items, []);
  assert.equal((await s.pub()).reviews[PLACE].length, 1);
});

test("the owner rejects an approved entry and deletes everything of a guest", async () => {
  const s = setup();
  const a = (await s.post("review", review())).body.item;
  await s.decide(a);
  assert.equal((await s.decide(a, "reject")).code, 200);
  assert.deepEqual((await s.pub()).reviews, {});
  assert.equal((await s.get("mine", GUEST)).body.items[0].status, "rejected");
  await s.decide(a);
  assert.equal((await s.act({ action: "ugc_delete_user", userId: userIdFor("anna@example.com") })).code, 200);
  assert.deepEqual((await s.pub()).reviews, {});
  assert.deepEqual((await s.get("mine", GUEST)).body.items, []);
  assert.equal((await s.decide(a)).code, 404);
  assert.equal((await s.decide(a, "publish")).code, 400);
  assert.equal((await s.act({ action: "ugc_delete_user", userId: "../public" })).code, 400);
});

test("the admin lists the 50 latest decisions", async () => {
  const s = setup();
  for (let i = 0; i < 55; i += 1) {
    s.tick(DAY / 5);
    const item = (await s.post("place", newPlace({ name: `P ${i}` }))).body.item;
    await s.decide(item);
  }
  const q = await s.queue();
  assert.equal(q.body.decided.length, 50);
  assert.equal(q.body.decided[0].data.name, "P 54");
});

test("a manager gets 403 on the guest places", async () => {
  const s = setup();
  const a = (await s.post("review", review())).body.item;
  assert.equal((await s.queue("partner@example.com")).code, 403);
  for (const action of ["ugc_decide", "ugc_delete_user"]) {
    const r = await s.act({ action, userId: userIdFor("anna@example.com"), id: a.id, decision: "approve" }, "partner@example.com");
    assert.equal(r.code, 403, action);
  }
  assert.equal((await s.queue()).body.pending.length, 1);
});

test("storage failure: 503 storage_unavailable for guests and owner", async () => {
  const down = async () => {
    throw new Error("Blob is down");
  };
  const s = setup({ store: { getUser: down, saveUser: down, listUserIds: down, getPublic: down, savePublic: down } });
  for (const r of [await s.get("public"), await s.get("mine", GUEST), await s.post("review", review()), await s.post("delete-all", {}), await s.queue(), await s.act({ action: "ugc_delete_user", userId: userIdFor("anna@example.com") })]) {
    assert.equal(r.code, 503);
    assert.equal(r.body.code, "storage_unavailable");
  }
  assert.equal((await s.get("public")).headers["Cache-Control"], "no-store");
});

test("two submissions at once both count: the second write does not overwrite the first", async () => {
  const s = setup();
  const [a, b] = await Promise.all([s.post("review", review()), s.post("check", { placeId: PLACE, lang: "es" })]);
  assert.equal(a.code, 200);
  assert.equal(b.code, 200);
  assert.equal((await s.get("mine", GUEST)).body.items.length, 2);
  assert.equal(s.store.sentCount(userIdFor("anna@example.com")), 2);
});

test("the daily run deletes rejected entries 12 months after the decision, and nothing else", async () => {
  const s = setup();
  const anna = userIdFor("anna@example.com");
  const old = (await s.post("review", review())).body.item;
  const approved = (await s.post("check", { placeId: PLACE, lang: "es" })).body.item;
  const waiting = (await s.post("place", newPlace())).body.item;
  await s.decide(old, "reject");
  await s.decide(approved);
  s.tick(2 * DAY);
  const fresh = (await s.post("review", review(), OTHER)).body.item;
  await s.decide(fresh, "reject", userIdFor("bob@example.com"));
  const ids = async (id) => (await s.ugc.mine(id)).map((i) => i.id).sort();

  s.tick(Date.parse("2027-12-25T09:00:00Z") - T0 - 2 * DAY); // an hour short of 12 months
  assert.deepEqual(await s.ugc.purgeRejected(), { purged: 0, failed: 0 });
  assert.equal((await ids(anna)).length, 3);

  s.tick(2 * 3_600_000);
  assert.deepEqual(await s.ugc.purgeRejected(), { purged: 1, failed: 0 });
  assert.deepEqual(await ids(anna), [approved.id, waiting.id].sort());
  assert.deepEqual(await ids(userIdFor("bob@example.com")), [fresh.id]);
  assert.equal(s.store.sentCount(anna), 3, "the times of sending stay");
  assert.equal((await s.pub()).checks[PLACE].name, "Anna");
});

test("the purge keeps a parallel write and goes on after a broken guest file", async () => {
  const store = createMemoryUgcStore();
  const s = setup({ store });
  const anna = userIdFor("anna@example.com");
  const old = (await s.post("review", review())).body.item;
  await s.decide(old, "reject");
  s.tick(400 * DAY);
  const { getUser, saveUser, listUserIds } = store;
  let raced = false;
  store.saveUser = async (id, doc, etag) => {
    if (!raced) {
      raced = true;
      await s.ugc.submit({ userId: anna, name: "Anna" }, "check", { placeId: PLACE, lang: "es" });
    }
    return saveUser(id, doc, etag);
  };
  store.listUserIds = async () => ["broken", ...(await listUserIds())];
  store.getUser = async (id) => {
    if (id === "broken") throw new Error("not JSON");
    return getUser(id);
  };
  assert.deepEqual(await s.ugc.purgeRejected(), { purged: 1, failed: 1 });
  assert.deepEqual((await s.ugc.mine(anna)).map((i) => i.kind), ["check"]);
});
