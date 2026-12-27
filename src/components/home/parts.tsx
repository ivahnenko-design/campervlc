// Small pieces the three designs share.
import { useMemo, useState, type MouseEvent, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowRight, Check, ChevronDown, MapPin, Star } from "lucide-react";
import {
  CARD_CREDIT,
  CARD_PHOTO,
  ROUTES,
  ROUTE_KM,
  groupThousands,
  tripFrom,
  type HeroRoute,
} from "@/data/route-cards";
import { Img } from "@/components/Img";
import { RoutesOverviewMap } from "@/components/RoutesOverviewMap";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DEFAULT_LANGUAGE, hrefWithLanguage, normalizeLanguage } from "@/i18n/language";
import { FLEET } from "@/data/fleet";
import { chooseCamper, useChosenCamper } from "@/lib/vehicle-choice";
import { cityName } from "../../../shared/vehicles.js";
import { track } from "@/lib/analytics";
import { MIN_NIGHTS, kmPerNightFor, pricesFor, withIva } from "../../../shared/pricing.js";
import { homeText } from "./home-text";

export const WRAP = "mx-auto max-w-7xl px-4 sm:px-6 lg:px-8";
export const LINK =
  "inline-flex min-h-11 items-center gap-2 font-semibold text-primary hover:underline underline-offset-4";
export const H2 = "font-display text-3xl leading-[1.05] text-foreground sm:text-[2.6rem]";

/** Down to the calendar on this page, without a jump. */
export function toBooking(e: MouseEvent, place: string) {
  track("click_book_cta", { page: "/", place });
  const target = document.getElementById("booking");
  if (!target) return;
  e.preventDefault();
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
}

export function Heading({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
      <div>
        <h2 className={H2}>{title}</h2>
        {note && <p className="mt-2 max-w-3xl text-muted-foreground">{note}</p>}
      </div>
      {children}
    </div>
  );
}

export function Rating() {
  const { t } = useTranslation();
  return (
    <a
      href="#reviews"
      className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
    >
      <Star className="h-4 w-4 shrink-0 fill-primary text-primary" aria-hidden="true" />
      {t("reviews.summary")}
    </a>
  );
}

/** Title and lowest price for the city the guest picked. The server always writes Valencia. */
export function useCityTop() {
  const { t, i18n } = useTranslation();
  const chosen = useChosenCamper();
  const alicante = chosen.vehicle.city.slug === "alicante";
  const words = homeText(i18n.language).alicante;
  return {
    keyword: alicante ? words.keyword : t("hero.h1Keyword"),
    question: alicante ? words.question : t("hero.question"),
    fromNight: t("hero.fromNight", {
      price: withIva(pricesFor(chosen.id).low),
      n: MIN_NIGHTS.low,
    }),
  };
}

/** All routes on one map, the same as in the old look; it is drawn for a dark page. */
export function RoutesMap({ className = "" }: { className?: string }) {
  const { t, i18n } = useTranslation();
  const [active, setActive] = useState<string | null>(null);
  // The festivals are separate venues, not a trip: no line.
  const names = useMemo(
    () =>
      Object.fromEntries(
        ROUTES.filter((r) => r.path).map((r) => [r.slug, t(`routes.${r.id}_name`)]),
      ),
    [t],
  );
  return (
    <div className={`dark-island text-foreground ${className}`}>
      <RoutesOverviewMap
        lang={normalizeLanguage(i18n.language) ?? DEFAULT_LANGUAGE}
        names={names}
        active={active}
        onActive={setActive}
        below
      />
    </div>
  );
}

