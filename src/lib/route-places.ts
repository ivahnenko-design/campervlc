// Our checked places along one route, for the block of its page. null = the route has no line.
import { SERVICE_PLACES } from "@/data/service-places";
import type { BadgeFacts } from "@/components/PlaceBadges";
import { along, emptyDays, gaps } from "./route-corridor";
import { loadRouteLine } from "./route-lines";

export interface RoutePlace extends BadgeFacts {
  id: string;
  name: string;
  town: string;
  /** km from the line of the route. */
  off: number;
  day: number | null;
}

export interface RoutePlacesData {
  places: RoutePlace[];
  /** Routes with days: those without a place of their own. */
  emptyDays: { day: number; passed: number[] }[];
  /** Routes without days: long stretches without places, after the place at `after`. */
  gaps: { after: number; km: number }[];
}

export async function routePlaces(slug: string): Promise<RoutePlacesData | null> {
  const route = await loadRouteLine(slug);
  if (!route) return null;
  const rows = along(SERVICE_PLACES, route.line, route.stops);
  const days = rows.some((r) => r.day !== null);
  return {
    places: rows.map(({ p, off, day }) => {
      const { id, name, town, overnight, night, water, grey, black, electricity } = p;
      return { id, name, town, overnight, night, water, grey, black, electricity, off, day };
    }),
    emptyDays: days ? emptyDays(rows, route.line, route.stops) : [],
    gaps: days ? [] : gaps(rows, route.line),
  };
}
