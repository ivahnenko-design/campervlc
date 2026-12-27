// Builds the data of the interactive map of a route article:
// src/data/route-maps/<slug>.json = { line, stops, pois }.
//   line  - the driving line through the stops (OSRM, simplified)
//   stops - the stops and sights named in the article (hand-picked, below)
//   pois  - motorhome areas, campsites, dump stations and water points within
//           CORRIDOR_KM of the line, from OpenStreetMap (ODbL, credited on the map)
// Run: node scripts/route-map.mjs [slug ...]   (network: Nominatim, OSRM demo, Overpass)
// Then: node scripts/route-map-sights.mjs [slug ...] keeps only the best known sights per stop.
import { writeFileSync, readFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const CORRIDOR_KM = 4;
const SOURCES = JSON.parse(readFileSync(join(root, "scripts/route-map-sources.json"), "utf8"));

const GEO = new Map();

const rad = (d) => (d * Math.PI) / 180;
function km(a, b) {
  const dLat = rad(b[1] - a[1]), dLon = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
// Distance from p to segment a-b, in km (flat approximation, fine at this scale).
function segKm(p, a, b) {
  const kx = Math.cos(rad(p[1])) * 111.32, ky = 110.57;
  const ax = (a[0] - p[0]) * kx, ay = (a[1] - p[1]) * ky, bx = (b[0] - p[0]) * kx, by = (b[1] - p[1]) * ky;
  const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
  return Math.hypot(ax + t * dx, ay + t * dy);
}
function simplify(pts, tolKm) {
  if (pts.length < 3) return pts;
  let max = 0, idx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = segKm(pts[i], pts[0], pts[pts.length - 1]);
    if (d > max) { max = d; idx = i; }
  }
  if (max <= tolKm) return [pts[0], pts[pts.length - 1]];
  return [...simplify(pts.slice(0, idx + 1), tolKm).slice(0, -1), ...simplify(pts.slice(idx), tolKm)];
}
const r5 = (n) => Math.round(n * 1e5) / 1e5;

async function getJson(url, init) {
  for (let i = 0; i < 4; i++) {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(150000) }).catch(() => null);
    if (res?.ok) return res.json();
    await new Promise((r) => setTimeout(r, 4000 * (i + 1)));
  }
  throw new Error(`failed: ${url.slice(0, 80)}`);
}

// Public Overpass servers; the main one is often at capacity, so the others are tried in turn.
// Places OpenStreetMap lists but we do not send guests to: Molí de l'Ombria does not take motorhomes,
// Área Natur Playa Muchavista opens on 1 March 2027, and we could not confirm that the Villajoyosa one exists.
const LEFT_OUT = new Set(["Molí de l'Ombria", "Área Natur Playa Muchavista", "La VillajoYosa Camperplaats", "Camping Tau", "Zona de acampada libre de la Cueva de las Palomas"]);
// Prices the owner of the place publishes, where OpenStreetMap has another one.
const CHARGE = { "Área Auto Caravanas Bellús": "3 € / 7 €" };

const OVERPASS = ["https://overpass-api.de/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter", "https://overpass.private.coffee/api/interpreter"];
async function overpass(q) {
  for (let round = 0; round < 3; round++) {
    for (const url of OVERPASS) {
      const res = await fetch(url, { method: "POST", body: "data=" + encodeURIComponent(q), headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "route-map-build/1.0", accept: "application/json" }, signal: AbortSignal.timeout(200000) }).catch(() => null);
      if (!res?.ok) continue;
      const json = await res.json().catch(() => null);
      if (json && !json.remark) return json;
    }
    await new Promise((r) => setTimeout(r, 15000));
  }
  throw new Error("overpass: no server answered");
}

// Motorhome areas, campsites, dump stations and water points of Iberia and the south
// of France, downloaded once per tag and kept in node_modules/.cache/route-map.
const BBOX = "35.8,-9.7,44.2,3.6";
// The last one: ordinary car parks where OpenStreetMap says motorhomes are allowed (day parking).
const TAGS = ["tourism=caravan_site", "tourism=camp_site", "amenity=sanitary_dump_station", "amenity=water_point", 'amenity=parking][motorhome~"^(yes|designated)$"', "tourism=attraction][wikipedia", "historic=castle][wikipedia"];
// Sights are worth a longer detour than a water tap.
const SIGHT_KM = 8;
let PLACES;
async function places() {
  if (PLACES) return PLACES;
  const dir = join(root, "node_modules/.cache/route-map");
  mkdirSync(dir, { recursive: true });
  PLACES = [];
  for (const tag of TAGS) {
    const file = join(dir, `${tag.replace(/[^a-z_=]/g, "").replace(/=/g, "-")}.json`);
    if (!existsSync(file)) {
      const res = await overpass(`[out:json][timeout:170][bbox:${BBOX}];nwr[${tag}];out center tags;`);
      writeFileSync(file, JSON.stringify(res.elements));
      console.log("downloaded", tag, res.elements.length);
    }
    PLACES.push(...JSON.parse(readFileSync(file, "utf8")));
  }
  return PLACES;
}