/** Pick-up city and the way to the calendar, which knows the free days. */
export function DateBar({ className = "" }: { className?: string }) {
  const { i18n } = useTranslation();
  const tx = homeText(i18n.language);
  const chosen = useChosenCamper();
  const href = hrefWithLanguage("/#booking", i18n.language);
  const cell =
    "flex min-h-16 flex-col justify-center border-b border-border/70 px-4 py-2 sm:border-b-0 sm:border-r";
  return (
    <div
      className={`grid border border-border/70 bg-surface p-2 sm:grid-cols-[1fr_1fr_1fr_auto] ${className}`}
    >
      {/* Not modal: a modal one hides the scrollbar and the page jumps sideways. */}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          className={`group ${cell} w-full cursor-pointer rounded-lg text-left outline-none transition-colors hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-primary`}
        >
          <span className="text-sm text-muted-foreground">{tx.pickup}</span>
          <span className="flex items-center justify-between gap-3 font-semibold text-foreground">
            {cityName(chosen.vehicle, i18n.language)}
            <ChevronDown
              className="h-4 w-4 shrink-0 text-primary transition-transform group-data-[state=open]:rotate-180"
              aria-hidden="true"
            />
          </span>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          sideOffset={8}
          className="w-(--radix-dropdown-menu-trigger-width) min-w-60 rounded-xl border-border bg-surface p-1.5 text-foreground shadow-2xl"
        >
          {FLEET.map((c) => {
            const on = c.id === chosen.id;
            return (
              <DropdownMenuItem
                key={c.id}
                role="menuitemradio"
                aria-checked={on}
                onSelect={() => chooseCamper(c.id)}
                className={`min-h-14 cursor-pointer gap-3 rounded-lg px-3 py-2 text-base text-foreground focus:bg-foreground/10 focus:text-foreground ${on ? "bg-primary/10" : ""}`}
              >
                <MapPin className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold leading-tight">
                    {cityName(c.vehicle, i18n.language)}
                  </span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">{c.name}</span>
                </span>
                {on && <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
      {[tx.start, tx.end].map((label) => (
        <a
          key={label}
          href={href}
          onClick={(e) => toBooking(e, "date_bar")}
          className={`${cell} hover:text-primary`}
        >
          <span className="text-sm text-muted-foreground">{label}</span>
          <span className="font-semibold">{tx.pickDay}</span>
        </a>
      ))}
      <a
        href={href}
        onClick={(e) => toBooking(e, "date_bar")}
        className="mt-2 inline-flex min-h-14 items-center justify-center rounded-full bg-primary px-7 text-center font-bold text-primary-foreground transition hover:brightness-105 sm:mt-0 sm:self-center"
      >
        {tx.seeDates}
      </a>
    </div>
  );
}

const FEATURED = [
  "costa-blanca",
  "alicante-cabo-de-gata",
  "andorra-francia",
  "toledo-avila-segovia",
];
export const featuredRoutes = FEATURED.flatMap((slug) => ROUTES.find((r) => r.slug === slug) ?? []);

/** Name, length and price of a route in the page's words. */
export function useRouteFacts() {
  const { t, i18n } = useTranslation();
  const tx = homeText(i18n.language);
  return (r: HeroRoute) => {
    const nights = tx.nights.replace("{n}", String(r.nights ?? 3));
    const included = r.nights
      ? tx.kmIncluded.replace("{km}", groupThousands(r.nights * kmPerNightFor(r.vehicleId)))
      : null;
    const days = `${t(`routes.${r.id}_dur`)} ${t(`routes.${r.id}_unit`, { defaultValue: t("routes.days") })}`;
    const total = ROUTE_KM[r.slug];
    const km = total ? `${groupThousands(total)} ${tx.km}` : null;
    return {
      name: t(`routes.${r.id}_name`),
      days,
      km,
      line: km ? `${days}, ${km}` : days,
      nights,
      /** What the price covers: "3 nights · 300 km included". */
      covers: included ? `${nights} · ${included}` : tx.festivalNote,
      price: t("hero.tripFrom", { price: groupThousands(tripFrom(r)) }),
      photo: CARD_PHOTO[r.id],
      credit: CARD_CREDIT[r.slug],
    };
  };
}

/** Photo with the route's name over its dark lower part: readable on every design. */
export function RouteTile({
  route,
  className = "",
  sizes,
  big,
}: {
  route: HeroRoute;
  className?: string;
  sizes: string;
  big?: boolean;
}) {
  const { i18n } = useTranslation();
  const f = useRouteFacts()(route);
  return (
    <Link
      to="/rutas/$slug"
      params={{ slug: route.slug }}
      className={`group relative flex min-h-56 flex-col justify-end overflow-hidden rounded-xl p-4 text-white ${className}`}
    >
      <Img
        src={f.photo}
        alt=""
        loading="lazy"
        sizes={sizes}
        className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
      />
      <span className="absolute inset-0 bg-gradient-to-t from-[#08111b] via-[#08111b]/55 to-transparent" />
      <span className="relative">
        <span
          className={`block font-display leading-tight ${big ? "text-2xl sm:text-4xl" : "text-xl"}`}
        >
          {f.name}
        </span>
        <span className="mt-1 flex flex-wrap items-baseline justify-between gap-x-4 text-sm sm:text-base">
          <span>{f.line}</span>
          <span className="font-bold text-[#f4a827]">{f.price}</span>
        </span>
        <span className="block text-sm">{f.covers}</span>
        {f.credit && (
          <span className="mt-1 block text-[11px] text-white/80">
            {homeText(i18n.language).photo}: {f.credit}
          </span>
        )}
      </span>
    </Link>
  );
}

/** Photo on top, words under it. */
export function RouteCard({ route, sizes }: { route: HeroRoute; sizes: string }) {
  const { i18n } = useTranslation();
  const f = useRouteFacts()(route);
  return (
    <Link to="/rutas/$slug" params={{ slug: route.slug }} className="group block">
      <span className="block overflow-hidden rounded-3xl">
        <Img
          src={f.photo}
          alt=""
          loading="lazy"
          sizes={sizes}
          className="aspect-[3/2] w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] sm:aspect-square"
        />
      </span>
      <span className="mt-3 block font-display text-xl leading-tight group-hover:underline">
        {f.name}
      </span>
      <span className="mt-1 block text-muted-foreground">{f.line}</span>
      <span className="block font-bold">{f.price}</span>
      <span className="block text-sm text-muted-foreground">{f.covers}</span>
      {f.credit && (
        <span className="mt-0.5 block text-[11px] text-muted-foreground">
          {homeText(i18n.language).photo}: {f.credit}
        </span>
      )}
    </Link>
  );
}

export function AllRoutes() {
  const { i18n } = useTranslation();
  return (
    <Link to="/rutas" className={LINK}>
      {homeText(i18n.language).allRoutes.replace("{n}", String(ROUTES.length))}{" "}
      <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </Link>
  );
}

/** The routes without a photo here: one short line of links each, so none is lost. */
export function OtherRoutes() {
  const { i18n } = useTranslation();
  const facts = useRouteFacts();
  return (
    <div className="mt-8">
      <h3 className="font-display text-lg">{homeText(i18n.language).moreRoutes}</h3>
      <ul className="mt-2 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
        {ROUTES.filter((r) => !FEATURED.includes(r.slug)).map((r) => {
          const f = facts(r);
          return (
            <li key={r.id} className="border-b border-border/60">
              <Link
                to="/rutas/$slug"
                params={{ slug: r.slug }}
                className="flex min-h-12 items-center justify-between gap-3 py-2 hover:text-primary"
              >
                <span className="font-medium">{f.name}</span>
                <span className="shrink-0 text-sm text-muted-foreground">
                  {r.nights ? f.days : f.nights}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
