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

/** The first pass of the line near the point, at `after` km or later; null = farther than `max`. */
function locate(parts: Segment[], lon: number, lat: number, max: number, after = 0) {
  const padLat = max / KM_PER_DEGREE;
  const hits: { off: number; at: number }[] = [];
  let best = Infinity;
  for (const s of parts) {
    if (s.from + s.length < after) continue;
    // Rough reject first: thousands of places against a thousand segments.
    if (lat < Math.min(s.ay, s.by) - padLat || lat > Math.max(s.ay, s.by) + padLat) continue;
    const padLon = padLat / s.scale;
    if (lon < Math.min(s.ax, s.bx) - padLon || lon > Math.max(s.ax, s.bx) + padLon) continue;
    const hit = onSegment(s, lon, lat);
    if (hit.off > max) continue;
    hits.push(hit);
    best = Math.min(best, hit.off);
  }
  const first = hits.find((h) => h.off <= best + SAME_PASS_KM);
  if (!first) return null;
  // The closest point of that pass: a later return is farther along than the corridor is wide.
  return hits
    .filter((h) => h.at >= first.at && h.at - first.at <= 2 * max)
    .reduce((a, h) => (h.off < a.off ? h : a), first);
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
  // Stops come in driving order: each one is looked for after the one before, so that
  // the return to the starting town lands at the end of the line.
  let reached = 0;
  const days: { at: number; day: number }[] = [];
  for (const stop of stops) {
    const hit = locate(parts, stop.p[0], stop.p[1], max, reached);
    if (hit) reached = Math.max(reached, hit.at);
    if (stop.day !== undefined) days.push({ at: reached, day: stop.day });
  }
  const dayAt = (at: number) =>
    days.length ? (days.filter((d) => d.at <= at).at(-1) ?? days[0]).day : null;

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
    const hit = locate(parts, p.lon, p.lat, max);
    if (hit) rows.push({ p, ...hit, day: dayAt(hit.at) });
  }
  return rows.sort((a, b) => a.at - b.at);
}
