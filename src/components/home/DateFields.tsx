// «Pick-up» and «Return» at the top of the page: each opens the days of the chosen
// camper. On a computer they open under the fields, on a phone from the bottom.
import { useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { addMonths, differenceInCalendarDays, isBefore, startOfDay, startOfMonth } from "date-fns";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { MonthGrid, useBookedSet } from "@/components/BookingDays";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { track } from "@/lib/analytics";
import { isoDay, pickDay, setPickupTime, setRange, useDateChoice } from "@/lib/date-choice";
import { useChosenCamper } from "@/lib/vehicle-choice";
import { pickupTimeFor } from "@/utils/notice";
import { BOOKING_MAX_DATE, getMinNights } from "@/utils/pricing";
import { homeText } from "./home-text";

type Field = "start" | "end";

// Narrow, or too low for a month under the fields: a phone on its side, a small laptop.
const SMALL_SCREEN = "(max-width: 767px), (max-height: 699px)";
const isSmallScreen = () => window.matchMedia(SMALL_SCREEN).matches;
function watchScreen(changed: () => void) {
  const query = window.matchMedia(SMALL_SCREEN);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
}

export function DateFields({ cell }: { cell: string }) {
  const { i18n } = useTranslation();
  const tx = homeText(i18n.language);
  const { range } = useDateChoice();
  const phone = useSyncExternalStore(watchScreen, isSmallScreen, () => false);
  const [open, setOpen] = useState(false);
  const [field, setField] = useState<Field>("start");
  const fields = useRef<HTMLDivElement>(null);
  const pressed = useRef<Field>("start");

  const show = (wanted: Field) => {
    // No return without a pick-up day.
    const next = wanted === "end" && range.start ? "end" : "start";
    if (open && next === field) return setOpen(false);
    setField(next);
    setOpen(true);
  };
  const back = (e: Event) => {
    e.preventDefault();
    fields.current
      ?.querySelector<HTMLElement>(`[data-field="${pressed.current}"]`)
      ?.focus({ preventScroll: true });
  };
  const day = (d: Date) =>
    d.toLocaleDateString(i18n.language, { weekday: "short", day: "numeric", month: "short" });

  const title = (
    <>
      <span className="block text-sm font-normal text-muted-foreground">{tx[field]}</span>
      {tx.pickDay}
    </>
  );
  const days = (heading: ReactNode) => (
    <Days heading={heading} field={field} onField={setField} onDone={() => setOpen(false)} />
  );

  const buttons = (
    <div ref={fields} className="contents sm:col-span-2 sm:grid sm:grid-cols-2">
      {(["start", "end"] as const).map((name) => {
        const chosen = range[name];
        const active = open && field === name;
        return (
          <button
            key={name}
            type="button"
            aria-haspopup="dialog"
            aria-expanded={active}
            data-field={name}
            onClick={() => {
              pressed.current = name;
              show(name);
            }}
            className={`${cell} w-full cursor-pointer rounded-lg text-left outline-none transition-colors hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-primary ${active ? "bg-foreground/5" : ""}`}
          >
            <span className="text-sm text-muted-foreground">{tx[name]}</span>
            <span className="flex items-center justify-between gap-3 font-semibold text-foreground">
              {chosen ? day(chosen) : tx.pickDay}
              <CalendarDays className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            </span>
          </button>
        );
      })}
    </div>
  );

  if (phone)
    return (
      <>
        {buttons}
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent
            side="bottom"
            aria-describedby={undefined}
            onCloseAutoFocus={back}
            // Above the cookie banner, which would hide the last weeks.
            className="z-[65] max-h-[92dvh] overflow-y-auto rounded-t-3xl border-border bg-surface p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-foreground"
          >
            <div data-sheet className="mx-auto max-w-md sm:max-w-xl">
              {days(<SheetTitle className="text-lg leading-tight">{title}</SheetTitle>)}
            </div>
          </SheetContent>
        </Sheet>
      </>
    );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>{buttons}</PopoverAnchor>
      <PopoverContent
        align="start"
        sideOffset={8}
        collisionPadding={{ top: 110, bottom: 12, left: 12, right: 12 }}
        aria-label={`${tx[field]}: ${tx.pickDay}`}
        onCloseAutoFocus={back}
        onInteractOutside={(e) => {
          // The fields switch or close the calendar themselves.
          if (fields.current?.contains(e.target as Node)) e.preventDefault();
        }}
        className="z-[65] max-h-(--radix-popover-content-available-height) w-[35rem] max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-2xl border-border bg-surface p-4 text-foreground shadow-2xl"
      >
        {days(<p className="text-lg font-semibold leading-tight">{title}</p>)}
      </PopoverContent>
    </Popover>
  );
}

function Days({
  heading,
  field,
  onField,
  onDone,
}: {
  heading: ReactNode;
  field: Field;
  onField: (f: Field) => void;
  onDone: () => void;
}) {
  const { t, i18n } = useTranslation();
  const camper = useChosenCamper();
  const booked = useBookedSet(camper.id);
  const { range, pickupTime } = useDateChoice();
  const today = startOfDay(new Date());
  const [month, setMonth] = useState(() => startOfMonth(range.start ?? today));
  const tooSoon = (d: Date) => pickupTimeFor(isoDay(d), pickupTime, camper.id) === null;

  const min = range.start ? getMinNights(range.start) : null;
  const short =
    !!range.start && !!range.end && !!min && differenceInCalendarDays(range.end, range.start) < min;

  const pick = (d: Date) => {
    // The pressed field says which day is being changed, also when both are set.
    const from = field === "end" ? { start: range.start, end: null } : { start: null, end: null };
    const next = pickDay(from, d, booked, tooSoon);
    if (next === from) return;
    if (next.start) setPickupTime(pickupTimeFor(isoDay(next.start), pickupTime, camper.id) ?? pickupTime);
    setRange(next);
    onField("end");
    if (!next.start || !next.end) return;
    track("select_dates", { start: isoDay(next.start), end: isoDay(next.end) });
    if (differenceInCalendarDays(next.end, next.start) >= getMinNights(next.start)) onDone();
  };

  const arrow =
    "grid h-11 w-11 place-items-center rounded-full border border-border/60 text-foreground hover:bg-foreground/5 disabled:opacity-30";
  return (
    <div>
      {/* Room on the right for the cross that closes the sheet on a phone. */}
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1 [[data-sheet]_&]:pr-10">
        {heading}
        <p className={`text-sm ${short ? "text-coral" : "text-muted-foreground"}`} role="status">
          {min ? t("booking.minNights", { n: min }) : ""}
        </p>
      </div>
      <div className="relative mt-3">
        <div className="absolute inset-x-0 -top-1.5 flex justify-between">
          <button
            type="button"
            className={arrow}
            aria-label="prev month"
            disabled={isBefore(addMonths(month, -1), startOfMonth(today))}
            onClick={() => setMonth(addMonths(month, -1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            className={arrow}
            aria-label="next month"
            disabled={!isBefore(addMonths(month, 1), startOfMonth(BOOKING_MAX_DATE))}
            onClick={() => setMonth(addMonths(month, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        <div className="grid gap-6 sm:grid-cols-2">
          {[month, addMonths(month, 1)].map((m, i) => (
            <div key={m.toISOString()} className={i ? "hidden sm:block" : ""}>
              <MonthGrid
                month={m}
                today={today}
                booked={booked}
                range={range}
                onPick={pick}
                tooSoon={tooSoon}
                pickingStart={field === "start"}
                locale={i18n.language}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
