import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";

// The data files are imported as plain JSON (that is how vite reads them).
registerHooks({
  load(url, context, nextLoad) {
    if (!url.endsWith(".json")) return nextLoad(url, context);
    return { format: "module", source: `export default ${readFileSync(new URL(url), "utf8")}`, shortCircuit: true };
  },
});
const m = await import("./places-map.ts");
const { SERVICE_PLACES } = await import("../data/service-places.ts");

const place = (id, o = {}) => ({
  id, name: id, town: "Town", lat: 39.43, lon: -0.36, kind: "area", water: null, grey: null, black: null,
  electricity: null, overnight: null, night: null, service: null, ...o,
});
const ids = (rows) => rows.map((r) => r.p.id);
const state = (o = {}) => ({ filters: [], sights: false, osm: false, from: "valencia", q: "", place: null, r: null, v: null, ...o });

test("unknown (null) never passes a service filter", () => {
  for (const chip of m.CHIPS) assert.equal(m.passes(place("a"), chip), false, chip);
});

test("chips combine with AND", () => {
  const list = [place("both", { water: true, grey: true }), place("water", { water: true, grey: false })];
  assert.deepEqual(ids(m.select(list, state({ filters: ["water", "grey"] }))), ["both"]);
  assert.equal(m.select(list, state({ filters: ["water"] })).length, 2);
});

test("camping, electricity and free", () => {
  assert.equal(m.passes(place("a", { kind: "camping" }), "camping"), true);
  assert.equal(m.passes(place("a", { electricity: true }), "electricity"), true);
  assert.equal(m.passes(place("a", { overnight: "yes", night: 0 }), "free"), true);
  // free water at a service point
  assert.equal(m.passes(place("a", { overnight: null, service: 0 }), "free"), true);
  // the night costs money, or its price is unknown: not free, whatever the service costs
  assert.equal(m.passes(place("a", { overnight: "yes", night: 6, service: 0 }), "free"), false);
  assert.equal(m.passes(place("a", { overnight: "yes", night: null, service: 0 }), "free"), false);
});

test("night and day only exclude each other; a second tap switches off", () => {
  assert.deepEqual(m.toggleChip(["water", "night"], "day"), ["water", "day"]);
  assert.deepEqual(m.toggleChip(["day"], "night"), ["night"]);
  assert.deepEqual(m.toggleChip(["night"], "night"), []);
});

test("search by town or name ignores accents, case and word order", () => {
  const list = [place("x", { name: "Camping Coll Vert", town: "València (Pinedo)" }), place("y", { name: "Área Bellús", town: "Bellús" })];
  assert.deepEqual(ids(m.select(list, state({ q: "valencia" }))), ["x"]);
  assert.deepEqual(ids(m.select(list, state({ q: "  BELLUS area " }))), ["y"]);
  assert.deepEqual(ids(m.select(list, state({ q: "pinedo coll" }))), ["x"]);
  assert.equal(m.select(list, state({ q: "madrid" })).length, 0);
});

test("sorted by distance from the chosen origin", () => {
  const list = [place("north", { lat: 39.5, lon: -0.36 }), place("south", { lat: 38.4, lon: -0.48 })];
  assert.deepEqual(ids(m.select(list, state())), ["north", "south"]);
  assert.deepEqual(ids(m.select(list, state({ from: "alicante" }))), ["south", "north"]);
  const me = { lat: 38.41, lon: -0.48 };
  assert.deepEqual(ids(m.select(list, state(), { me })), ["south", "north"]);
  assert.ok(m.select(list, state(), { me })[0].d < 2);
  assert.deepEqual(m.ORIGINS.alicante, { lat: 38.36188, lon: -0.47378 });
  assert.deepEqual(m.ORIGINS.valencia, { lat: 39.4324, lon: -0.35992 });
});

test("saved only", () => {
  const list = [place("a"), place("b")];
  assert.deepEqual(ids(m.select(list, state(), { saved: ["b", "gone"] })), ["b"]);
  assert.equal(m.select(list, state(), { saved: [] }).length, 0);
});

