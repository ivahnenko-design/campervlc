// Our checked places along one route, for the block of its page. null = the route has no line.
import { SERVICE_PLACES } from "@/data/service-places";
import type { BadgeFacts } from "@/components/PlaceBadges";
import { along } from "./route-corridor";
import { loadRouteLine } from "./route-lines";

export interface RoutePlace extends BadgeFacts {
  id: string;
  name: string;
  town: string;
  /** km from the line of the route. */
  off: number;
  day: number | null;
}

export async function routePlaces(slug: string): Promise<RoutePlace[] | null> {
  const route = await loadRouteLine(slug);
  if (!route) return null;
  return along(SERVICE_PLACES, route.line, route.stops).map(({ p, off, day }) => {
    const { id, name, town, overnight, night, water, grey, black, electricity } = p;
    return { id, name, town, overnight, night, water, grey, black, electricity, off, day };
  });
}
