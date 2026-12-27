// Places all over Spain taken from OpenStreetMap (ODbL), shown on /mapa beside the checked
// ones and marked "not verified by us". The tags-to-fields part runs in scripts/osm-spain.mjs,
// the fields-to-card part in the browser. No runtime imports: the script loads this file as is.
import type { ServicePlace } from "../data/service-places.ts";

export type OsmType = "area" | "camping" | "dump" | "water" | "parking";
type Bit = 0 | 1;

/** One place of public/data/osm-places-es.json: short keys, absent = OpenStreetMap does not say. */
export interface OsmRaw {
  /** n123 (node), w456 (way), r7 (relation). */
  i: string;
  k: OsmType;
  p: [lat: number, lon: number];
  n?: string;
  t?: string;
  w?: Bit;
  g?: Bit;
  b?: Bit;
  e?: Bit;
  /** fee: 1 paid, 0 free. */
  f?: Bit;
  /** maxheight and maxlength in metres. */
  h?: number;
  l?: number;
  /** overnight=no on a motorhome area or campsite. */
  x?: 1;
}

export interface OsmPlace extends Omit<
  ServicePlace,
  "zone" | "note" | "sources" | "checked" | "url"
> {
  zone?: undefined;
  osm: OsmType;
  fee: boolean | null;
  maxheight: number | null;
  maxlength: number | null;
}

export interface OverpassElement {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

/** Closer than this to a checked place = the same place; the checked card wins. */
export const SAME_PLACE_KM = 0.15;

const YES = ["yes", "customers"];
const bit = (yes: boolean, no: boolean): Bit | undefined => (yes ? 1 : no ? 0 : undefined);
/** "Merida (closed!!!)": only in brackets, since "Cerrado" is also a part of place names. */
const CLOSED = /\([^)]*\b(closed|cerrad[oa]|clausurad[oa]|tancat)\b[^)]*\)/i;
const r5 = (n: number) => Math.round(n * 1e5) / 1e5;
const clean = (s: string | undefined) => s?.replace(/\s+/g, " ").trim().slice(0, 80) || undefined;

/** "3", "3.5 m", "3,5", "10'6\"" → metres; anything else ("default", "none") → null. */
export function meters(value: string | undefined): number | null {
  const v = value?.trim() ?? "";
  const m = /^(\d{1,2}(?:[.,]\d{1,2})?)\s*m?$/.exec(v);
  const ft = /^(\d{1,3})'\s*(?:(\d|1[01])")?$/.exec(v);
  const n = m
    ? Number(m[1].replace(",", "."))
    : ft
      ? Math.round((Number(ft[1]) * 12 + Number(ft[2] ?? 0)) * 2.54) / 100
      : 0;
  return n > 0 ? n : null;
}

function typeOf(t: Record<string, string>): OsmType | null {
  if (t.tourism === "caravan_site") return "area";
  if (t.tourism === "camp_site")
    return t.caravans === "no" || t.motorhome === "no" ? null : "camping";
  if (t.amenity === "sanitary_dump_station") return "dump";
  if (t.amenity === "water_point") return "water";
  if (t.amenity === "parking" && t.motorhome === "designated") return "parking";
  return null;
}

export function fromElement(el: OverpassElement): OsmRaw | null {
  const t = el.tags ?? {};
  const k = typeOf(t);
  const lat = el.lat ?? el.center?.lat;
  const lon = el.lon ?? el.center?.lon;
  if (!k || lat === undefined || lon === undefined) return null;
  // Not open to travellers.
  if (t.access === "private" || t.access === "no" || t.disused === "yes") return null;
  const name = clean(t.name);
  if (name && CLOSED.test(name)) return null;
  const out: OsmRaw = { i: `${el.type[0]}${el.id}`, k, p: [r5(lat), r5(lon)] };
  const town = clean(t["addr:city"] ?? t["addr:town"] ?? t["addr:village"]);
  if (name) out.n = name;
  if (town) out.t = town;

  const water = bit(
    t.drinking_water !== "no" &&
      (k === "water" || t.drinking_water === "yes" || t.water_point === "yes"),
    t.drinking_water === "no" || t.water_point === "no",
  );
  const sub = (key: string) => t[`sanitary_dump_station:${key}`];
  const grey = bit(
    sub("grey_water") === "yes" || sub("round_drain") === "yes",
    sub("grey_water") === "no" || t.sanitary_dump_station === "no",
  );
  // A dump station is by definition where a toilet cassette is emptied.
  const black = bit(
    sub("chemical_toilet") !== "no" && (k === "dump" || YES.includes(t.sanitary_dump_station)),
    sub("chemical_toilet") === "no" || t.sanitary_dump_station === "no",
  );
  const power = bit(!!t.power_supply && t.power_supply !== "no", t.power_supply === "no");
  const fee = bit(t.fee === "yes", t.fee === "no");
  if (water !== undefined) out.w = water;
  if (grey !== undefined) out.g = grey;
  if (black !== undefined) out.b = black;
  if (power !== undefined) out.e = power;
  if (fee !== undefined) out.f = fee;
  const h = meters(t.maxheight);
  const l = meters(t.maxlength);
  if (h) out.h = h;
  if (l) out.l = l;
  if ((k === "area" || k === "camping") && t.overnight === "no") out.x = 1;
  return out;
}

