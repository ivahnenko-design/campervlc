import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { along, CORRIDOR_KM, emptyDays, gaps, lineKm } from "./route-corridor.ts";

// A line along the meridian 0: one hundredth of a degree of latitude is about 1.11 km.
const north = [[0, 40], [0, 40.5], [0, 41]];
const at = (id, lat, lon = 0) => ({ id, lat, lon });
const ids = (rows) => rows.map((r) => r.p.id);
const near = (a, b, eps = 0.3) => assert.ok(Math.abs(a - b) < eps, `${a} is not near ${b}`);

test("distance to the line, between its points too, and position along it", () => {
  // 0.05 degrees of longitude at 40.25 N is about 4.24 km.
  const [row] = along([at("a", 40.25, 0.05)], north);
  near(row.off, 4.24);
  near(row.at, 27.8);
  assert.equal(row.day, null);
});

test("only places within 10 km, the ends of the line included", () => {
  assert.equal(CORRIDOR_KM, 10);
  const places = [at("in", 40.5, 0.11), at("out", 40.5, 0.13), at("past", 41.08), at("far", 41.1), at("abroad", 48, 11)];
  assert.deepEqual(ids(along(places, north)), ["in", "past"]);
});

test("sorted along the route, not by name or distance", () => {
  assert.deepEqual(ids(along([at("c", 40.9), at("a", 40.1), at("b", 40.5, 0.05)], north)), ["a", "b", "c"]);
});

test("a route that comes back the same way counts the first pass", () => {
  const loop = [[0, 40], [0, 41], [0.001, 40]];
  const [row] = along([at("a", 40.1, 0.001)], loop);
  near(row.at, 11.1);
});

// Stops are where a day takes you: the drive towards a stop belongs to that stop's day.
const loop = [[0, 40], [0, 40.5], [0, 41], [0.001, 40.5], [0.001, 40]];
const loopStops = [
  { p: [0, 40], day: 1 },
  { p: [0, 40.5], day: 2 },
  { p: [0, 40.5] }, // no day: does not count
  { p: [0, 41], day: 3 },
  { p: [0, 40], day: 4 }, // back at the start: the end of the line, not its beginning
];

test("day: that of the next stop; a place in the stop's town still belongs to it", () => {
  const rows = along([at("a", 40.2), at("town", 40.55), at("c", 40.8)], loop, loopStops);
  assert.deepEqual(rows.map((r) => r.day), [2, 2, 3]);
});

test("a place at the very start belongs to the first day", () => {
  const [row] = along([at("a", 39.95)], north, [{ p: [0, 40.01], day: 1 }]);
  assert.equal(row.day, 1);
});

test("empty days: every day without places, with the days whose places it drives past", () => {
  const rows = along([at("a", 40.2)], loop, loopStops);
  assert.deepEqual(emptyDays(rows, loop, loopStops), [
    { day: 1, passed: [] },
    { day: 3, passed: [] },
    { day: 4, passed: [2] },
  ]);
  assert.deepEqual(emptyDays(rows, loop, []), []);
});

// About 556 km straight north.
const long = Array.from({ length: 101 }, (_, i) => [0, 40 + i * 0.05]);

test("gaps: the end of the route after the last place, rounded to 10 km", () => {
  near(lineKm(long), 556, 1);
  const rows = along([at("a", 40.1), at("b", 40.5)], long);
  // From 55.6 km to 556 km.
  assert.deepEqual(gaps(rows, long), [{ after: 1, km: 500 }]);
});

test("gaps: between neighbours only beyond 150 km, at the end only beyond 50 km", () => {
  const rows = along([at("a", 40.1), at("b", 41.3), at("c", 43), at("d", 44.7)], long);
  assert.deepEqual(gaps(rows, long), [{ after: 1, km: 190 }, { after: 2, km: 190 }]);
  assert.deepEqual(gaps(along([at("a", 40), at("z", 44.6)], long), long).map((g) => g.after), [0]);
  assert.deepEqual(gaps([], long), []);
});

test("gaps: a return past a listed place ends the empty stretch", () => {
  const back = [...long, ...long.slice(0, -1).reverse().map(([, lat]) => [0.001, lat])];
  const rows = along([at("a", 40.1)], back);
  // Out 556 km and back: empty until the way back reaches the place, then nothing left to say.
  assert.deepEqual(gaps(rows, back), [{ after: 0, km: 1090 }]);
});

test("no line, no places", () => {
  assert.deepEqual(along([at("a", 40)], []), []);
  assert.deepEqual(along([at("a", 40)], [[0, 40]]), []);
});

test("10 000 places against a real route stay quick", () => {
  const route = JSON.parse(readFileSync(new URL("../data/route-maps/portugal-norte.json", import.meta.url)));
  const places = Array.from({ length: 10000 }, (_, i) => at(String(i), 36 + (i % 100) * 0.075, -9 + Math.floor(i / 100) * 0.12));
  const start = performance.now();
  assert.ok(along(places, route.line, route.stops).length > 0);
  assert.ok(performance.now() - start < 1500);
});
