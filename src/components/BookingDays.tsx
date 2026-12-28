// The days of one camper: which are taken, and a month to pick them from. Used by
// the booking calendar and by the fields at the top of the home page.
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { endOfMonth, isAfter, isBefore, isSameDay, isWithinInterval, startOfMonth } from "date-fns";
import { fetchYescapaBookedDates } from "@/lib/ical.functions";
import { isoDay, type Range } from "@/lib/date-choice";
import { BOOKING_MAX_DATE } from "@/utils/pricing";
import { DEFAULT_VEHICLE_ID, daysBeforeAvailable } from "../../shared/vehicles.js";

/** Days this camper is taken: its Yescapa listing plus its bookings made on this site. */
export function useBookedSet(vehicleId: string) {
  const isDefault = vehicleId === DEFAULT_VEHICLE_ID;
  const { data } = useQuery({
    queryKey: ["yescapa-ical", vehicleId],
    queryFn: () => fetchYescapaBookedDates({ data: { vehicleId } }),
    staleTime: 30 * 60_000,
    refetchInterval: 30 * 60_000,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });

  // Bookings made on this site; Yescapa only learns about them later, if at all.
  const { data: own } = useQuery({
    queryKey: ["own-bookings", vehicleId],
    queryFn: async (): Promise<{ dates: string[] }> => {
      // Vehicle 1 keeps the URL it always had (and its CDN cache).
      const res = await fetch(
        isDefault
          ? "/api/availability"
          : `/api/availability?vehicle=${encodeURIComponent(vehicleId)}`,
      );
      if (!res.ok) return { dates: [] };
      return res.json();
    },
    staleTime: 60_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });

  return useMemo(() => {
    const set = new Set<string>(daysBeforeAvailable(vehicleId));
    for (const d of data?.dates ?? []) set.add(d);
    for (const d of own?.dates ?? []) set.add(d);
    return set;
  }, [data, own, vehicleId]);
}

export function MonthGrid({
  month,
  today,
  booked,
  range,
  onPick,
  locale,
  tooSoon,
  pickingStart,
}: {
  month: Date;
  today: Date;
  booked: Set<string>;
  range: Range;
  onPick: (d: Date) => void;
  locale: string;
  tooSoon: (d: Date) => boolean;
  pickingStart: boolean;
}) {
  const start = startOfMonth(month);
  const end = endOfMonth(month);
  const startWeekday = (start.getDay() + 6) % 7; // Monday = 0
  const days: Array<Date | null> = [];
  for (let i = 0; i < startWeekday; i++) days.push(null);
  for (let d = 1; d <= end.getDate(); d++)
    days.push(new Date(start.getFullYear(), start.getMonth(), d));

  // "Ноябрь 2026", "November 2026" (no "г." after the year), first letter upper-case.
  const monthName = month.toLocaleDateString(locale, { month: "long" });
  const monthLabel = `${monthName.charAt(0).toUpperCase()}${monthName.slice(1)} ${month.getFullYear()}`;
  // Monday-first two-letter weekdays in the page language, as in the season calendar
  // (2024-01-01 was a Monday): "Пн Вт…", "Mo Di…", "Lu Ma…".
  const wd = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
  const dayLabels = Array.from({ length: 7 }, (_, i) => {
    const t = wd.format(new Date(Date.UTC(2024, 0, 1 + i))).replace(".", "");
    return t.charAt(0).toUpperCase() + t.slice(1, 2);
  });

  const inRange = (d: Date) => {
    if (range.start && range.end)
      return isWithinInterval(d, { start: range.start, end: range.end });
    return false;
  };

  return (
    <div>
      <div className="mb-3 text-center font-display text-lg text-foreground">{monthLabel}</div>
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] uppercase tracking-widest text-muted-foreground">
        {dayLabels.map((l, i) => (
          <div key={i} className="py-1">
            {l}
          </div>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {days.map((d, idx) => {
          if (!d) return <div key={idx} />;
          const past = isBefore(d, today);
          const beyondMax = isAfter(d, BOOKING_MAX_DATE);
          const iso = isoDay(d);
          const isBooked = booked.has(iso);
          const isStart = range.start && isSameDay(d, range.start);
          const isEnd = range.end && isSameDay(d, range.end);
          const within = inRange(d);
          const soon =
            !past && (pickingStart || (!!range.start && isBefore(d, range.start))) && tooSoon(d);
          const disabled = past || soon || beyondMax || isBooked;

          let cls = "aspect-square w-full rounded-md text-sm font-mono-num transition-colors ";
          if (disabled) {
            cls += isBooked
              ? "bg-rose-500/15 text-rose-300/70 line-through cursor-not-allowed"
              : "text-muted-foreground/30 cursor-not-allowed";
          } else if (isStart || isEnd) {
            cls += "bg-primary text-primary-foreground font-bold";
          } else if (within) {
            cls += "bg-primary/25 text-foreground";
          } else {
            cls += "text-foreground hover:bg-primary/15 border border-border/30";
          }

          return (
            <button key={idx} disabled={disabled} onClick={() => onPick(d)} className={cls}>
              {d.getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
}
