import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  checkResult,
  fromElement,
  meters,
  osmUrl,
  parseOverpass,
  serialize,
  toPlace,
} from "./osm-places.ts";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const verified = read("../data/service-places.json").places;
const near = verified[0];

const node = (id, tags, at = [40, -3]) => ({ type: "node", id, lat: at[0], lon: at[1], tags });
const RESPONSE = {
  elements: [
    node(
      1,
      {
        tourism: "caravan_site",
        name: "Área Norte",
        "addr:city": "Burgos",
        fee: "no",
        power_supply: "yes",
        drinking_water: "yes",
        sanitary_dump_station: "yes",
        maxheight: "3,5 m",
        maxlength: "8",
      },
      [42.34, -3.7],
    ),
    node(2, { amenity: "sanitary_dump_station" }, [41, -4]),
    {
      type: "way",
      id: 3,
      center: { lat: 36.7212345, lon: -4.4212345 },
      tags: { tourism: "camp_site", name: "Camping Sur", "addr:town": "Nerja", fee: "yes" },
    },
    node(4, { tourism: "camp_site", name: "Tiendas", caravans: "no" }, [43, -8]),
    node(5, { tourism: "camp_site", motorhome: "no" }, [43.1, -8]),
    // about 50 m from a place we checked ourselves
    node(6, { amenity: "water_point" }, [near.lat + 0.00045, near.lon]),
    node(7, { amenity: "water_point", drinking_water: "no" }, [28.1, -15.4]),
    node(8, { amenity: "parking", motorhome: "designated", fee: "no" }, [39.5, 2.6]),
    node(9, { tourism: "caravan_site", access: "private" }, [39, -2]),
    node(10, { amenity: "parking" }, [39.1, -2]),
    { type: "relation", id: 11, tags: { tourism: "camp_site" } },
    node(2, { amenity: "sanitary_dump_station" }, [41, -4]),
  ],
};

test("tags become short fields; what the map does not say stays out", () => {
  const places = parseOverpass(RESPONSE, verified);
  assert.deepEqual(
    places.map((p) => p.i),
    ["n1", "n2", "n7", "n8", "w3"],
  );
  const by = Object.fromEntries(places.map((p) => [p.i, p]));
  assert.deepEqual(by.n1, {
    i: "n1",
    k: "area",
    p: [42.34, -3.7],
    n: "Área Norte",
    t: "Burgos",
    w: 1,
    b: 1,
    e: 1,
    f: 0,
    h: 3.5,
    l: 8,
  });
  // unnamed node, nothing but its kind
  assert.deepEqual(by.n2, { i: "n2", k: "dump", p: [41, -4], b: 1 });
  assert.deepEqual(by.w3, {
    i: "w3",
    k: "camping",
    p: [36.72123, -4.42123],
    n: "Camping Sur",
    t: "Nerja",
    f: 1,
  });
  assert.deepEqual(by.n7, { i: "n7", k: "water", p: [28.1, -15.4], w: 0 });
});

test("grey water and cassette only from tags that say so", () => {
  const dump = (tags) => fromElement(node(1, { amenity: "sanitary_dump_station", ...tags }));
  assert.equal(dump({}).g, undefined);
  assert.equal(dump({ "sanitary_dump_station:grey_water": "yes" }).g, 1);
  assert.equal(dump({ "sanitary_dump_station:chemical_toilet": "no" }).b, 0);
  assert.equal(fromElement(node(2, { tourism: "caravan_site", sanitary_dump_station: "no" })).b, 0);
  assert.equal(fromElement(node(3, { tourism: "caravan_site" })).b, undefined);
});

test("heights and lengths: metres, or feet and inches", () => {
  assert.equal(meters("3"), 3);
  assert.equal(meters("2.85 m"), 2.85);
  assert.equal(meters("3,5 m"), 3.5);
  assert.equal(meters("3'6\""), 1.07);
  assert.equal(meters("10'6\""), 3.2);
  assert.equal(meters("9'"), 2.74);
  for (const bad of [undefined, "default", "none", "0", "abc", "0'", "3'14\"", '6"', "3 ft"])
    assert.equal(meters(bad), null, bad);
});

