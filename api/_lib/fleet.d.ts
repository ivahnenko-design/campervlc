import type { FleetContent } from "../../shared/fleet-content.js";
export function createFleetReader(): () => Promise<Record<string, FleetContent>>;
