// The logic of the /mapa page, apart from anything on screen: filters, search, distance,
// the state kept in the URL, saved places and the sights layer. Tested in places-map.test.js.
import { BASES, km, matches, type ServicePlace, type Zone } from "../data/service-places.ts";
import { searchNames } from "../data/town-names.ts";
import { isActiveVehicleId } from "../../shared/vehicles.js";
// The routes that have a line, with their titles (a test keeps them equal to heroTitle).
import ROUTE_NAMES from "../data/route-names.json";

export type Chip =
  | "water"
  | "grey"
  | "black"
  | "night"
  | "day"
  | "camping"
  | "free"
  | "electricity";
export const CHIPS: Chip[] = [
  "water",
  "grey",
  "black",
  "night",
  "day",
  "camping",
  "free",
  "electricity",
];

export type LatLon = { lat: number; lon: number };
export type Origin = Zone;
/** Our two pickup points, the starting points for distances. */
export const ORIGINS = BASES;

export interface MapState {
  filters: Chip[];
  sights: boolean;
  /** The all-Spain layer from OpenStreetMap. */
  osm: boolean;
  from: Origin;
  q: string;
  place: string | null;
  /** The list and the map show only the places along this route. */
  r: string | null;
  /** The camper to check height and length limits for; null = not chosen. */
  v: string | null;
}

export { ROUTE_NAMES };

/** What the list holds: our checked places, and OpenStreetMap ones, which have no zone. */
export type Listed = Omit<ServicePlace, "zone" | "note" | "sources" | "checked" | "url"> & {
  zone?: Zone;
  /** Limits in metres; only OpenStreetMap places have them. */
  maxheight?: number | null;
  maxlength?: number | null;
};

export type Size = { heightM: number; lengthM: number };

/**
 * The known limits of a place the camper exceeds; null = none we know of, which is
 * not the same as "fits".
 */
export function blocked(
  p: Pick<Listed, "maxheight" | "maxlength">,
  camper: Size,
): { height?: number; length?: number } | null {
  const height = p.maxheight && camper.heightM > p.maxheight ? p.maxheight : undefined;
  const length = p.maxlength && camper.lengthM > p.maxlength ? p.maxlength : undefined;
  if (height === undefined && length === undefined) return null;
  return { ...(height ? { height } : {}), ...(length ? { length } : {}) };
}

/** The limits of a place we have no data about; null = both are known. */
export function unknownLimits(
  p: Pick<Listed, "maxheight" | "maxlength">,
): "height" | "length" | "both" | null {
  if (!p.maxheight) return p.maxlength ? "height" : "both";
  return p.maxlength ? null : "length";
}

/** A size in metres with the decimal sign of the language. */
export const metres = (n: number, lang: string, minDigits = 0) =>
  n.toLocaleString(lang, { minimumFractionDigits: minDigits, maximumFractionDigits: 2 });

/** Free: the night costs nothing; without a night, using the service point costs nothing. */
const isFree = (p: Listed) =>
  p.night === 0 || (p.overnight !== "yes" && p.night === null && p.service === 0);

/** Only a confirmed fact passes: null ("unknown") never does. */
export function passes(p: Listed, chip: Chip): boolean {
  if (chip === "camping") return p.kind === "camping";
  if (chip === "free") return isFree(p);
  if (chip === "electricity") return p.electricity === true;
  return matches(p as ServicePlace, chip);
}

export function toggleChip(list: Chip[], chip: Chip): Chip[] {
  if (list.includes(chip)) return list.filter((x) => x !== chip);
  // "Overnight" and "daytime only" exclude each other.
  const other = chip === "night" ? "day" : chip === "day" ? "night" : null;
  return [...list.filter((x) => x !== other), chip];
}

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Every word of the query is somewhere in the texts. */
export function found(q: string, ...texts: string[]): boolean {
  const hay = plain(texts.join(" "));
  return plain(q)
    .split(/\s+/)
    .every((word) => hay.includes(word));
}

export const distanceFrom = (from: Origin, me?: LatLon | null) => me ?? ORIGINS[from];

/** The pool of the list: OpenStreetMap places with the layer on, or those the visitor saved. */
export function withOsm<P extends Listed, O extends Listed>(
  places: P[],
  osm: O[],
  on: boolean,
  saved: string[] | null,
): (P | O)[] {
  const more = on ? osm : saved ? osm.filter((p) => saved.includes(p.id)) : [];
  return more.length ? [...places, ...more] : places;
}

/**
 * The places of the list, nearest first. `fits` given = without the places that camper
 * can't enter. `saved` given = only those.
 * `corridor` given (places along a route, by id) = only those, in route order, with the
 * distance from the route.
 */
