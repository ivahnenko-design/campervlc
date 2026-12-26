import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const json = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const m = await import("./route-corridor.ts");
const { PLANS } = await import("../data/three-day-plans.ts");
const { VEHICLES } = await import("../../shared/vehicles.js");

// A straight line along the equator-like parallel 40°N: 0.1° of longitude ≈ 8.5 km.
const LINE = [[0, 40], [1, 40], [2, 40]];
const place = (id, lat, lon, o = {}) => ({ id, name: id, town: "", lat, lon, ...o });
const ids = (rows) => rows.map((r) => r.p.id);

test("distance from a point to the line: to a segment, not only to its vertices", () => {
  const mid = m.project({ lat: 40.05, lon: 0.5 }, LINE);
  assert.ok(Math.abs(mid.off - 5.56) < 0.1, String(mid.off));
  assert.ok(Math.abs(mid.at - 42.6) < 0.5, String(mid.at));
  const before = m.project({ lat: 40, lon: -0.1 }, LINE);
  assert.ok(Math.abs(before.off - 8.5) < 0.1);
  assert.equal(before.at, 0);
});

test("corridor: up to 10 km, our checked places first, then OpenStreetMap, along the route", () => {
  const checked = [place("far", 40.2, 0.5), place("c2", 40.01, 1.5), place("c1", 40.08, 0.2)];
  const osm = [place("o1", 40, 0.1)];
  const [seg] = m.alongRoute(LINE, [], checked, osm);
  assert.equal(seg.day, null);
  assert.deepEqual(ids(seg.places), ["c1", "c2", "o1"]);
  assert.deepEqual(seg.places.map((r) => r.osm), [false, false, true]);
  assert.equal(seg.nearest, null);
});

test("empty stretch: the nearest place beyond 10 km", () => {
  const [seg] = m.alongRoute(LINE, [], [place("a", 40.5, 0.5), place("b", 40.2, 0.5)], []);
  assert.deepEqual(seg.places, []);
  assert.equal(seg.nearest.p.id, "b");
  assert.ok(seg.nearest.off > 10 && seg.nearest.off < 25);
  assert.equal(m.alongRoute(LINE, [], [], [])[0].nearest, null);
});

test("days: cut at the last stop of each day; without days, one list", () => {
  const stops = [
    { p: [0, 40], t: "stop", day: 1 },
    { p: [1, 40], t: "stop", day: 1 },
    { p: [2, 40], t: "stop", day: 2 },
    { p: [0, 40], t: "end", day: 3 },
  ];
  const back = [...LINE, [1, 40], [0, 40]];
  const segs = m.alongRoute(back, stops, [place("east", 40, 1.8)], []);
  assert.deepEqual(segs.map((s) => s.day), [1, 2, 3]);
  assert.deepEqual(segs.map((s) => ids(s.places)), [[], ["east"], ["east"]]);
  assert.equal(m.alongRoute(back, [{ p: [0, 40], t: "stop" }], [], []).length, 1);
});

test("Portugal, France and Andorra are flagged, Spain is not", () => {
  const spain = { Valencia: [-0.376, 39.47], Salamanca: [-5.66, 40.97], Badajoz: [-6.97, 38.88], Vigo: [-8.72, 42.23], Ayamonte: [-7.4, 37.21], Figueres: [2.96, 42.27], Seu: [1.456, 42.358], Donosti: [-1.98, 43.32], Jaca: [-0.55, 42.57] };
  const pt = { Pinhao: [-7.546, 41.191], Porto: [-8.61, 41.15], Lisboa: [-9.14, 38.72], Evora: [-7.91, 38.57], Tavira: [-7.65, 37.126], Sagres: [-8.94, 37.008] };
  const fr = { Carcassonne: [2.35, 43.21], Foix: [1.61, 42.97], Collioure: [3.08, 42.525], Narbonne: [3.0, 43.18] };
  for (const [name, p] of Object.entries(spain)) assert.equal(m.countryOf(p), null, name);
  for (const [name, p] of Object.entries(pt)) assert.equal(m.countryOf(p), "PT", name);
  for (const [name, p] of Object.entries(fr)) assert.equal(m.countryOf(p), "FR", name);
  assert.equal(m.countryOf([1.5218, 42.5063]), "AD");
});