/** Haversine; the same as km() in service-places.ts, which needs the bundler to load. */
function km(a: [number, number], lat: number, lon: number) {
  const r = Math.PI / 180;
  const h =
    Math.sin(((lat - a[0]) * r) / 2) ** 2 +
    Math.cos(a[0] * r) * Math.cos(lat * r) * Math.sin(((lon - a[1]) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** An Overpass answer → the places of the file, without those we have checked ourselves. */
export function parseOverpass(json: unknown, checked: { lat: number; lon: number }[]): OsmRaw[] {
  const answer = json as { elements?: OverpassElement[]; remark?: string } | null;
  // Overpass reports a timeout or a memory limit in "remark" and returns what it has.
  if (!Array.isArray(answer?.elements) || answer.remark)
    throw new Error(`overpass: incomplete answer${answer?.remark ? `: ${answer.remark}` : ""}`);
  const byId = new Map<string, OsmRaw>();
  for (const el of answer.elements) {
    const place = fromElement(el);
    if (place && !checked.some((c) => km(place.p, c.lat, c.lon) < SAME_PLACE_KM))
      byId.set(place.i, place);
  }
  return [...byId.values()].sort((a, b) => a.i.localeCompare(b.i, "en", { numeric: true }));
}

/** Throws rather than let a broken download replace good data. */
export function checkResult(count: number, previous: number) {
  if (!count) throw new Error("overpass: no places in the answer");
  if (count < previous / 2)
    throw new Error(`overpass: ${count} places, less than half of the previous ${previous}`);
}

export const serialize = (generated: string, places: OsmRaw[]) =>
  `{"generated":${JSON.stringify(generated)},"places":[\n${places
    .map((p) => JSON.stringify(p))
    .join(",\n")}\n]}\n`;

const KIND = {
  area: "area",
  camping: "camping",
  dump: "service",
  water: "service",
  parking: "day_parking",
} as const;
const yesNo = (v: Bit | undefined) => (v === undefined ? null : v === 1);

/** `title` names a place OpenStreetMap has no name for, in the visitor's language. */
export function toPlace(raw: OsmRaw, title: (type: OsmType) => string): OsmPlace {
  const stay = raw.k === "area" || raw.k === "camping";
  const overnight = stay ? (raw.x ? "no" : "yes") : null;
  return {
    id: `osm-${raw.i}`,
    osm: raw.k,
    kind: KIND[raw.k],
    name: raw.n ?? title(raw.k),
    town: raw.t ?? "",
    lat: raw.p[0],
    lon: raw.p[1],
    water: yesNo(raw.w),
    grey: yesNo(raw.g),
    black: yesNo(raw.b),
    electricity: yesNo(raw.e),
    overnight,
    night: raw.f === 0 && overnight === "yes" ? 0 : null,
    service: raw.f === 0 && !stay ? 0 : null,
    fee: yesNo(raw.f),
    maxheight: raw.h ?? null,
    maxlength: raw.l ?? null,
  };
}

export function osmUrl(id: string) {
  const [, type, num] = /^osm-([nwr])(\d+)$/.exec(id) ?? [];
  const word = { n: "node", w: "way", r: "relation" }[type as "n" | "w" | "r"];
  return word ? `https://www.openstreetmap.org/${word}/${num}` : "https://www.openstreetmap.org/";
}
