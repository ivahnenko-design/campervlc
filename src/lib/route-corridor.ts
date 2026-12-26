// Places along a route line (src/data/route-maps/<slug>.json): which are within CORRIDOR_KM,
// on which day of the route, and what a height or length limit means for our campers.
// Straight geometry only, no routing service. Tested in route-corridor.test.js.
import { startTooSoon } from "../../shared/notice.js";

export const CORRIDOR_KM = 10;

/** [longitude, latitude], as in the route map files. */
export type LngLat = [number, number] | number[];
export type Point = { lat: number; lon: number };
export interface RouteStop {
  p: LngLat;
  t: string;
  day?: number;
}
export type Country = "PT" | "FR" | "AD";

const RAD = Math.PI / 180;
/** Degrees → km, flat around the given latitude: exact enough for tens of kilometres. */
const flat = (lat: number) => [111.32 * Math.cos(lat * RAD), 111.13];

function length(a: LngLat, b: LngLat) {
  const [kx, ky] = flat((a[1] + b[1]) / 2);
  return Math.hypot((b[0] - a[0]) * kx, (b[1] - a[1]) * ky);
}

/** The closest point of segment a–b: its distance and how far from a it lies, km. */
function toSegment(p: Point, a: LngLat, b: LngLat) {
  const [kx, ky] = flat(p.lat);
  const ax = (a[0] - p.lon) * kx;
  const ay = (a[1] - p.lat) * ky;
  const dx = (b[0] - a[0]) * kx;
  const dy = (b[1] - a[1]) * ky;
  const len = Math.hypot(dx, dy);
  const t = len ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / (len * len))) : 0;
  return { off: Math.hypot(ax + t * dx, ay + t * dy), along: t * len };
}

/** Distance from the point to the line (`off`) and the km along the line where it is nearest. */
export function project(p: Point, line: LngLat[]) {
  let best = { off: Infinity, at: 0 };
  let done = 0;
  for (let i = 1; i < line.length; i++) {
    const s = toSegment(p, line[i - 1], line[i]);
    if (s.off < best.off) best = { off: s.off, at: done + s.along };
    done += length(line[i - 1], line[i]);
  }
  return best;
}

/**
 * The same, but the first time the line comes there after `from` km: a route that returns
 * the way it went must not send an early stop to the way back.
 */
function projectAfter(p: Point, line: LngLat[], from: number) {
  const hits: { off: number; at: number }[] = [];
  let done = 0;
  for (let i = 1; i < line.length; i++) {
    const len = length(line[i - 1], line[i]);
    if (done + len >= from) {
      const s = toSegment(p, line[i - 1], line[i]);
      hits.push({ off: s.off, at: Math.max(from, done + s.along) });
    }
    done += len;
  }
  if (!hits.length) return { off: Infinity, at: from };
  const min = Math.min(...hits.map((h) => h.off));
  let i = hits.findIndex((h) => h.off <= min + 0.5);
  while (i + 1 < hits.length && hits[i + 1].off < hits[i].off) i++;
  return hits[i];
}

export const lineKm = (line: LngLat[]) =>
  line.reduce((sum, p, i) => (i ? sum + length(line[i - 1], p) : 0), 0);

/** The part of the line between two distances from its start. */
function slice(line: LngLat[], from: number, to: number): LngLat[] {
  const out: LngLat[] = [];
  let done = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const b = line[i];
    const len = length(a, b);
    const next = done + len;
    if (next >= from && done <= to) {
      const cut = (km: number) => {
        const t = len ? Math.min(1, Math.max(0, (km - done) / len)) : 0;
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      };
      if (!out.length) out.push(cut(from));
      out.push(cut(to));
    }
    done = next;
  }
  return out;
}

/** The line cut into days at the last stop of each day; one part when the stops have no days. */
export function splitByDays(line: LngLat[], stops: RouteStop[]) {
  const total = lineKm(line);
  const days = [...new Set(stops.flatMap((s) => (s.day ? [s.day] : [])))];
  if (days.length < 2) return [{ day: null as number | null, line, from: 0 }];
  const ends = new Map<number, number>();
  let at = 0;
  for (const s of stops) {
    at = projectAfter({ lon: s.p[0], lat: s.p[1] }, line, at).at;
    if (s.day) ends.set(s.day, at);
  }
  let from = 0;
  return days.map((day, i) => {
    const to = i === days.length - 1 ? total : (ends.get(day) ?? from);
    const part = { day: day as number | null, line: slice(line, from, to), from };
    from = to;
    return part;
  });
}

// Rough outlines, good to a few kilometres: enough to say "OpenStreetMap places end here",
// as they are collected for Spain only.
const AREAS: [Country, [number, number][]][] = [
  [
    "AD",
    [[1.41, 42.5], [1.45, 42.6], [1.55, 42.66], [1.74, 42.61], [1.79, 42.55], [1.73, 42.49], [1.55, 42.43], [1.45, 42.44]], // prettier-ignore
  ],
  [
    "PT",
    [[-8.9, 41.87], [-8.65, 42.035], [-8.2, 42.13], [-8.15, 41.82], [-7.2, 41.88], [-6.6, 41.95], [-6.19, 41.57], [-6.93, 41.03], [-6.82, 40.63], [-6.86, 40.25], [-7.02, 39.67], [-7.52, 39.66], [-7.3, 39.45], [-7.0, 39.0], [-7.05, 38.87], [-7.32, 38.44], [-6.93, 38.2], [-7.0, 38.02], [-7.25, 37.98], [-7.45, 37.55], [-7.41, 37.18], [-7.9, 36.9], [-9.1, 36.9], [-9.6, 38.7], [-9.55, 39.4]], // prettier-ignore
  ],
  [
    "FR",
    [[-1.79, 43.37], [-1.6, 43.28], [-1.45, 43.05], [-0.75, 42.95], [-0.3, 42.83], [0.65, 42.69], [0.72, 42.86], [0.95, 42.8], [1.44, 42.6], [1.73, 42.62], [1.75, 42.49], [1.95, 42.435], [2.0, 42.36], [2.65, 42.34], [3.17, 42.43], [3.6, 42.43], [8, 43.7], [8, 49], [-2, 49], [-2, 43.4]], // prettier-ignore
  ],
];