test("real routes: countries abroad", () => {
  const abroad = (slug) => {
    const d = json(`../data/route-maps/${slug}.json`);
    return [...new Set(m.alongRoute(d.line, d.stops, [], []).flatMap((s) => s.abroad))].sort();
  };
  assert.deepEqual(abroad("portugal-norte"), ["PT"]);
  assert.deepEqual(abroad("portugal-sur"), ["PT"]);
  assert.deepEqual(abroad("andorra-francia"), ["AD", "FR"]);
  for (const slug of ["costa-blanca", "valencia-barcelona", "andalucia", "pais-vasco", "costa-cantabrica", "toledo-avila-segovia"])
    assert.deepEqual(abroad(slug), [], slug);
  const d = json("../data/route-maps/andorra-francia.json");
  assert.equal(m.alongRoute(d.line, d.stops, [], []).length, 8);
});

test("limits: too big, a limit without the camper's size, and no data", () => {
  const big = { heightM: 3.1, lengthM: 7.0 };
  const none = { heightM: null, lengthM: null };
  assert.deepEqual(m.limitCheck({ maxheight: 3, maxlength: null }, big), {
    status: "blocked",
    limits: [{ dim: "height", m: 3 }],
  });
  assert.deepEqual(m.limitCheck({ maxheight: null, maxlength: 6 }, big), {
    status: "blocked",
    limits: [{ dim: "length", m: 6 }],
  });
  // Size not known yet: the fact only, no verdict.
  assert.deepEqual(m.limitCheck({ maxheight: 2, maxlength: 6 }, none), {
    status: "limit",
    limits: [{ dim: "height", m: 2 }, { dim: "length", m: 6 }],
    unchecked: true,
  });
  // Fits: still only the fact.
  assert.deepEqual(m.limitCheck({ maxheight: 3.5 }, big), {
    status: "limit",
    limits: [{ dim: "height", m: 3.5 }],
    unchecked: false,
  });
  // No data: never "fits".
  for (const p of [{}, { maxheight: null, maxlength: null }])
    for (const size of [big, none]) assert.deepEqual(m.limitCheck(p, size), { status: "unknown" });
});

test("camper sizes from the technical sheets, in metres", () => {
  const sizes = Object.fromEntries(VEHICLES.map((v) => [v.brand, [v.heightM, v.lengthM]]));
  assert.deepEqual(sizes, { McLouis: [3.28, 7.48], Knaus: [2.92, 5.998] });
  const [mclouis, knaus] = VEHICLES;
  // A 3 m barrier stops the McLouis, not the Knaus.
  assert.equal(m.limitCheck({ maxheight: 3 }, mclouis).status, "blocked");
  assert.equal(m.limitCheck({ maxheight: 3 }, knaus).status, "limit");
});

test("3-day plans: three nights, only at checked places that take overnights, near the route", () => {
  const places = json("../data/service-places.json").places;
  assert.deepEqual(Object.values(PLANS).map((p) => p.city).sort(), ["alicante", "valencia"]);
  for (const [slug, plan] of Object.entries(PLANS)) {
    const d = json(`../data/route-maps/${slug}.json`);
    assert.equal(plan.days.length, 3, slug);
    const nights = plan.days.map((day) => places.find((p) => p.id === day.night));
    for (const night of nights) {
      assert.equal(night?.overnight, "yes", slug);
      assert.ok(m.project(night, d.line).off <= m.CORRIDOR_KM, night.id);
    }
    const legs = m.legsAlong(d.line, d.km, nights);
    assert.equal(legs.length, 3);
    for (const km of legs) assert.ok(km > 5 && km < 200, `${slug} ${km}`);
  }
});

test("3-day plan dates: three nights from the first day the notice allows", () => {
  const now = Date.parse("2026-12-30T10:00:00+01:00");
  assert.deepEqual(m.nextNights("16:00", now), { start: "2026-12-31", end: "2027-01-03" });
  assert.deepEqual(m.nextNights("09:00", now), { start: "2027-01-01", end: "2027-01-04" });
});
