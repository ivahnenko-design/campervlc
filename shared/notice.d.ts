export const MIN_NOTICE_HOURS: number;
export function startTooSoon(startIso: string, pickupTime: string, nowMs?: number, vehicleId?: string): boolean;
export function pickupTimeFor(startIso: string, chosen: string, vehicleId: string, nowMs?: number): string | null;
export function rushOpen(vehicleId: string, nowMs?: number): boolean;
