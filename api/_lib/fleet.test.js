// The camper cards edited in the admin: who may change them, what is kept, what the site gets.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SESSION_COOKIE, newSession, sealValue } from "./auth.js";
import { createMemoryContractStore } from "./contracts.js";
import { createContractHandlers } from "./contract-handlers.js";
import { changeFleet, createFleetReader, createMemoryFleetStore, createPhotoHandler, translateTexts } from "./fleet.js";
import { FLEET_LANGS, cleanFleetContent, countChanges, fillFrom, mapTexts, sameCard, textsOf, withRussian } from "../../shared/fleet-content.js";
import { cardFromCode, getter, viewFromCard, viewFromCode } from "../../src/lib/fleet-view.ts";

const SECRET = "session-secret";
const as = (email) => ({
  cookie: `${SESSION_COOKIE}=${encodeURIComponent(sealValue(newSession({ id: "u".repeat(32), email, name: "" }, 1_000), SECRET))}`,
  "content-type": "application/json",
});
const BOSS = as("boss@example.com");
const PARTNER = as("partner@example.com");

function res() {
  const r = { code: 0, body: null, headers: {} };
  r.status = (c) => ((r.code = c), r);
  r.json = (b) => ((r.body = b), r);
  r.send = (b) => ((r.body = b), r);
  r.end = () => r;
  r.setHeader = (k, v) => (r.headers[k] = v);
  return r;
}

const all = (s) => Object.fromEntries(FLEET_LANGS.map((l) => [l, l === "ru" ? s : `${s} ${l}`]));
const photo = (n, more = {}) => ({ src: `/images/gallery/${n}.jpg`, thumb: `/images/gallery/t/${n}.jpg`, w: 1000, h: 700, ...more });
const card = (more = {}) => ({
  photos: [photo("01", { place: "kitchen" }), photo("02")],
  headline: all("Заголовок"),
  engine: all("Дизель"),
  gearbox: all("Автомат"),
  water: all("100 л"),
  fridge: all("80 л"),
  beds: [all("Сзади")],
  equip: [{ icon: "solar", title: all("Панель") }, { icon: "kitchen", title: all("Кухня"), text: all("Тарелки") }],
  ...more,
});

function setup({ translate = async (texts) => texts.map(all) } = {}) {
  const fleet = createMemoryFleetStore();
  const h = createContractHandlers({
    store: createMemoryContractStore([]),
    provider: { name: "own", invite: async () => {} },
    loadBasePdf: async () => new Uint8Array(),
    adminToken: "tok",
    sessionSecret: SECRET,
    env: { ADMIN_EMAILS: "boss@example.com", MANAGER_EMAILS: "partner@example.com:alc-partner" },
    secret: "otp",
    now: () => 2_000,
    fleet,
    translate,
  });
  const call = async (headers, method, query = {}, body) => {
    const r = res();
    await h.admin({ method, headers, query, body }, r);
    return r;
  };
  const post = (body, headers = BOSS) => call(headers, "POST", {}, { vehicleId: "alc-partner", ...body });
  const view = (headers = BOSS, vehicle = "alc-partner") => call(headers, "GET", { view: "fleet", vehicle });
  return { fleet, call, post, view };
}

const jpeg = (n = 0) => `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, n, 1, 2]).toString("base64")}`;

test("cards: only the owner sees and changes them, also not the manager of that camper", async () => {
  const { post, view, call, fleet } = setup();
  const actions = [
    { action: "fleet_draft", content: card(), etag: null },
    { action: "fleet_publish", content: card(), etag: null },
    { action: "fleet_undo", etag: null },
    { action: "fleet_photo", copies: { 100: jpeg() }, w: 100, h: 100 },
    { action: "fleet_translate", texts: ["Панель"] },
  ];
  assert.equal((await view(PARTNER)).code, 403);
  assert.equal((await call({}, "GET", { view: "fleet", vehicle: "alc-partner" })).code, 401);
  for (const a of actions) {
    assert.equal((await post(a, PARTNER)).code, 403, a.action);
    assert.equal((await post(a, { "content-type": "application/json" })).code, 401, a.action);
  }
  assert.equal((await fleet.read("alc-partner")).etag, null);
});