export function countryOf([x, y]: LngLat): Country | null {
  for (const [code, ring] of AREAS) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, ay] = ring[i];
      const [bx, by] = ring[j];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    }
    if (inside) return code;
  }
  return null;
}

/** Countries without our OpenStreetMap places that the line really enters (more than 10 km). */
function abroadOf(line: LngLat[]): Country[] {
  const km: Partial<Record<Country, number>> = {};
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]];
    const c = countryOf([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
    if (c) km[c] = (km[c] ?? 0) + length(a, b);
  }
  return (Object.keys(km) as Country[]).filter((c) => km[c]! > 10);
}

export interface Along<P> {
  p: P;
  /** Kilometres from the line. */
  off: number;
  /** Kilometres along the whole route. */
  at: number;
  osm: boolean;
}
export interface Segment<P> {
  day: number | null;
  places: Along<P>[];
  /** Only for a stretch without places: the closest one beyond the corridor. */
  nearest: Along<P> | null;
  abroad: Country[];
}

/** Places within the corridor, day by day: ours first, then OpenStreetMap, each in driving order. */
export function alongRoute<P extends Point>(
  line: LngLat[],
  stops: RouteStop[],
  checked: P[],
  osm: P[],
): Segment<P>[] {
  const pool = [...checked.map((p) => ({ p, osm: false })), ...osm.map((p) => ({ p, osm: true }))];
  return splitByDays(line, stops).map((part) => {
    const places: Along<P>[] = [];
    let nearest: Along<P> | null = null;
    // Far places are skipped by a box before the exact distance (thousands of OSM points).
    const lats = part.line.map((p) => p[1]);
    const lons = part.line.map((p) => p[0]);
    const [s, n] = [Math.min(...lats), Math.max(...lats)];
    const [w, e] = [Math.min(...lons), Math.max(...lons)];
    const near = (p: Point) =>
      p.lat > s - 0.1 && p.lat < n + 0.1 && p.lon > w - 0.15 && p.lon < e + 0.15;
    for (const x of pool) {
      if (!near(x.p)) continue;
      const hit = project(x.p, part.line);
      if (hit.off <= CORRIDOR_KM) places.push({ ...x, off: hit.off, at: part.from + hit.at });
    }
    if (!places.length)
      for (const x of pool) {
        const hit = project(x.p, part.line);
        if (hit.off < (nearest?.off ?? Infinity))
          nearest = { ...x, off: hit.off, at: part.from + hit.at };
      }
    places.sort((a, b) => Number(a.osm) - Number(b.osm) || a.at - b.at);
    return { day: part.day, places, nearest, abroad: abroadOf(part.line) };
  });
}

/** Kilometres of each day of a plan, from the route start to one night and on to the next. */
export function legsAlong(line: LngLat[], km: number, nights: Point[]) {
  const scale = km / lineKm(line);
  let at = 0;
  let off = 0;
  return nights.map((night) => {
    const hit = projectAfter(night, line, at);
    const leg = (hit.at - at) * scale + off + hit.off;
    at = hit.at;
    off = hit.off;
    return leg;
  });
}

export interface Limit {
  dim: "height" | "length";
  m: number;
}
export type LimitCheck =
  | { status: "unknown" }
  | { status: "blocked"; limits: Limit[] }
  | { status: "limit"; limits: Limit[]; unchecked: boolean };

/**
 * A place's height and length limits against a camper. Never says "fits": a missing fact
 * stays unknown, and a camper without sizes gets the limit itself.
 */
export function limitCheck(
  place: { maxheight?: number | null; maxlength?: number | null },
  size: { heightM: number | null; lengthM: number | null },
): LimitCheck {
  const facts = [
    { dim: "height" as const, m: place.maxheight, own: size.heightM },
    { dim: "length" as const, m: place.maxlength, own: size.lengthM },
  ].filter((f): f is { dim: "height" | "length"; m: number; own: number | null } => !!f.m);
  if (!facts.length) return { status: "unknown" };
  const plain = ({ dim, m }: Limit) => ({ dim, m });
  const over = facts.filter((f) => f.own !== null && f.own > f.m);
  if (over.length) return { status: "blocked", limits: over.map(plain) };
  return {
    status: "limit",
    limits: facts.map(plain),
    unchecked: facts.some((f) => f.own === null),
  };
}

/** The three nearest nights a booking may start with (yyyy-MM-dd). */
export function nextNights(pickupTime: string, nowMs = Date.now()) {
  const day = (n: number) => new Date(nowMs + n * 86_400_000).toISOString().slice(0, 10);
  let first = 0;
  while (first < 7 && startTooSoon(day(first), pickupTime, nowMs)) first++;
  return { start: day(first), end: day(first + 3) };
}