test("overnight is 'yes' only for motorhome areas and campsites", () => {
  const places = parseOverpass(RESPONSE, verified).map((r) => toPlace(r, (k) => `title ${k}`));
  const by = Object.fromEntries(places.map((p) => [p.id, p]));
  assert.equal(by["osm-n1"].overnight, "yes");
  assert.equal(by["osm-w3"].overnight, "yes");
  for (const id of ["osm-n2", "osm-n7", "osm-n8"]) assert.equal(by[id].overnight, null, id);
  const closed = toPlace(
    fromElement(node(5, { tourism: "caravan_site", overnight: "no" })),
    String,
  );
  assert.equal(closed.overnight, "no");
});

test("a card of an OSM place: title for the unnamed, price from fee, three-valued services", () => {
  const places = parseOverpass(RESPONSE, verified).map((r) => toPlace(r, (k) => `title ${k}`));
  const by = Object.fromEntries(places.map((p) => [p.id, p]));
  assert.equal(by["osm-n2"].name, "title dump");
  assert.equal(by["osm-n2"].town, "");
  assert.equal(by["osm-n2"].kind, "service");
  assert.equal(by["osm-n2"].water, null);
  assert.equal(by["osm-n7"].water, false);
  assert.equal(by["osm-n8"].kind, "day_parking");
  assert.equal(by["osm-n8"].service, 0);
  assert.equal(by["osm-n1"].night, 0);
  assert.equal(by["osm-n1"].maxheight, 3.5);
  assert.equal(by["osm-w3"].night, null);
  assert.equal(by["osm-w3"].fee, true);
});

test("link to the object in OpenStreetMap", () => {
  assert.equal(osmUrl("osm-n123"), "https://www.openstreetmap.org/node/123");
  assert.equal(osmUrl("osm-w456"), "https://www.openstreetmap.org/way/456");
  assert.equal(osmUrl("osm-r7"), "https://www.openstreetmap.org/relation/7");
});

test("an incomplete or empty answer stops the update", () => {
  assert.throws(
    () => parseOverpass({ remark: "runtime error: timeout", elements: [] }, verified),
    /incomplete/,
  );
  assert.throws(() => parseOverpass({}, verified), /incomplete/);
  assert.throws(() => checkResult(0, 0), /no places/);
  assert.throws(() => checkResult(49, 100), /half/);
  assert.doesNotThrow(() => checkResult(50, 100));
  assert.doesNotThrow(() => checkResult(5, 0));
});

test("the written file reads back, one place per line", () => {
  const places = parseOverpass(RESPONSE, verified);
  const text = serialize("2026-12-25", places);
  assert.deepEqual(JSON.parse(text), { generated: "2026-12-25", places });
  assert.equal(text.trim().split("\n").length, places.length + 2);
});

test("the count the page relies on matches the data file", () => {
  const file = read("../../public/data/osm-places-es.json");
  const meta = read("../data/osm-places-meta.json");
  assert.equal(meta.count, file.places.length);
  assert.equal(meta.generated, file.generated);
});

test("a place whose name says in brackets that it is closed is left out", () => {
  const named = (name) =>
    fromElement({
      type: "node",
      id: 9,
      lat: 40,
      lon: -3,
      tags: { tourism: "camp_site", name },
    });
  assert.equal(named("Merida (closed!!!)"), null);
  assert.equal(named("Camping Municipal (cerrado)"), null);
  assert.equal(named("Camping Expediciones (empresa de canyoning, camping cerrado)"), null);
  // Place names, not a notice.
  assert.equal(named("O Agro de Con Cerrado").n, "O Agro de Con Cerrado");
  assert.equal(named("Campamento la Cerrada").n, "Campamento la Cerrada");
});
