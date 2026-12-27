// The driving lines of our routes (src/data/route-maps/<slug>.json), each fetched only when asked.
import type { RouteStop } from "./route-corridor";

export interface RouteLine {
  line: [lon: number, lat: number][];
  stops: RouteStop[];
}

const LOADERS = import.meta.glob<{ default: unknown }>("../data/route-maps/*.json");

/** null = the route has no line. */
export async function loadRouteLine(slug: string): Promise<RouteLine | null> {
  const load = LOADERS[`../data/route-maps/${slug}.json`];
  if (!load) return null;
  const data = (await load()).default as RouteLine;
  return data.line.length > 1 ? data : null;
}