export function select<P extends Listed>(
  places: P[],
  state: MapState,
  {
    me = null,
    saved = null,
    corridor = null,
    fits = null,
  }: {
    me?: LatLon | null;
    saved?: string[] | null;
    corridor?: Map<string, { at: number; off: number }> | null;
    fits?: Size | null;
  } = {},
): { p: P; d: number }[] {
  const origin = distanceFrom(state.from, me);
  const keep = saved && new Set(saved);
  return places
    .filter(
      (p) =>
        (!corridor || corridor.has(p.id)) &&
        (!keep || keep.has(p.id)) &&
        (!fits || !blocked(p, fits)) &&
        state.filters.every((chip) => passes(p, chip)) &&
        // Skipped without a query: thousands of places, on every change.
        (!state.q || found(state.q, p.name, p.town, searchNames({ town: p.town, zone: p.zone! }))),
    )
    .map((p) => ({ p, d: corridor?.get(p.id)!.off ?? km(origin, p) }))
    .sort((a, b) => (corridor ? corridor.get(a.p.id)!.at - corridor.get(b.p.id)!.at : a.d - b.d));
}

const text = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v) : "");

/** Reads ?f=water,grey&s=1&o=1&from=alicante&q=…&place=…&r=…&v=…; anything else is ignored. */
export function decodeState(search: Record<string, unknown>): MapState {
  let filters: Chip[] = [];
  for (const raw of text(search.f).split(",")) {
    const chip = CHIPS.find((c) => c === raw);
    if (!chip || filters.includes(chip)) continue;
    if (chip === "day" && filters.includes("night")) continue;
    if (chip === "night" && filters.includes("day")) continue;
    filters = [...filters, chip];
  }
  const place = text(search.place);
  const r = text(search.r);
  const v = text(search.v);
  return {
    filters,
    sights: text(search.s) === "1",
    osm: text(search.o) === "1",
    from: text(search.from) === "alicante" ? "alicante" : "valencia",
    q: text(search.q).slice(0, 60),
    place: /^[a-z0-9-]{1,100}$/.test(place) ? place : null,
    r: Object.hasOwn(ROUTE_NAMES, r) ? r : null,
    v: isActiveVehicleId(v) ? v : null,
  };
}

export type MapSearch = { f?: string; s?: number; o?: number; from?: Origin; q?: string; place?: string; r?: string; v?: string };

export function encodeState(s: MapState): MapSearch {
  return {
    ...(s.filters.length ? { f: s.filters.join(",") } : {}),
    ...(s.sights ? { s: 1 } : {}),
    ...(s.osm ? { o: 1 } : {}),
    ...(s.from !== "valencia" ? { from: s.from } : {}),
    ...(s.q ? { q: s.q } : {}),
    ...(s.place ? { place: s.place } : {}),
    ...(s.r ? { r: s.r } : {}),
    ...(s.v ? { v: s.v } : {}),
  };
}

// Saved places stay in the visitor's browser. A browser with storage closed (private mode,
// blocked cookies) throws on the first touch: then the list just lives until the page closes.
const SAVED_KEY = "savedPlaces";
type Store = () => Pick<Storage, "getItem" | "setItem">;

export function readSaved(storage: Store): string[] {
  try {
    const list: unknown = JSON.parse(storage().getItem(SAVED_KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function writeSaved(storage: Store, ids: string[]): boolean {
  try {
    storage().setItem(SAVED_KEY, JSON.stringify(ids));
    return true;
  } catch {
    return false;
  }
}

export const toggleSaved = (ids: string[], id: string) =>
  ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];

/** The bases the list really covers: at least 3 places within 50 km. For titles and texts. */
export function areasCovered(places: LatLon[]): Origin[] {
  return (Object.keys(ORIGINS) as Origin[]).filter(
    (o) => places.filter((p) => km(ORIGINS[o], p) <= 50).length >= 3,
  );
}

export interface Sight {
  id: string;
  name: string;
  lat: number;
  lon: number;
  url: string | null;
  /** Free-licence photo from Wikimedia Commons: /images/sights/<id>.webp. */
  photo: SightPhoto | null;
}
export interface SightPhoto {
  w: number;
  h: number;
  by: string;
  lic: string;
  /** The file's page on Commons: author, licence and the original. */
  page: string;
}
type SightSource = () => Promise<{ default: { pois: unknown[] } }>;

// Sights come from the route map files; another area is one more line here.
const SIGHT_SOURCES: SightSource[] = [
  () => import("../data/route-maps/areas-autocaravanas-valencia.json"),
  () => import("../data/route-maps/costa-blanca.json"),
];

export async function loadSights(sources: SightSource[] = SIGHT_SOURCES): Promise<Sight[]> {
  const byId = new Map<string, Sight>();
  const photos: Record<string, SightPhoto> = await import("../data/sight-photos.json")
    .then((f) => f.default)
    .catch(() => ({}));
  for (const file of await Promise.allSettled(sources.map((load) => load()))) {
    if (file.status !== "fulfilled") continue;
    for (const raw of file.value.default.pois) {
      const poi = raw as { k: string; n: string; p: number[]; u?: string };
      if (poi.k !== "sight") continue;
      const slug = plain(poi.n)
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      const id = `sight-${slug}`;
      byId.set(id, { id, name: poi.n, lat: poi.p[1], lon: poi.p[0], url: poi.u ?? null, photo: photos[id] ?? null });
    }
  }
  return [...byId.values()];
}
