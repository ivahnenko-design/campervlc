import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { Star, Users, Snowflake, Sun, PawPrint, ArrowRight, CalendarDays } from "lucide-react";
import { CARD_PHOTO, FESTIVAL_FROM, FROM_NIGHT, ROUTES, groupThousands, tripPrice, type HeroRoute } from "@/data/route-cards";
import { RoutesOverviewMap, ROUTE_COLOR } from "./RoutesOverviewMap";
import { Img } from "./Img";
import type { Lang } from "@/data/routes-content";

export const SLOGAN = "Rent. Retreat. Repeat.";

export function Hero() {
  const { t, i18n } = useTranslation();
  const lang = (i18n.language?.slice(0, 2) || "es") as Lang;
  const [active, setActive] = useState<HeroRoute["id"] | null>(null);
  // Touch screens: the first tap on a card only selects it (the map zooms to the
  // route); a tap on the already selected card opens the article.
  // Captured on pointerdown, before the emulated mouseenter/focus select it.
  const tap = useRef<{ touch: boolean; wasActive: boolean }>({ touch: false, wasActive: false });
  const route = ROUTES.find((r) => r.id === active) ?? null;
  const days = (r: HeroRoute) =>
    `${t(`routes.${r.id}_dur`)} ${t(`routes.${r.id}_unit`, { defaultValue: t("routes.days") })}`;
  // Routes with a line on the map (the festivals are separate venues, not a trip).
  const names = useMemo(
    () =>
      Object.fromEntries(
        ROUTES.filter((r) => r.path).map((r) => [r.slug, t(`routes.${r.id}_name`)]),
      ),
    [t],
  );

  return (
    <section id="top" className="relative w-full overflow-hidden pt-28 pb-4 sm:pt-32 lg:pb-8">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-end lg:gap-14">
          <div className="min-w-0">
            <p className="font-poster text-xl uppercase tracking-[0.06em] text-primary sm:text-2xl">
              {SLOGAN}
            </p>
            {/* The H1 carries the search phrase (small line) and the poster question. */}
            <h1 className="mt-3">
              <span className="block font-sans text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground sm:text-sm">
                {t("hero.h1Keyword")}
              </span>
              <span className="font-poster mt-2 block text-5xl uppercase leading-[1.02] text-foreground text-balance sm:text-6xl lg:text-7xl">
                {t("hero.question")}
              </span>
            </h1>
          </div>
          <div className="min-w-0">
            <p className="max-w-xl text-base text-muted-foreground sm:text-lg">
              {t("hero.routesSub")}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <div className="flex flex-col items-start gap-1.5">
                <a
                  href="#booking"
                  className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground glow-amber"
                >
                  <CalendarDays className="h-4 w-4" /> {t("hero.chooseDates")}
                </a>
                <p className="pl-1 text-xs text-foreground/80 sm:text-sm">
                  {t("hero.fromNight", FROM_NIGHT)}
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                <Badge icon={<Star className="h-3.5 w-3.5 fill-primary text-primary" />}>
                  {t("hero.badges.rating")}
                </Badge>
                <Badge icon={<Users className="h-3.5 w-3.5" />}>{t("hero.badges.capacity")}</Badge>
                <Badge icon={<Snowflake className="h-3.5 w-3.5" />}>{t("hero.badges.ac")}</Badge>
                <Badge icon={<Sun className="h-3.5 w-3.5" />}>{t("hero.badges.solar")}</Badge>
                <Badge icon={<PawPrint className="h-3.5 w-3.5" />}>{t("hero.badges.pet")}</Badge>
              </div>
            </div>
          </div>
        </div>

        {/* All routes on one interactive map. */}
        <div className="mt-8">
          <RoutesOverviewMap
            lang={lang}
            names={names}
            active={route?.path ? route.slug : null}
            onActive={(slug) => setActive(ROUTES.find((r) => r.slug === slug)?.id ?? null)}
          />
        </div>

        {/* Route cards: hover or tap selects the route on the map, a second tap or a click opens the article. */}
        <div id="routes" className="mt-8 scroll-mt-24">
          <h2 className="font-display text-2xl text-foreground sm:text-3xl">{t("routes.title")}</h2>
          <p className="mt-1.5 text-sm text-muted-foreground">{t("routes.subtitle")}</p>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ROUTES.map((r) => {
              const on = r.id === active;
              return (
                <li key={r.id}>
                  <Link
                    to="/rutas/$slug"
                    params={{ slug: r.slug }}
                    aria-current={on ? "true" : undefined}
                    onPointerDown={(e) => {
                      tap.current = { touch: e.pointerType !== "mouse", wasActive: on };
                    }}
                    onClick={(e) => {
                      if (tap.current.touch && !tap.current.wasActive) {
                        e.preventDefault();
                        setActive(r.id);
                      }
                      tap.current = { touch: false, wasActive: false };
                    }}
                    onMouseEnter={() => setActive(r.id)}
                    onFocus={() => setActive(r.id)}
                    className={`group relative flex min-h-[168px] flex-col justify-end overflow-hidden rounded-2xl border p-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                      on ? "border-primary" : "border-border/60 hover:border-border"
                    }`}
                  >
                    <Img
                      src={CARD_PHOTO[r.id]}
                      alt=""
                      loading="lazy"
                      // Phones: ask for less than the full width so a 3x screen takes the 960px copy,
                      // not the 1200-1600px one; the photo sits under a dark gradient.
                      sizes="(min-width: 1024px) 400px, (min-width: 640px) 50vw, (min-width: 480px) 100vw, 300px"
                      className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                    <span className="absolute inset-0 bg-gradient-to-t from-background via-background/80 to-background/10" />
                    <span className="relative flex items-end justify-between gap-3">
                      <span className="min-w-0">
                        <span className="flex items-center gap-2">
                          {r.path && (
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ background: ROUTE_COLOR[r.slug] }}
                            />
                          )}
                          <span className="font-display text-xl leading-tight text-foreground">
                            {t(`routes.${r.id}_name`)}
                          </span>
                        </span>
                        <span className="mt-1 block text-xs text-foreground/75">
                          {days(r)} · {t(`routes.${r.id}_high`)}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        <span className="font-poster text-lg text-primary [word-spacing:0.18em]">
                          {r.nights
                            ? t("hero.tripFrom", { price: groupThousands(tripPrice(r.nights, r.vehicleId)) })
                            : t("hero.tripFrom", { price: groupThousands(FESTIVAL_FROM) })}
                        </span>
                        <ArrowRight className="h-4 w-4 text-foreground/70 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 min-h-4 text-xs text-muted-foreground">
            {route
              ? route.nights
                ? t("hero.tripNote", { n: route.nights })
                : t("hero.festNote")
              : ""}
          </p>
        </div>
      </div>
    </section>
  );
}

function Badge({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-border/50 bg-surface/50 px-3 py-1">
      {icon}
      <span className="text-foreground/90">{children}</span>
    </span>
  );
}