test("cards: a draft never reaches the site; publishing does, and can be taken back and forth", async () => {
  const { post, view, fleet } = setup();
  const site = async () => createFleetReader({ store: fleet })();
  let r = await post({ action: "fleet_draft", content: card(), etag: null });
  assert.equal(r.code, 200);
  assert.deepEqual(await site(), {});

  r = await post({ action: "fleet_publish", content: card(), etag: r.body.etag });
  assert.equal(r.body.draft, null);
  assert.equal((await site())["alc-partner"].headline.ru, "Заголовок");
  assert.equal((await site())["vlc-yearling"], undefined);

  r = await post({ action: "fleet_publish", content: card({ headline: all("Второй") }), etag: r.body.etag });
  assert.equal((await site())["alc-partner"].headline.es, "Второй es");
  r = await post({ action: "fleet_undo", etag: r.body.etag });
  assert.equal((await site())["alc-partner"].headline.es, "Заголовок es");
  r = await post({ action: "fleet_undo", etag: r.body.etag });
  assert.equal((await site())["alc-partner"].headline.es, "Второй es");
  assert.equal((await view()).body.publishedAt, new Date(2_000).toISOString());
});

test("cards: taking back the very first publication returns the texts of the code", async () => {
  const { post, fleet } = setup();
  assert.equal((await post({ action: "fleet_undo", etag: null })).body.code, "nothing_before");
  let r = await post({ action: "fleet_publish", content: card(), etag: null });
  r = await post({ action: "fleet_undo", etag: r.body.etag });
  assert.equal(r.code, 200);
  assert.deepEqual(await createFleetReader({ store: fleet })(), {});
});

test("cards: a save from an old window is refused, two at once keep one", async () => {
  const { post, fleet } = setup();
  const first = await post({ action: "fleet_draft", content: card(), etag: null });
  const old = await post({ action: "fleet_draft", content: card({ headline: all("Старое окно") }), etag: null });
  assert.equal(old.code, 409);
  assert.equal(old.body.code, "changed");
  const both = await Promise.all(["А", "Б"].map((s) => post({ action: "fleet_draft", content: card({ headline: all(s) }), etag: first.body.etag })));
  assert.deepEqual(both.map((r) => r.code).sort(), [200, 409]);
  // The storage itself refuses the second write as well.
  const { record, etag } = await fleet.read("alc-partner");
  await fleet.write("alc-partner", record, etag);
  await assert.rejects(fleet.write("alc-partner", record, etag));
});

test("cards: a conflict inside the storage is told as a conflict, a failure stays a failure", async () => {
  const who = { nowMs: 1, by: "x" };
  const body = { action: "fleet_draft", vehicleId: "alc-partner", content: card(), etag: null };
  const failing = (err) => ({ ...createMemoryFleetStore(), write: async () => { throw err; } });
  await assert.rejects(changeFleet(failing(new Error("Precondition failed")), body, who), { code: "changed" });
  await assert.rejects(changeFleet(failing(new Error("This blob already exists")), body, who), { code: "changed" });
  await assert.rejects(changeFleet(failing(new Error("network")), body, who), { message: "network" });
});

test("cards: without every translation nothing is published, a draft may wait", async () => {
  const { post } = setup();
  const half = card({ headline: { ru: "Новый" } });
  assert.equal((await post({ action: "fleet_publish", content: half, etag: null })).body.code, "bad_card");
  assert.equal((await post({ action: "fleet_draft", content: half, etag: null })).code, 200);
});

test("cards: wrong content and unknown campers are refused", async () => {
  const { post, view } = setup();
  const bad = [
    card({ photos: [] }),
    card({ photos: [photo("01"), photo("01")] }),
    card({ photos: [photo("01", { place: "kitchen" }), photo("02", { place: "kitchen" })] }),
    card({ photos: [photo("01", { src: "https://evil.example/a.jpg" })] }),
    card({ photos: [photo("01", { src: "javascript:alert(1)" })] }),
    card({ photos: [photo("01", { src: "/images/../api/x.jpg" })] }),
    card({ photos: [photo("01", { thumb: "//evil.example/a.jpg" })] }),
    card({ photos: [photo("01", { w: "1000" })] }),
    card({ headline: all("я".repeat(91)) }),
    card({ engine: undefined }),
    card({ beds: [] }),
    card({ equip: [] }),
    card({ equip: Array.from({ length: 31 }, () => ({ title: all("x") })) }),
  ];
  for (const [i, content] of bad.entries()) {
    assert.equal((await post({ action: "fleet_draft", content, etag: null })).body.code, "bad_card", `#${i}`);
  }
  assert.equal((await post({ action: "fleet_draft", vehicleId: "../x", content: card(), etag: null })).body.code, "bad_vehicle");
  assert.equal((await view(BOSS, "nope")).body.code, "bad_vehicle");
});