test("URL state: round trip, defaults leave no parameters", () => {
  const s = state({ filters: ["water", "night"], sights: true, from: "alicante", q: "Dénia", place: "area-pego" });
  assert.deepEqual(m.decodeState(m.encodeState(s)), s);
  assert.deepEqual(m.encodeState(state()), {});
});

test("URL state: unknown and broken values are ignored", () => {
  assert.deepEqual(
    m.decodeState({ f: "water,pool,water,night,day", s: "yes", from: "madrid", q: ["x"], place: { a: 1 }, utm: "1" }),
    state({ filters: ["water", "night"] }),
  );
  // the router reads ?q=46026 and ?s=1 as numbers
  assert.deepEqual(m.decodeState({ q: 46026, s: 1 }), state({ q: "46026", sights: true }));
  assert.equal(m.decodeState({ place: "<script>" }).place, null);
});

test("URL state: o=1 switches the all-Spain layer on", () => {
  assert.equal(m.decodeState({ o: 1 }).osm, true);
  assert.equal(m.decodeState({ o: "1" }).osm, true);
  assert.equal(m.decodeState({ o: "yes" }).osm, false);
  assert.deepEqual(m.encodeState(state({ osm: true })), { o: 1 });
  assert.equal(m.decodeState({ place: "osm-w456" }).place, "osm-w456");
});

test("OpenStreetMap places join the list only when asked, or when saved", () => {
  const own = [place("a", { lat: 39.5 })];
  const osm = [place("osm-n1", { lat: 39.44, zone: undefined, water: true }), place("osm-n2", { lat: 41 })];
  assert.deepEqual(m.withOsm(own, osm, false, null), own);
  assert.equal(m.withOsm(own, osm, true, null).length, 3);
  assert.deepEqual(m.withOsm(own, osm, false, ["osm-n2", "a"]).map((p) => p.id), ["a", "osm-n2"]);
  const all = m.withOsm(own, osm, true, null);
  assert.deepEqual(ids(m.select(all, state())), ["osm-n1", "a", "osm-n2"]);
  assert.deepEqual(ids(m.select(all, state({ filters: ["water"] }))), ["osm-n1"]);
  assert.deepEqual(ids(m.select(all, state({ q: "osm-n2" }))), ["osm-n2"]);
});

test("saved list survives a closed or broken storage", () => {
  const closed = () => { throw new Error("SecurityError"); };
  assert.deepEqual(m.readSaved(closed), []);
  assert.equal(m.writeSaved(closed, ["a"]), false);
  const box = new Map();
  const ok = () => ({ getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) });
  assert.deepEqual(m.readSaved(ok), []);
  assert.equal(m.writeSaved(ok, m.toggleSaved([], "a")), true);
  assert.deepEqual(m.readSaved(ok), ["a"]);
  assert.deepEqual(m.toggleSaved(["a", "b"], "a"), ["b"]);
  for (const bad of ["{", '{"a":1}', '[1,"a",null]']) {
    box.set([...box.keys()][0], bad);
    assert.deepEqual(m.readSaved(ok), bad.startsWith("[") ? ["a"] : [], bad);
  }
});

test("areas come from the data: a base counts only with places close to it", () => {
  const near = (o, n) => Array.from({ length: n }, (_, i) => place(`p${i}`, { lat: o.lat, lon: o.lon }));
  assert.deepEqual(m.areasCovered(near(m.ORIGINS.valencia, 3)), ["valencia"]);
  assert.deepEqual(m.areasCovered([...near(m.ORIGINS.valencia, 3), ...near(m.ORIGINS.alicante, 3)]), ["valencia", "alicante"]);
  assert.deepEqual(m.areasCovered(near(m.ORIGINS.alicante, 2)), []);
});

