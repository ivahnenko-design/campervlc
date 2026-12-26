import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { along, CORRIDOR_KM } from "./route-corridor.ts";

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

test("day: the last stop with a day that is not later than the place", () => {
  const loop = [[0, 40], [0, 40.5], [0, 41], [0.001, 40.5], [0.001, 40]];
  const stops = [
    { p: [0, 40], day: 1 },
    { p: [0, 40.5], day: 2 },
    { p: [0, 40.5] }, // no day: does not count
    { p: [0, 41], day: 3 },
    { p: [0, 40], day: 4 }, // back at the start: the end of the line, not its beginning
  ];
  const rows = along([at("a", 40.2), at("b", 40.7), at("c", 41.05)], loop, stops);
  assert.deepEqual(rows.map((r) => r.day), [1, 2, 3]);
});

test("a place at the very start belongs to the first day", () => {
  const [row] = along([at("a", 39.95)], north, [{ p: [0, 40.01], day: 1 }]);
  assert.equal(row.day, 1);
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