test("cards: a translation may be longer than the Russian, up to twice", () => {
  const text = (n) => ({ ...all("x"), ru: "я".repeat(90), it: "i".repeat(n) });
  cleanFleetContent(card({ headline: text(180) }), { complete: true });
  assert.throws(() => cleanFleetContent(card({ headline: text(181) })), { field: "headline" });
  assert.throws(() => cleanFleetContent(card({ headline: { ...text(9), ru: "я".repeat(91) } })), { field: "headline" });
});

test("cards: only known fields are kept", () => {
  const c = cleanFleetContent({ ...card(), priceFrom: 1, plate: "X", equip: [{ icon: "bomb", title: all("  Две\n строки "), html: "<b>" }] });
  assert.equal("priceFrom" in c || "plate" in c, false);
  assert.deepEqual(Object.keys(c.equip[0]), ["icon", "title"]);
  assert.equal(c.equip[0].icon, "other");
  assert.equal(c.equip[0].title.ru, "Две строки");
});

test("photos: kept as JPEG copies, public by their content name only", async () => {
  const { post, fleet } = setup();
  const r = await post({ action: "fleet_photo", copies: { 480: jpeg(1), 960: jpeg(2), 1600: jpeg(3) }, w: 1600, h: 1200 });
  assert.equal(r.code, 200);
  const { photo: p } = r.body;
  assert.match(p.src, /-1600\.jpg$/);
  assert.match(p.thumb, /-480\.jpg$/);
  cleanFleetContent(card({ photos: [p] }), { complete: true });

  const get = async (id, method = "GET", store = fleet) => {
    const out = res();
    await createPhotoHandler({ store })({ method, query: { id } }, out);
    return out;
  };
  const ok = await get(new URL(p.src, "https://x.test").searchParams.get("id"));
  assert.equal(ok.code, 200);
  assert.equal(ok.headers["Content-Type"], "image/jpeg");
  assert.equal(ok.body[3], 3);
  for (const id of [undefined, "../alc-partner.json", "alc-partner.json", `${"a".repeat(64)}-480.jpg`, ["x"]]) assert.equal((await get(id)).code, 404);
  // A name that is not a photo never reaches the storage, whatever is kept there.
  const open = { getPhoto: async () => Buffer.from("secret") };
  for (const id of ["../alc-partner.json", "../../campervlc-finance/entries.json"]) assert.equal((await get(id, "GET", open)).code, 404);
  assert.equal((await get("x", "POST")).code, 405);
  const down = await get(`${"a".repeat(64)}-480.jpg`, "GET", { getPhoto: async () => { throw new Error("down"); } });
  assert.equal(down.code, 502);
  assert.equal(down.headers["Cache-Control"], undefined);
});

test("photos: anything but a JPEG of a sane size is refused", async () => {
  const { post } = setup();
  const send = async (more) => (await post({ action: "fleet_photo", copies: { 300: jpeg() }, w: 300, h: 200, ...more })).body.code;
  assert.equal(await send({ copies: { 300: `data:image/jpeg;base64,${Buffer.from("<svg>").toString("base64")}` } }), "bad_photo");
  assert.equal(await send({ copies: { 300: jpeg().replace("jpeg", "svg+xml") } }), "bad_photo");
  assert.equal(await send({ copies: null }), "bad_photo");
  assert.equal(await send({ w: 9000 }), "bad_photo");
  assert.equal(await send({ w: 1600 }), "bad_photo"); // copies missing
  const big = Buffer.alloc(2_600_000);
  big.set([0xff, 0xd8]);
  assert.equal(await send({ copies: { 300: `data:image/jpeg;base64,${big.toString("base64")}` } }), "big_photo");
});

