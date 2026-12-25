// The logic of the /mapa page, apart from anything on screen: filters, search, distance,
// the state kept in the URL, saved places and the sights layer. Tested in places-map.test.js.
import { BASE, km, matches, type ServicePlace } from "../data/service-places.ts";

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
export type Origin = "valencia" | "alicante";
/**
 * Our two pickup points, the starting points for distances. Alicante: Calle Bailarín José
 * Espadero on OpenStreetMap (way 22869482); shared/vehicles.js has only its address.
 */
export const ORIGINS: Record<Origin, LatLon> = {
  valencia: BASE,
  alicante: { lat: 38.36188, lon: -0.47378 },
};

export interface MapState {
  filters: Chip[];
  sights: boolean;
  from: Origin;
  q: string;
  place: string | null;
}

/** Free: the night costs nothing; without a night, using the service point costs nothing. */
const isFree = (p: ServicePlace) =>
  p.night === 0 || (p.overnight !== "yes" && p.night === null && p.service === 0);

/** Only a confirmed fact passes: null ("unknown") never does. */
export function passes(p: ServicePlace, chip: Chip): boolean {
  if (chip === "camping") return p.kind === "camping";
  if (chip === "free") return isFree(p);
  if (chip === "electricity") return p.electricity === true;
  return matches(p, chip);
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

/** The places of the list, nearest first. `saved` given = only those. */
export function select(
  places: ServicePlace[],
  state: MapState,
  { me = null, saved = null }: { me?: LatLon | null; saved?: string[] | null } = {},
): { p: ServicePlace; d: number }[] {
  const origin = distanceFrom(state.from, me);
  return places
    .filter(
      (p) =>
        state.filters.every((chip) => passes(p, chip)) &&
        found(state.q, p.name, p.town) &&
        (!saved || saved.includes(p.id)),
    )
    .map((p) => ({ p, d: km(origin, p) }))
    .sort((a, b) => a.d - b.d);
}

const text = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v) : "");

/** Reads ?f=water,grey&s=1&from=alicante&q=…&place=…; anything else is ignored. */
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
  return {
    filters,
    sights: text(search.s) === "1",
    from: text(search.from) === "alicante" ? "alicante" : "valencia",
    q: text(search.q).slice(0, 60),
    place: /^[a-z0-9-]{1,100}$/.test(place) ? place : null,
  };
}

export type MapSearch = { f?: string; s?: number; from?: Origin; q?: string; place?: string };

export function encodeState(s: MapState): MapSearch {
  return {
    ...(s.filters.length ? { f: s.filters.join(",") } : {}),
    ...(s.sights ? { s: 1 } : {}),
    ...(s.from !== "valencia" ? { from: s.from } : {}),
    ...(s.q ? { q: s.q } : {}),
    ...(s.place ? { place: s.place } : {}),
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
}
type SightSource = () => Promise<{ default: { pois: unknown[] } }>;

// Sights come from the route map files; another area is one more line here.
const SIGHT_SOURCES: SightSource[] = [
  () => import("../data/route-maps/areas-autocaravanas-valencia.json"),
];

export async function loadSights(sources: SightSource[] = SIGHT_SOURCES): Promise<Sight[]> {
  const byId = new Map<string, Sight>();
  for (const file of await Promise.allSettled(sources.map((load) => load()))) {
    if (file.status !== "fulfilled") continue;
    for (const raw of file.value.default.pois) {
      const poi = raw as { k: string; n: string; p: number[]; u?: string };
      if (poi.k !== "sight") continue;
      const slug = plain(poi.n)
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      const id = `sight-${slug}`;
      byId.set(id, { id, name: poi.n, lat: poi.p[1], lon: poi.p[0], url: poi.u ?? null });
    }
  }
  return [...byId.values()];
}
