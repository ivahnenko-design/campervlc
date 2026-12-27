// Section menu of the admin (sidebar from 1024 px, bottom bar below) and the small
// styles and formatters its screens share.
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import {
  CalendarDays,
  ChartColumn,
  Caravan,
  Ellipsis,
  Euro,
  FileText,
  House,
  ListChecks,
  MapPin,
  Menu,
  Newspaper,
  Palette,
  Settings,
  Star,
} from "lucide-react";
import type { Order } from "@/lib/admin-orders";

export type Section =
  | "today"
  | "bookings"
  | "calendar"
  | "more"
  | "finance"
  | "campers"
  | "articles"
  | "design"
  | "stats"
  | "register"
  | "reviews"
  | "places-ugc"
  | "settings";

const MAIN = [
  { id: "today", label: "Сегодня", Icon: House },
  { id: "bookings", label: "Брони", Icon: ListChecks },
  { id: "calendar", label: "Календарь", Icon: CalendarDays },
] as const;
const EXTRA = [
  { id: "finance", label: "Финансы", Icon: Euro },
  { id: "stats", label: "Статистика", Icon: ChartColumn },
  { id: "campers", label: "Автодома", Icon: Caravan },
  { id: "articles", label: "Статьи", Icon: Newspaper },
  { id: "design", label: "Дизайн", Icon: Palette },
  { id: "register", label: "Журнал МВД", Icon: FileText },
  { id: "reviews", label: "Оценки гостей", Icon: Star },
  { id: "places-ugc", label: "Места от гостей", Icon: MapPin },
  { id: "settings", label: "Настройки", Icon: Settings },
] as const;
/** The sidebar and the drop-down list show every section by name. */
const SECTIONS = [...MAIN, ...EXTRA];
export const OWNER_ONLY: Section[] = ["finance", "stats", "campers", "articles", "design", "places-ugc"];
/** Money, its statistics and the texts of the site are for the owner only. */
const sectionsFor = (owner: boolean) => SECTIONS.filter((s) => owner || !OWNER_ONLY.includes(s.id));
/** Four buttons fit the phone's bottom bar: the rest is behind "Еще". */
const BAR = [...MAIN, { id: "more", label: "Еще", Icon: Ellipsis }] as const;

export const sectionOfHash = (hash: string): Section =>
  [...SECTIONS, ...BAR].find((s) => `#${s.id}` === hash)?.id || "today";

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

const NavContext = createContext<{
  section: Section;
  owner: boolean;
  onNavigate: () => void;
} | null>(null);

/**
 * An order, a pickup or a report: the sidebar stays on a computer, on a phone the
 * sections open from <AdminMenu /> in the screen's header (the bottom is taken by actions).
 * `onNavigate` closes the open screen: the link may lead to the section already in the address.
 * `bar`: a section of its own (journal, reviews) keeps the phone's bottom bar.
 */
export function AdminShell({
  section,
  owner,
  onNavigate,
  bar = false,
  children,
}: {
  section: Section;
  owner: boolean;
  onNavigate: () => void;
  bar?: boolean;
  children: ReactNode;
}) {
  return (
    <NavContext.Provider value={{ section, owner, onNavigate }}>
      <div className="flex min-h-screen bg-background text-foreground">
        <AdminNav section={section} owner={owner} onNavigate={onNavigate} sidebarOnly={!bar} />
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </NavContext.Provider>
  );
}

/** Phone and tablet: the sections in a drop-down list. */
export function AdminMenu() {
  const nav = useContext(NavContext);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  if (!nav) return null;
  return (
    <div className="relative shrink-0 lg:hidden">
      <button
        type="button"
        aria-label="Меню"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={`flex h-11 w-11 items-center justify-center rounded-full border border-border ${focusRing}`}
      >
        <Menu className="h-5 w-5" aria-hidden="true" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" aria-hidden="true" onClick={() => setOpen(false)} />
          <nav
            aria-label="Разделы"
            className="absolute right-0 top-12 z-50 w-52 rounded-xl border border-border bg-card p-2 shadow-xl"
          >
            {sectionsFor(nav.owner).map(({ id, label, Icon }) => (
              <a
                key={id}
                href={`#${id}`}
                onClick={nav.onNavigate}
                className={`flex min-h-12 items-center gap-3 rounded-lg px-3 text-base hover:bg-muted ${focusRing}`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" /> {label}
              </a>
            ))}
          </nav>
        </>
      )}
    </div>
  );
}

// Plain hash links: reload keeps the section and the browser "Back" works.
export function AdminNav({
  section,
  owner,
  onNavigate,
  sidebarOnly,
}: {
  section: Section;
  owner: boolean;
  onNavigate?: () => void;
  sidebarOnly?: boolean;
}) {
  const active = EXTRA.some((s) => s.id === section) ? "more" : section;
  return (
    <>
      <nav
        aria-label="Разделы"
        className="sticky top-0 hidden h-screen w-52 shrink-0 flex-col gap-1 overflow-y-auto border-r border-border bg-card px-3 py-5 lg:flex"
      >
        <p className="px-3 pb-4 font-display text-lg">Camper Retreat</p>
        {sectionsFor(owner).map(({ id, label, Icon }) => (
          <a
            key={id}
            href={`#${id}`}
            onClick={onNavigate}
            aria-current={section === id ? "page" : undefined}
            className={`flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm ${focusRing} ${
              section === id ? "bg-primary font-semibold text-primary-foreground" : "hover:bg-muted"
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" /> {label}
          </a>
        ))}
      </nav>
      {!sidebarOnly && (
        <nav
          aria-label="Разделы"
          className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] lg:hidden"
        >
          {BAR.map(({ id, label, Icon }) => (
            <a
              key={id}
              href={`#${id}`}
              onClick={onNavigate}
              aria-current={active === id ? "page" : undefined}
              className={`flex min-h-16 flex-col items-center justify-center gap-1 text-xs focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary ${
                active === id ? "font-bold text-primary" : "text-muted-foreground"
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" /> {label}
            </a>
          ))}
        </nav>
      )}
    </>
  );
}
