// Camper cards the owner published in the admin, for the home page. An empty answer
// means "show the photos and texts from the code" (src/data/fleet.ts, translations).
import { createServerFn } from "@tanstack/react-start";
import type { FleetContent } from "../../shared/fleet-content.js";
import { storageReady } from "../../shared/storage-ready.js";

let reader: (() => Promise<Record<string, FleetContent>>) | null = null;

export const fetchFleetCards = createServerFn({ method: "GET" }).handler(
  async (): Promise<Record<string, FleetContent>> => {
    if (!storageReady()) return {};
    try {
      reader ??= (await import("../../api/_lib/fleet.js")).createFleetReader();
      return await reader();
    } catch (err) {
      console.error("camper cards -", (err as Error).message);
      return {};
    }
  },
);