async function build(slug) {
  const src = SOURCES[slug];
  if (!src) throw new Error(`no source for ${slug}`);
  // Stops given by name ("q") are geocoded with Nominatim, one request per second.
  for (const s of src.stops) {
    if (s.lon != null) continue;
    const hit = GEO.get(s.q) || (await getJson(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(s.q)}`, { headers: { "user-agent": "route-map-build/1.0" } }))[0];
    if (!hit) throw new Error(`not found: ${s.q}`);
    if (!GEO.has(s.q)) await new Promise((r) => setTimeout(r, 1100));
    GEO.set(s.q, hit);
    s.lon = r5(+hit.lon);
    s.lat = r5(+hit.lat);
  }
  // "area" sources have no driving line: every place within a radius of a centre.
  let full = [], coarse = [], line = [], distance = 0;
  if (!src.area) {
    // via: false = shown on the map but not driven to; shape: true = only bends the line, not shown.
    const via = src.stops.filter((s) => s.via !== false);
    const coords = via.map((s) => `${s.lon},${s.lat}`).join(";");
    const osrm = await getJson(`https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`);
    full = osrm.routes[0].geometry.coordinates;
    distance = osrm.routes[0].distance;
    line = simplify(full, 0.15).map(([x, y]) => [r5(x), r5(y)]);
    coarse = simplify(full, 1);
  }

  // All candidate places come from one cached Overpass download (see places()); keep
  // those within CORRIDOR_KM of the line.
  const all = await places();
  const xs = coarse.map((p) => p[0]), ys = coarse.map((p) => p[1]);
  const box = src.area ? [-180, -90, 180, 90] : [Math.min(...xs) - 0.1, Math.min(...ys) - 0.1, Math.max(...xs) + 0.1, Math.max(...ys) + 0.1];
  const near = (p, limit = CORRIDOR_KM) => {
    if (p[0] == null) return false;
    if (src.area) return km(p, [src.area.lon, src.area.lat]) <= src.area.km;
    if (p[0] < box[0] || p[1] < box[1] || p[0] > box[2] || p[1] > box[3]) return false;
    for (let i = 0; i < coarse.length - 1; i++) if (segKm(p, coarse[i], coarse[i + 1]) <= limit) return true;
    return false;
  };
  const order = { caravan_site: 0, camp_site: 1 };
  const over = {
    elements: all
      .filter((el) => near([el.lon ?? el.center?.lon, el.lat ?? el.center?.lat], el.tags?.tourism === "attraction" || el.tags?.historic ? SIGHT_KM : CORRIDOR_KM))
      .sort((x, y) => (order[x.tags?.tourism] ?? 2) - (order[y.tags?.tourism] ?? 2)),
  };
  const seen = [];
  const pois = [];
  for (const el of over.elements) {
    const t = el.tags || {};
    if (LEFT_OUT.has(t.name)) continue;
    if (t.access === "private" || t.access === "no" || t.disused === "yes") continue;
    const lon = el.lon ?? el.center?.lon, lat = el.lat ?? el.center?.lat;
    if (lon == null) continue;
    const dump = t.amenity === "sanitary_dump_station" || t.sanitary_dump_station === "yes" || t.sanitary_dump_station === "customers";
    const water = t.amenity === "water_point" || t.drinking_water === "yes" || t.water_point === "yes";
    let kind;
    if (t.tourism === "caravan_site") kind = "area";
    else if (t.tourism === "camp_site") { if (t.caravans === "no" || t.motorhome === "no" || t.tents === "only") continue; kind = "camping"; }
    else if (t.amenity === "parking") kind = "day";
    else if (t.tourism === "attraction" || t.historic) kind = "sight";
    else if (t.amenity === "sanitary_dump_station") kind = "dump";
    else kind = "water";
    if (kind === "camping" && !t.name) continue;
    if (kind === "sight" && (!t.name || !/^[a-z-]+:.+/.test(t.wikipedia || ""))) continue;
    const p = [r5(lon), r5(lat)];
    // A dump/water point inside an area we already list is the same place.
    if (seen.some((s) => km(s, p) < 0.12)) continue;
    seen.push(p);
    const rawSite = t.website || t["contact:website"] || "";
    // A sight links to its Wikipedia article ("es:Castillo de Cardona").
    const wiki = kind === "sight" ? `https://${t.wikipedia.split(":")[0]}.wikipedia.org/wiki/${encodeURIComponent(t.wikipedia.slice(t.wikipedia.indexOf(":") + 1).replace(/ /g, "_"))}` : "";
    const site = wiki || (/^https?:\/\/[^\s"<>]+$/.test(rawSite) && rawSite.length < 120 ? rawSite : "");
    const fee = t.fee === "no" ? 0 : t.fee === "yes" ? 1 : undefined;
    pois.push({ k: kind, n: t.name || "", p, ...(fee !== undefined && { f: fee }), ...(kind !== "dump" && kind !== "water" && dump && { d: 1 }), ...(kind !== "water" && water && { w: 1 }), ...(t.capacity && /^\d+$/.test(t.capacity) && { c: +t.capacity }),
      ...(kind === "day" && t.maxstay && t.maxstay.length < 30 && { ms: t.maxstay }),
      ...((CHARGE[t.name] || (t.charge && t.charge.length < 40)) && { ch: CHARGE[t.name] || t.charge }),
      ...(t.opening_hours && t.opening_hours.length < 60 && { h: t.opening_hours }),
      ...(site && { u: site }),
      ...((t.power_supply === "yes" || (t.power_supply && t.power_supply !== "no")) && { e: 1 }),
      ...(t.toilets === "yes" && { t: 1 }),
      ...((t.shower === "yes" || t.showers === "yes" || t.shower === "hot") && { s: 1 }),
    });
  }
  // Areas first so that they win the de-duplication above on the next run order.
  pois.sort((x, y) => "area camping dump water day sight".indexOf(x.k) - "area camping dump water day sight".indexOf(y.k) || x.p[0] - y.p[0]);
  // Hand-picked places of the article (scripts/route-map-sources.json "picks"): a point given
  // directly, matched by name among the places above, or geocoded from "q".
  const picks = [];
  for (const k of src.picks || []) {
    let at = k.lon != null ? [k.lon, k.lat] : null;
    if (!at && k.match) at = pois.find((x) => x.n.toLowerCase().includes(k.match.toLowerCase()))?.p;
    if (!at && k.q) {
      const hit = (await getJson(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(k.q)}`, { headers: { "user-agent": "route-map-build/1.0" } }))[0];
      await new Promise((r) => setTimeout(r, 1100));
      if (hit) at = [r5(+hit.lon), r5(+hit.lat)];
    }
    if (!at) throw new Error(`pick not found: ${k.name}`);
    const poi = pois.find((x) => km(x.p, at) < 0.15 && x.k !== "water");
    // What we know first-hand (fee, dump, water in the source) wins over the map data.
    picks.push({ n: k.name, p: at, k: k.kind, note: k.note, ...(poi && { f: poi.f, d: poi.d, w: poi.w, e: poi.e, c: poi.c, u: poi.u }), ...(k.fee != null && { f: k.fee }), ...(k.dump && { d: 1 }), ...(k.water && { w: 1 }), ...(k.img && { img: k.img, cr: k.credit, cu: k.creditUrl }) });
  }
  const out = {
    slug,
    km: Math.round(distance / 1000),
    line,
    stops: src.stops.filter((s) => !s.shape).map((s) => ({ n: s.name, p: [s.lon, s.lat], t: s.type || "stop", ...(s.day && { day: s.day }) })),
    pois,
    ...(picks.length && { picks }),
  };
  writeFileSync(join(root, "src/data/route-maps", `${slug}.json`), JSON.stringify(out));
  const count = (k) => pois.filter((p) => p.k === k).length;
  console.log(slug, `${out.km} km, line ${line.length} pts, areas ${count("area")}, campings ${count("camping")}, dump ${count("dump")}, water ${count("water")}, day ${count("day")}, sights ${count("sight")}`);
}

const slugs = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SOURCES);
for (const s of slugs) await build(s);
