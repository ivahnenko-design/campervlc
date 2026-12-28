// The pick-up and return days the guest chose on the home page. Shared by the
// fields at the top and the booking calendar, so both always show the same days.
import { useSyncExternalStore } from "react";
import { addDays, format, isBefore, isSameDay } from "date-fns";
import { DEFAULT_PICKUP_TIME } from "../../shared/pricing.js";

export interface Range {
  start: Date | null;
  end: Date | null;
}

export function isoDay(d: Date) {
  return format(d, "yyyy-MM-dd");
}

/** The range after the guest presses a free day `d`; the same `range` when the day cannot be taken. */
export function pickDay(
  range: Range,
  d: Date,
  booked: Set<string>,
  tooSoon: (d: Date) => boolean,
): Range {
  if (booked.has(isoDay(d))) return range;
  if (!range.start || range.end || isBefore(d, range.start)) {
    return tooSoon(d) ? range : { start: d, end: null };
  }
  // A taken day in between: the trip cannot go over it, so start again from here.
  for (let day = range.start; !isSameDay(day, d); day = addDays(day, 1)) {
    if (booked.has(isoDay(day))) return { start: d, end: null };
  }
  return { start: range.start, end: d };
}

interface Choice {
  range: Range;
  pickupTime: string;
}

const EMPTY: Choice = { range: { start: null, end: null }, pickupTime: DEFAULT_PICKUP_TIME };
let current = EMPTY;
const listeners = new Set<() => void>();

function set(patch: Partial<Choice>) {
  current = { ...current, ...patch };
  listeners.forEach((l) => l());
}

export const setRange = (range: Range) => set({ range });
export const setPickupTime = (pickupTime: string) => set({ pickupTime });

export function useDateChoice(): Choice {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
    () => EMPTY,
  );
}
