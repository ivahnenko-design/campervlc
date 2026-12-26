// The line, length and stops of a route, for the places along it (not the map's own points).
import type { LngLat, RouteStop } from "./route-corridor";

export interface RouteLine {
  line: LngLat[];
  km: number;
  stops: RouteStop[];
}

const LOADERS = import.meta.glob<{ default: unknown }>("../data/route-maps/*.json");

/** null for an unknown slug and for a page map without a driving line. */
export async function loadRouteLine(slug: string): Promise<RouteLine | null> {
  const load = LOADERS[`../data/route-maps/${slug}.json`];
  if (!load) return null;
  try {
    const data = (await load()).default as RouteLine;
    return data.line.length > 1 ? data : null;
  } catch {
    return null;
  }
}