test("sights: read from every source, one id each, a broken source is skipped", async () => {
  const src = (pois) => () => Promise.resolve({ default: { pois } });
  const castle = { k: "sight", n: "Castell de Càrcer", p: [-0.33, 39.74], u: "https://example.org" };
  const got = await m.loadSights([src([castle, { k: "area", n: "A", p: [0, 0] }]), () => Promise.reject(new Error("offline")), src([castle])]);
  assert.deepEqual(got, [{ id: "sight-castell-de-carcer", name: "Castell de Càrcer", lat: 39.74, lon: -0.33, url: "https://example.org", photo: null }]);
  const real = await m.loadSights();
  assert.ok(real.length > 10);
  assert.equal(new Set(real.map((s) => s.id)).size, real.length);
});

test("real data: every place can be shared by its id", () => {
  for (const p of SERVICE_PLACES) assert.equal(m.decodeState({ place: p.id }).place, p.id);
  assert.ok(m.areasCovered(SERVICE_PLACES).includes("valencia"));
});

test("places are split into two zones and ids do not repeat", () => {
  const zones = new Set(SERVICE_PLACES.map((p) => p.zone));
  assert.deepEqual([...zones].sort(), ["alicante", "valencia"]);
  assert.equal(SERVICE_PLACES.filter((p) => p.zone === "valencia").length, 40);
  assert.equal(SERVICE_PLACES.filter((p) => p.zone === "alicante").length, 48);
  assert.equal(new Set(SERVICE_PLACES.map((p) => p.id)).size, SERVICE_PLACES.length);
});

test("the Alicante guide says the number of places its list shows", async () => {
  const { readFileSync } = await import("node:fs");
  const n = SERVICE_PLACES.filter((p) => p.zone === "alicante").length;
  for (const l of ["es", "en", "de", "it", "nl", "pl", "fr", "ru", "uk"]) {
    const g = JSON.parse(readFileSync(new URL(`../../content/guides/${l}.json`, import.meta.url)));
    assert.match(g.guides["areas-autocaravanas-alicante"].intro, new RegExp(`\\b${n}\\b`), l);
  }
});

test("search finds a town by its Spanish, Valencian and Cyrillic names", () => {
  const n = (q) => m.select(SERVICE_PLACES, state({ q })).length;
  const calp = SERVICE_PLACES.filter((p) => p.town === "Calp").length;
  for (const q of ["calp", "calpe", "Кальпе"]) assert.equal(n(q), calp, q);
  for (const q of ["Дения", "Денія", "denia", "Villajoyosa", "Вильяхойоса", "Хавеа", "Бенидорм", "Бениса", "Montanejos", "Монтанехос"]) assert.ok(n(q) > 0, q);
  for (const q of ["Аликанте", "Аліканте", "alicante"]) assert.equal(n(q), 48, q);
  assert.equal(n("zzz"), 0);
});