test("site: slow or broken storage leaves the last known cards, or none", async () => {
  const store = createMemoryFleetStore();
  await changeFleet(store, { action: "fleet_publish", vehicleId: "alc-partner", content: card(), etag: null }, { nowMs: 1, by: "x" });
  let t = 0;
  let mode = "ok";
  const flaky = {
    read: async (id) => {
      if (mode === "down") throw new Error("down");
      if (mode === "slow") await new Promise((r) => setTimeout(r, 200).unref());
      return store.read(id);
    },
  };
  const read = createFleetReader({ store: flaky, waitMs: 20, now: () => t });
  assert.ok((await read())["alc-partner"]);
  for (mode of ["down", "slow"]) {
    t += 61_000;
    assert.ok((await read())["alc-partner"], mode);
    assert.deepEqual(await createFleetReader({ store: flaky, waitMs: 20 })(), {}, mode);
  }
  mode = "ok";
  const spoiled = { read: async () => ({ record: { published: { photos: [] } } }) };
  assert.deepEqual(await createFleetReader({ store: spoiled })(), {});
});

test("site: after a failure the storage is asked again only in 15 seconds", async () => {
  let t = 0;
  let asked = 0;
  const read = createFleetReader({ store: { read: async () => { asked += 1; throw new Error("down"); } }, now: () => t });
  await read();
  const once = asked;
  t = 14_999;
  await read();
  assert.equal(asked, once);
  t = 15_000;
  await read();
  assert.equal(asked, once * 2);
});

test("site: a spoiled card of one camper leaves the other one, and its own last good version", async () => {
  let t = 0;
  const kept = { "alc-partner": card(), "vlc-yearling": card() };
  const read = createFleetReader({ store: { read: async (id) => ({ record: { published: kept[id] } }) }, now: () => t });
  kept["alc-partner"] = { photos: [] };
  assert.deepEqual(Object.keys(await read()), ["vlc-yearling"]);
  kept["alc-partner"] = card();
  t += 61_000;
  await read();
  kept["alc-partner"] = { photos: [] };
  t += 61_000;
  assert.deepEqual(Object.keys(await read()).sort(), ["alc-partner", "vlc-yearling"]);
});

test("site: a card published before Polish and French stays on the site", async () => {
  const old = JSON.parse(JSON.stringify(card()), (k, v) => (k === "pl" || k === "fr" ? undefined : v));
  assert.equal(old.headline.pl, undefined);
  const read = createFleetReader({ store: { read: async () => ({ record: { published: old } }) } });
  assert.deepEqual(Object.keys(await read()).sort(), ["alc-partner", "vlc-yearling"]);
});

test("site: a publication shows after a minute, storage is asked once a minute", async () => {
  const store = createMemoryFleetStore();
  let t = 0;
  let asked = 0;
  const read = createFleetReader({ store: { read: (id) => ((asked += 1), store.read(id)) }, now: () => t });
  await read();
  const once = asked;
  await changeFleet(store, { action: "fleet_publish", vehicleId: "alc-partner", content: card(), etag: null }, { nowMs: 1, by: "x" });
  assert.deepEqual(await read(), {});
  assert.equal(asked, once);
  t = 60_000;
  assert.ok((await read())["alc-partner"]);
});

test("translation: order kept, a hole is an error, wrong requests do not reach the model", async () => {
  const answer = (items) => ({ messages: { parse: async () => ({ parsed_output: { items } }) } });
  const item = (n, s) => ({ n, ...Object.fromEntries(FLEET_LANGS.filter((l) => l !== "ru").map((l) => [l, `${s} ${l}`])) });
  const got = await translateTexts(["Один", "Два"], { client: answer([item(1, "two"), item(0, "one")]) });
  assert.equal(got[0].es, "one es");
  assert.equal(got[1].ru, "Два");
  await assert.rejects(translateTexts(["Один", "Два"], { client: answer([item(0, "one")]) }));
  await assert.rejects(translateTexts(["Один"], { client: answer([{ ...item(0, "one"), nl: " " }]) }));

  let calls = 0;
  const { post } = setup({ translate: async () => { calls += 1; throw new Error("model down"); } });
  for (const texts of [undefined, [], [""], [5], ["я".repeat(301)], Array(61).fill("x")]) {
    assert.equal((await post({ action: "fleet_translate", texts })).body.code, "bad_texts");
  }
  assert.equal(calls, 0);
  assert.equal((await post({ action: "fleet_translate", texts: ["Панель"] })).body.code, "translate_failed");
  assert.equal((await setup({ translate: null }).post({ action: "fleet_translate", texts: ["Панель"] })).body.code, "translate_off");
});

