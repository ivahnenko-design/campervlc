// Downloads the motorhome places of all Spain (islands included) from OpenStreetMap (ODbL,
// credited on /mapa) into public/data/osm-places-es.json, and their number into
// src/data/osm-places-meta.json (the page shows the switch only when there is data).
// Run: npm run osm:spain   (network: Overpass; takes a few minutes)
// On any failure, or less than half the places of last time, both files stay as they were.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { checkResult, parseOverpass, serialize } from "../src/lib/osm-places.ts";

const root = new URL("..", import.meta.url).pathname;
const OUT = join(root, "public/data/osm-places-es.json");
const META = join(root, "src/data/osm-places-meta.json");

const QUERY = `[out:json][timeout:600];
area["ISO3166-1"="ES"]["admin_level"="2"]->.es;
(
  nwr["tourism"="caravan_site"](area.es);
  nwr["tourism"="camp_site"](area.es);
  nwr["amenity"="sanitary_dump_station"](area.es);
  nwr["amenity"="water_point"](area.es);
  nwr["amenity"="parking"]["motorhome"="designated"](area.es);
);
out center tags;`;

// Public Overpass servers; the main one is often at capacity, so the others are tried in turn.
const OVERPASS = [
  "https://overpass-api.de/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];
async function overpass(q) {
  for (let round = 0; round < 3; round++) {
    for (const url of OVERPASS) {
      const host = new URL(url).hostname;
      try {
        const res = await fetch(url, {
          method: "POST",
          body: "data=" + encodeURIComponent(q),
          headers: {
            "content-type": "application/x-www-form-urlencoded",
            "user-agent": "osm-places-build/1.0",
            accept: "application/json",
          },
          signal: AbortSignal.timeout(630000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (json.remark) throw new Error(json.remark);
        return json;
      } catch (err) {
        console.warn(`${host}: ${err.cause?.code ?? err.message}`);
      }
    }
    if (round < 2) await new Promise((r) => setTimeout(r, 15000));
  }
  throw new Error("overpass: no server gave a complete answer");
}

try {
  const checked = JSON.parse(
    readFileSync(join(root, "src/data/service-places.json"), "utf8"),
  ).places;
  const previous = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")).places.length : 0;
  const places = parseOverpass(await overpass(QUERY), checked);
  checkResult(places.length, previous);
  const generated = new Date().toISOString().slice(0, 10);
  const text = serialize(generated, places);
  writeFileSync(OUT, text);
  writeFileSync(META, `${JSON.stringify({ generated, count: places.length })}\n`);
  console.log(`${places.length} places (was ${previous}), ${Math.round(text.length / 1024)} KB`);
} catch (err) {
  console.error(`osm:spain failed, files unchanged. ${err.message}`);
  process.exit(1);
}
