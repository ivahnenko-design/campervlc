import { useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, X } from "lucide-react";

/**
 * Date picker for documents: year first, then month, then day. The browser's own
 * calendar opens on the current month, so a birth date in 1978 took dozens of taps.
 * Value: "YYYY-MM-DD" (same as <input type="date">), "" when empty.
 */

export type DateKind = "birth" | "expiry" | "past";

const MONTHS = ["Янв", "Фев", "Мар", "Апр", "Май", "Июн", "Июл", "Авг", "Сен", "Окт", "Ноя", "Дек"];
const MONTHS_FULL = [
  "Январь",
  "Февраль",
  "Март",
  "Апрель",
  "Май",
  "Июнь",
  "Июль",
  "Август",
  "Сентябрь",
  "Октябрь",
  "Ноябрь",
  "Декабрь",
];
const WEEK = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

/** Years to offer, newest last, and the year to show first when the field is empty. */
function yearRange(kind: DateKind, now: number): { from: number; to: number; start: number } {
  if (kind === "birth") return { from: 1930, to: now - 18, start: now - 40 };
  if (kind === "expiry") return { from: now - 3, to: now + 30, start: now + 2 };
  return { from: 1950, to: now, start: now - 10 };
}

const pad = (n: number) => String(n).padStart(2, "0");
const show = (v: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : v;
};

export function DateField({
  value,
  onChange,
  kind,
  invalid,
}: {
  value: string;
  onChange: (v: string) => void;
  kind: DateKind;
  invalid?: boolean;
}) {
  const now = new Date().getFullYear();
  const { from, to, start } = yearRange(kind, now);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"year" | "month" | "day">("year");
  const [year, setYear] = useState(m ? +m[1] : start);
  const [month, setMonth] = useState(m ? +m[2] - 1 : 0);
  const yearsBox = useRef<HTMLDivElement>(null);

  // Open on the year step with the chosen (or likely) year in view.
  useEffect(() => {
    if (!open || step !== "year") return;
    yearsBox.current
      ?.querySelector<HTMLElement>(`[data-y="${year}"]`)
      ?.scrollIntoView({ block: "center" });
  }, [open, step, year]);

  const begin = () => {
    setYear(m ? +m[1] : start);
    setMonth(m ? +m[2] - 1 : 0);
    setStep("year");
    setOpen(true);
  };

  const years: number[] = [];
  for (let y = from; y <= to; y++) years.push(y);
  const days = new Date(year, month + 1, 0).getDate();
  const lead = (new Date(year, month, 1).getDay() + 6) % 7; // Monday first
  const picked = m && +m[1] === year && +m[2] - 1 === month ? +m[3] : 0;

  const cell = "flex h-12 items-center justify-center rounded-xl text-base transition";
  const on = "bg-primary font-semibold text-primary-foreground";
  const off = "border border-border hover:border-primary";

  return (
    <div>
      <button
        type="button"
        onClick={() => (open ? setOpen(false) : begin())}
        className={`flex min-h-12 w-full items-center justify-between gap-2 rounded-xl border bg-background px-3 text-left text-base ${
          invalid ? "border-destructive" : "border-border"
        }`}
      >
        <span className={value ? "" : "text-muted-foreground"}>
          {value ? show(value) : "Выбрать дату"}
        </span>
        <CalendarDays className="h-5 w-5 shrink-0 text-muted-foreground" />
      </button>

      {open && (
        <div className="mt-2 rounded-2xl border border-border bg-surface p-3">
          <div className="mb-3 flex items-center justify-between gap-2">
            {step === "year" ? (
              <span className="font-semibold">Год</span>
            ) : (
              <button
                type="button"
                onClick={() => setStep(step === "day" ? "month" : "year")}
                className="inline-flex items-center gap-1 rounded-lg px-1 py-1 font-semibold text-primary"
              >
                <ChevronLeft className="h-5 w-5" />
                {step === "month" ? year : `${MONTHS_FULL[month]} ${year}`}
              </button>
            )}
            <button
              type="button"
              aria-label="Закрыть"
              onClick={() => setOpen(false)}
              className="rounded-full p-2 text-muted-foreground"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {step === "year" && (
            <div ref={yearsBox} className="grid max-h-64 grid-cols-4 gap-2 overflow-y-auto">
              {years.map((y) => (
                <button
                  key={y}
                  type="button"
                  data-y={y}
                  onClick={() => {
                    setYear(y);
                    setStep("month");
                  }}
                  className={`${cell} ${m && +m[1] === y ? on : off}`}
                >
                  {y}
                </button>
              ))}
            </div>
          )}

          {step === "month" && (
            <div className="grid grid-cols-3 gap-2">
              {MONTHS.map((name, i) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => {
                    setMonth(i);
                    setStep("day");
                  }}
                  className={`${cell} ${m && +m[1] === year && +m[2] - 1 === i ? on : off}`}
                >
                  {name}
                </button>
              ))}
            </div>
          )}

          {step === "day" && (
            <div className="grid grid-cols-7 gap-1.5">
              {WEEK.map((w) => (
                <span key={w} className="pb-1 text-center text-xs text-muted-foreground">
                  {w}
                </span>
              ))}
              {Array.from({ length: lead }, (_, i) => (
                <span key={`e${i}`} />
              ))}
              {Array.from({ length: days }, (_, i) => i + 1).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    onChange(`${year}-${pad(month + 1)}-${pad(d)}`);
                    setOpen(false);
                  }}
                  className={`${cell} h-11 ${picked === d ? on : off}`}
                >
                  {d}
                </button>
              ))}
            </div>
          )}

          {value && (
            <button
              type="button"
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
              className="mt-3 text-sm text-muted-foreground underline underline-offset-4"
            >
              Очистить дату
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Which kind of date a wizard field holds, by its key. */
export function dateKindOf(key: string): DateKind {
  const k = key.toLowerCase();
  if (k.includes("birth")) return "birth";
  if (k.includes("expiry")) return "expiry";
  return "past";
}
