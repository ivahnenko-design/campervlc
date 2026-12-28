// Which camper the guest is looking at on the home page (city switch in the
// fleet and booking sections). Shared by both sections without a provider; the
// choice is mirrored in the URL as ?city=alicante. An address without a city (the
// menu, the logo, a guide) keeps the camper of the unfinished booking in this tab.
// With one camper there is nothing to choose and this always returns it.
import { useSyncExternalStore } from "react";
import { FLEET, type Camper } from "@/data/fleet";
import { readDraft } from "@/lib/booking-draft";

export const CITY_QUERY_PARAM = "city";
export const MULTI_CAMPER = FLEET.length > 1;

const DEFAULT = FLEET[0];
let current: Camper = DEFAULT;
let initialised = false;
const listeners = new Set<() => void>();

function firstChoice(): Camper {
  if (typeof window === "undefined" || !MULTI_CAMPER) return DEFAULT;
  const slug = new URLSearchParams(window.location.search).get(CITY_QUERY_PARAM)?.toLowerCase();
  const { vehicleId } = readDraft<{ vehicleId: string }>();
  return (
    FLEET.find((c) => c.vehicle.city.slug === slug) ||
    FLEET.find((c) => c.id === vehicleId) ||
    DEFAULT
  );
}

/** The camper really chosen. While the page is starting, useChosenCamper still
 * answers with the first camper, as the server did. */
export function chosenCamper(): Camper {
  if (!initialised && typeof window !== "undefined") {
    initialised = true;
    current = firstChoice();
  }
  return current;
}

export function useChosenCamper(): Camper {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    chosenCamper,
    () => DEFAULT,
  );
}

export function chooseCamper(id: string) {
  const next = FLEET.find((c) => c.id === id);
  if (!next || next === current) return;
  current = next;
  initialised = true;
  try {
    const url = new URL(window.location.href);
    if (next === DEFAULT) url.searchParams.delete(CITY_QUERY_PARAM);
    else url.searchParams.set(CITY_QUERY_PARAM, next.vehicle.city.slug);
    url.hash = "";
    // The browser's own replaceState, not window.history.replaceState: the router
    // patches that one, treats the change as a page visit and moves the scroll
    // (down to the anchor, or up to the top on the next switch).
    History.prototype.replaceState.call(window.history, window.history.state, "", url);
  } catch {
    /* no history API: the choice still works on this page */
  }
  listeners.forEach((l) => l());
}