test("changes: counted as the owner sees them; new Russian drops the old translations", () => {
  const site = card();
  assert.equal(countChanges(card(), site), 0);
  // The storage may give the languages in another order.
  assert.equal(countChanges(mapTexts(card(), (t) => Object.fromEntries(Object.entries(t).reverse())), site), 0);
  assert.equal(countChanges(card({ photos: [...site.photos].reverse() }), site), 1);
  assert.equal(countChanges(card({ equip: site.equip.slice(1) }), site), 1);
  assert.equal(countChanges(card({ equip: [{ icon: "solar", title: { ru: "Панель 200" } }, site.equip[1]], beds: [all("Одна"), all("Две")] }), site), 2);
  assert.deepEqual(withRussian(site.engine, "Бензин"), { ru: "Бензин" });
  assert.equal(withRussian(site.engine, " Дизель "), site.engine);
});

test("a translation is taken only for the same Russian and only where it is missing", () => {
  const known = all("Панель");
  assert.deepEqual(fillFrom({ ru: "Панель", es: "mío" }, known), { ...known, es: "mío" });
  assert.deepEqual(fillFrom({ ru: "Другое" }, known), { ru: "Другое" });
  assert.deepEqual(fillFrom({ ru: "Другое" }, undefined), { ru: "Другое" });
});

test("same card: order of fields does not matter, texts, icons and photo places do", () => {
  const turned = mapTexts(card(), (t) => Object.fromEntries(Object.entries(t).reverse()));
  assert.equal(sameCard(card(), turned), true);
  assert.equal(sameCard(null, null), true);
  assert.equal(sameCard(card(), null), false);
  const [a, b] = card().photos;
  const [x, y] = card().equip;
  for (const other of [{ photos: [b, a] }, { photos: [{ ...a, place: "outside" }, b] }, { beds: [all("Иначе")] }, { water: { ...all("100 л"), nl: "x" } }, { equip: [x] }, { equip: [x, { ...y, text: undefined }] }, { sockets: all("12 В") }])
    assert.equal(sameCard(card(), card(other)), false, JSON.stringify(other).slice(0, 60));
});

const LANG = Object.fromEntries(FLEET_LANGS.map((l) => [l, JSON.parse(readFileSync(new URL(`../../src/i18n/translations/${l}.json`, import.meta.url), "utf8"))]));
const getFor = (lang) => (key) => {
  const v = key.split(".").reduce((o, k) => o?.[k], LANG[lang]);
  return typeof v === "string" ? v : null;
};
const CAMPERS = [undefined, "fleetAlc"].map((textKey) => ({
  textKey,
  image: "/images/main.jpg",
  photos: [photo("01"), photo("02")],
  tiles: [{ src: "/images/crop.jpg", labelKey: "kitchen", at: 1 }],
}));

test("the card built from the code is complete and draws exactly what the code draws", () => {
  for (const camper of CAMPERS) {
    const start = cleanFleetContent(cardFromCode(camper, getFor), { complete: true });
    for (const l of FLEET_LANGS) {
      const code = viewFromCode(camper, getter(camper.textKey, getFor(l)));
      assert.deepEqual(viewFromCard(camper, start, l), code, `${camper.textKey} ${l}`);
      const shown = [code.headline, code.engine, ...code.beds, ...code.equip.flatMap((e) => [e.title, e.text || "-"])];
      assert.ok(shown.every((s) => s && !/^fleet/.test(s)), `${camper.textKey} ${l}`);
    }
    assert.ok(textsOf(start).length > 10);
  }
});

test("a camper never shows the equipment, beds or sockets of the other one", () => {
  const knaus = viewFromCode(CAMPERS[1], getter("fleetAlc", getFor("ru")));
  assert.equal(knaus.sockets, null);
  assert.equal(knaus.beds.length, 2);
  assert.equal(knaus.equip.some((e) => ["welcome", "tv", "child"].includes(e.icon)), false);
});

test("pictures: the site's own crops only for the site's own photos", () => {
  const camper = CAMPERS[0];
  const swapped = card({ photos: [photo("09"), photo("01", { place: "kitchen" })] });
  const v = viewFromCard(camper, swapped, "es-ES");
  assert.equal(v.image, "/images/gallery/09.jpg");
  assert.deepEqual(v.tiles, [{ src: "/images/gallery/01.jpg", place: "kitchen", at: 1 }]);
  assert.equal(v.headline, "Заголовок es");
  assert.equal(viewFromCode(camper, getter(undefined, getFor("es"))).tiles[0].src, "/images/crop.jpg");
});
