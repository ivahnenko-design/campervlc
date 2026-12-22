// Section menu of the admin (sidebar from 1024 px, bottom bar below) and the small
// styles and formatters its screens share.
import { CalendarDays, Ellipsis, House, ListChecks } from "lucide-react";
import type { Order } from "@/lib/admin-orders";

export type Section = "today" | "bookings" | "calendar" | "more";

const SECTIONS = [
  { id: "today", label: "Сегодня", Icon: House },
  { id: "bookings", label: "Брони", Icon: ListChecks },
  { id: "calendar", label: "Календарь", Icon: CalendarDays },
  { id: "more", label: "Еще", Icon: Ellipsis },
] as const;

export const sectionOfHash = (hash: string): Section =>
  SECTIONS.find((s) => `#${s.id}` === hash)?.id || "today";

export const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
export const btn = `inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-border px-4 text-sm font-medium hover:bg-muted disabled:opacity-50 ${focusRing}`;
export const btnPrimary = `inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60 ${focusRing}`;
export const panel = "min-w-0 rounded-xl border border-border bg-card p-4";

/** Today in Spain, where the campers are handed over (not UTC). */
export const madridToday = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });

const format = (iso: string, options: Intl.DateTimeFormatOptions) =>
  iso
    ? new Intl.DateTimeFormat("ru-RU", { ...options, timeZone: "UTC" })
        .format(new Date(`${iso}T00:00:00Z`))
        .replace(/\./g, "")
    : "?";

export const fmtDate = format;
/** "чт, 24 дек" */
export const fmtDay = (iso: string) =>
  format(iso, { weekday: "short", day: "numeric", month: "short" });
/** "24 дек по 1 янв"; the year only when it is not the current one. */
export const fmtRange = (start: string, end: string) => {
  const year = madridToday().slice(0, 4);
  const one = (iso: string) =>
    format(iso, {
      day: "numeric",
      month: "short",
      ...(iso.startsWith(year) ? {} : { year: "numeric" }),
    }).replace(/ г$/, "");
  return `${one(start)} по ${one(end)}`;
};
export const nights = (a: string, b: string) =>
  Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000) || 0;
export const money = (n: number | null) =>
  n == null ? "не указана" : `${n.toLocaleString("ru-RU", { maximumFractionDigits: 2 })} €`;

export const SOURCE_NAME: Record<string, string> = {
  web: "Сайт",
  yescapa: "Yescapa",
  other: "Другое",
};

const TONE_TEXT: Record<Order["tone"], string> = {
  todo: "border-amber-500 text-amber-500",
  wait: "border-border text-foreground",
  ok: "border-emerald-500 text-emerald-500",
  muted: "border-border text-muted-foreground",
};

export function ToneBadge({ tone, children }: { tone: Order["tone"]; children: string }) {
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-semibold ${TONE_TEXT[tone]}`}
    >
      {children}
    </span>
  );
}

// Plain hash links: reload keeps the section and the browser "Back" works.
export function AdminNav({ section }: { section: Section }) {
  return (
    <>
      <nav
        aria-label="Разделы"
        className="sticky top-0 hidden h-screen w-52 shrink-0 flex-col gap-1 overflow-y-auto border-r border-border bg-card px-3 py-5 lg:flex"
      >
        <p className="px-3 pb-4 font-display text-lg">Camper Retreat</p>
        {SECTIONS.map(({ id, label, Icon }) => (
          <a
            key={id}
            href={`#${id}`}
            aria-current={section === id ? "page" : undefined}
            className={`flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm ${focusRing} ${
              section === id ? "bg-primary font-semibold text-primary-foreground" : "hover:bg-muted"
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" /> {label}
          </a>
        ))}
      </nav>
      <nav
        aria-label="Разделы"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {SECTIONS.map(({ id, label, Icon }) => (
          <a
            key={id}
            href={`#${id}`}
            aria-current={section === id ? "page" : undefined}
            className={`flex min-h-16 flex-col items-center justify-center gap-1 text-xs focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary ${
              section === id ? "font-bold text-primary" : "text-muted-foreground"
            }`}
          >
            <Icon className="h-5 w-5" aria-hidden="true" /> {label}
          </a>
        ))}
      </nav>
    </>
  );
}
