// Places along the line of one of our routes (src/data/route-maps/<slug>.json). No imports:
// flat geometry is precise enough within a few kilometres of a segment.

export const CORRIDOR_KM = 10;
/** A place or a stop that the route passes twice belongs to the first pass this close to the best. */
const SAME_PASS_KM = 1;
const KM_PER_DEGREE = 111.2;

export type Line = [lon: number, lat: number][] | number[][];
export interface RouteStop {
  p: number[];
  day?: number;
}
export interface Along<P> {
  p: P;
  /** km from the line. */
  off: number;
  /** km from the start of the route. */
  at: number;
  /** Day of the route; null when its stops have no days. */
  day: number | null;
  /** The km of every pass of the route by the place, the way back included. */
  passes: number[];
}

interface Segment {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  /** km from the start to the segment's beginning, and its length. */
  from: number;
  length: number;
  scale: number;
}

function segments(line: Line): Segment[] {
  let from = 0;
  return line.slice(1).map(([bx, by], i) => {
    const [ax, ay] = line[i];
    const scale = Math.cos(((ay + by) / 2) * (Math.PI / 180));
    const length = Math.hypot((bx - ax) * scale, by - ay) * KM_PER_DEGREE;
    const s = { ax, ay, bx, by, from, length, scale };
    from += length;
    return s;
  });
}

function onSegment(s: Segment, lon: number, lat: number) {
  const dx = (s.bx - s.ax) * s.scale;
  const dy = s.by - s.ay;
  const px = (lon - s.ax) * s.scale;
  const py = lat - s.ay;
  const t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1)));
  return { off: Math.hypot(px - t * dx, py - t * dy) * KM_PER_DEGREE, at: s.from + t * s.length };
}

/** The closest point of every segment within `max` km of the point, at `after` km or later. */
function reach(parts: Segment[], lon: number, lat: number, max: number, after = 0) {
  const padLat = max / KM_PER_DEGREE;
  const hits: { off: number; at: number }[] = [];
  for (const s of parts) {
    if (s.from + s.length < after) continue;
    // Rough reject first: thousands of places against a thousand segments.
    if (lat < Math.min(s.ay, s.by) - padLat || lat > Math.max(s.ay, s.by) + padLat) continue;
    const padLon = padLat / s.scale;
    if (lon < Math.min(s.ax, s.bx) - padLon || lon > Math.max(s.ax, s.bx) + padLon) continue;
    const hit = onSegment(s, lon, lat);
    if (hit.off > max) continue;
    hits.push(hit);
  }
  return hits;
}

/** The first pass among them; null = the line does not come near. */
function firstPass(hits: { off: number; at: number }[], max: number) {
  const best = hits.reduce((a, h) => Math.min(a, h.off), Infinity);
  const first = hits.find((h) => h.off <= best + SAME_PASS_KM);
  if (!first) return null;
  // The closest point of that pass: a later return is farther along than the corridor is wide.
  return hits
    .filter((h) => h.at >= first.at && h.at - first.at <= 2 * max)
    .reduce((a, h) => (h.off < a.off ? h : a), first);
}

/**
 * The day on which km `at` is driven: a day takes you to its stops, so it is the day of the
 * next stop. A place up to `max` km past a stop is still in that stop's town.
 */
function dayFinder(parts: Segment[], stops: RouteStop[], max: number) {
  // Stops come in driving order: each one is looked for after the one before, so that
  // the return to the starting town lands at the end of the line.
  let reached = 0;
  const days: { at: number; day: number }[] = [];
  for (const stop of stops) {
    const hit = firstPass(reach(parts, stop.p[0], stop.p[1], max, reached), max);
    if (hit) reached = Math.max(reached, hit.at);
    if (stop.day !== undefined) days.push({ at: reached, day: stop.day });
  }
  return (at: number) =>
    days.length ? (days.find((d) => d.at + max >= at) ?? days.at(-1)!).day : null;
}

/** Where each pass of the line comes closest: km from the start, one per pass. */
function closest(hits: { off: number; at: number }[], max: number) {
  const passes: { off: number; at: number; end: number }[] = [];
  for (const h of hits) {
    const pass = passes.at(-1);
    if (!pass || h.at - pass.end > 2 * max) passes.push({ ...h, end: h.at });
    else {
      pass.end = h.at;
      if (h.off < pass.off) [pass.off, pass.at] = [h.off, h.at];
    }
  }
  return passes.map((p) => p.at);
}

/** The places within `max` km of the line, in the order the route passes them. */
export function along<P extends { lat: number; lon: number }>(
  places: P[],
  line: Line,
  stops: RouteStop[] = [],
  max = CORRIDOR_KM,
): Along<P>[] {
  const parts = segments(line);
  if (!parts.length) return [];
  const dayAt = dayFinder(parts, stops, max);

  // The box of the whole line throws out most of the country at once.
  const lons = line.map((p) => p[0]);
  const lats = line.map((p) => p[1]);
  const padLat = max / KM_PER_DEGREE;
  const padLon = padLat / Math.min(...parts.map((s) => s.scale));
  const [west, east] = [Math.min(...lons) - padLon, Math.max(...lons) + padLon];
  const [south, north] = [Math.min(...lats) - padLat, Math.max(...lats) + padLat];

  const rows: Along<P>[] = [];
  for (const p of places) {
    if (p.lat < south || p.lat > north || p.lon < west || p.lon > east) continue;
    const hits = reach(parts, p.lon, p.lat, max);
    const hit = firstPass(hits, max);
    if (hit) rows.push({ p, ...hit, day: dayAt(hit.at), passes: closest(hits, max) });
  }
  return rows.sort((a, b) => a.at - b.at);
}

export const lineKm = (line: Line) => {
  const last = segments(line).at(-1);
  return last ? last.from + last.length : 0;
};

/** Days of the route without a place of their own, and the days whose places they drive past. */
export function emptyDays(
  rows: { day: number | null; passes: number[] }[],
  line: Line,
  stops: RouteStop[],
  max = CORRIDOR_KM,
) {
  const last = Math.max(0, ...stops.map((s) => s.day ?? 0));
  const dayAt = dayFinder(segments(line), stops, max);
  const empty: { day: number; passed: number[] }[] = [];
  for (let day = 1; day <= last; day++) {
    if (rows.some((r) => r.day === day)) continue;
    const passed = rows.filter((r) => r.passes.some((at) => dayAt(at) === day)).map((r) => r.day!);
    empty.push({ day, passed: [...new Set(passed)].sort((a, b) => a - b) });
  }
  return empty;
}

/** An empty stretch this long is said aloud: between places, and before the end of the route. */
const GAP_KM = 150;
const END_GAP_KM = 50;

/** Stretches without places; `after` = index in `rows` of the place the stretch follows. */
export function gaps(rows: { at: number; passes: number[] }[], line: Line) {
  const near = rows.flatMap((r) => r.passes).sort((a, b) => a - b);
  const total = lineKm(line);
  return near.flatMap((from, i) => {
    const length = (near[i + 1] ?? total) - from;
    if (length <= (i + 1 < near.length ? GAP_KM : END_GAP_KM)) return [];
    const after = Math.max(0, rows.filter((r) => r.at <= from).length - 1);
    return [{ after, km: Math.round(length / 10) * 10 }];
  });
}