test("every sight photo has a file, an author, a free licence and its Commons page", () => {
  const photos = JSON.parse(readFileSync(new URL("../data/sight-photos.json", import.meta.url), "utf8"));
  assert.ok(Object.keys(photos).length > 40);
  for (const [id, p] of Object.entries(photos)) {
    assert.ok(readFileSync(new URL(`../../public/images/sights/${id}.webp`, import.meta.url)).length > 1000, id);
    assert.match(p.lic, /^(CC0|CC BY|Public domain)/, id);
    assert.match(p.page, /^https:\/\/commons\.wikimedia\.org\//, id);
    assert.ok(p.by && p.w && p.h, id);
  }
});

test("r: only a route that has a line stays in the address", () => {
  assert.equal(m.decodeState({ r: "costa-blanca" }).r, "costa-blanca");
  assert.deepEqual(m.encodeState(state({ r: "costa-blanca" })), { r: "costa-blanca" });
  for (const r of ["festivales-2027", "nowhere", "toString", "__proto__", "", 5, ["costa-blanca"]])
    assert.equal(m.decodeState({ r }).r, null, String(r));
});

test("along a route: only its corridor, in route order, filters still apply", () => {
  const list = [place("far"), place("second", { water: true }), place("first")];
  const corridor = new Map([["second", { at: 50, off: 2 }], ["first", { at: 10, off: 8 }]]);
  const rows = m.select(list, state(), { corridor });
  assert.deepEqual(ids(rows), ["first", "second"]);
  assert.deepEqual(rows.map((x) => x.d), [8, 2]);
  assert.deepEqual(ids(m.select(list, state({ filters: ["water"] }), { corridor })), ["second"]);
});

test("route names of /mapa are the titles of the routes that have a line", async () => {
  const { ROUTE_PAGES } = await import("../data/routes-content.ts");
  const want = {};
  for (const r of ROUTE_PAGES) {
    let line = [];
    try {
      line = JSON.parse(readFileSync(new URL(`../data/route-maps/${r.slug}.json`, import.meta.url))).line;
    } catch {
      // no map file: no line
    }
    if (line.length > 1) want[r.slug] = r.heroTitle;
  }
  const names = JSON.parse(readFileSync(new URL("../data/route-names.json", import.meta.url)));
  assert.deepEqual(names, want, "regenerate src/data/route-names.json from heroTitle");
});

test("v: only a camper we rent stays in the address", () => {
  for (const v of ["vlc-yearling", "alc-partner"]) {
    assert.equal(m.decodeState({ v }).v, v);
    assert.deepEqual(m.encodeState(state({ v })), { v });
  }
  for (const v of ["knaus", "toString", "__proto__", "", 5, ["alc-partner"]])
    assert.equal(m.decodeState({ v }).v, null, String(v));
});

test("blocked: only a known limit the camper exceeds", () => {
  const big = { heightM: 3.3, lengthM: 7.48 };
  const small = { heightM: 2.84, lengthM: 6 };
  const p = (maxheight, maxlength = null) => place("a", { maxheight, maxlength });
  assert.deepEqual(m.blocked(p(3), big), { height: 3 });
  assert.equal(m.blocked(p(3), small), null);
  assert.deepEqual(m.blocked(p(2.5), small), { height: 2.5 });
  assert.deepEqual(m.blocked(p(null, 7), big), { length: 7 });
  assert.equal(m.blocked(p(null, 6), small), null);
  assert.deepEqual(m.blocked(p(2.5, 6), big), { height: 2.5, length: 6 });
  // exactly the limit passes
  assert.equal(m.blocked(p(3.3, 7.48), big), null);
  // no data: never blocked (the page says "unknown", not "fits")
  assert.equal(m.blocked(p(null, null), big), null);
  assert.equal(m.blocked(place("a"), big), null);
});

test("hiding places a camper does not fit keeps those without data", () => {
  const list = [place("low", { maxheight: 2.5 }), place("mid", { maxheight: 3 }), place("none")];
  const hide = (v) => ids(m.select(list, state(), { fits: v })).sort();
  assert.deepEqual(hide({ heightM: 3.3, lengthM: 7.48 }), ["none"]);
  assert.deepEqual(hide({ heightM: 2.84, lengthM: 6 }), ["mid", "none"]);
  assert.equal(m.select(list, state(), { fits: null }).length, 3);
});

test("metres are written the way the language does", () => {
  assert.equal(m.metres(3, "es", 1), "3,0");
  assert.equal(m.metres(3, "en", 1), "3.0");
  assert.equal(m.metres(2.85, "ru", 1), "2,85");
  for (const l of ["es", "de", "it", "nl", "pl", "fr", "ru", "uk"]) assert.equal(m.metres(7.48, l), "7,48", l);
  assert.equal(m.metres(6, "de"), "6");
});

test("unknown limits: every size without data is named, never read as fitting", () => {
  assert.equal(m.unknownLimits(place("a")), "both");
  assert.equal(m.unknownLimits(place("a", { maxheight: null, maxlength: null })), "both");
  assert.equal(m.unknownLimits(place("a", { maxheight: null, maxlength: 6 })), "height");
  assert.equal(m.unknownLimits(place("a", { maxheight: 3, maxlength: null })), "length");
  assert.equal(m.unknownLimits(place("a", { maxheight: 3, maxlength: 6 })), null);
});
