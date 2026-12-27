import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { Star, Users, Snowflake, Sun, PawPrint, ArrowRight, CalendarDays } from "lucide-react";
import { EXTRAS, MIN_NIGHTS, calculateQuote, longStayDiscountPct, parseIsoDate, pricesFor, withIva } from "@/utils/pricing";
import { DEFAULT_VEHICLE_ID } from "../../shared/vehicles.js";
import { RoutesOverviewMap, ROUTE_COLOR } from "./RoutesOverviewMap";
import { Img } from "./Img";
import type { Lang } from "@/data/routes-content";

export const SLOGAN = "Rent. Retreat. Repeat.";

/** dy: vertical label nudge in map px, for stops that sit almost on top of each other. */
type Stop = { name: string; lat: number; lng: number; side?: "l" | "r"; dy?: number };
type HeroRoute = {
  id: "r1" | "r2" | "r3" | "r4" | "r5" | "r6" | "r7" | "r8" | "r9" | "r10" | "r11" | "r12" | "r13" | "r14" | "r15";
  slug: string;
  /** Nights used for the "whole trip from" price; null = no fixed trip (festivals). */
  nights: number | null;
  /** Camper the trip starts with, for its price; the default one is handed over in Valencia. */
  vehicleId?: string;
  /** Draw a line through the stops (false = separate venues). */
  path: boolean;
  /** Photo from the route article (src/data/routes-content.ts), shown in a free corner of the map. */
  photo?: string;
  /** Author · licence for photos that need attribution. */
  photoCredit?: string;
  stops: Stop[];
};

// Stops follow the order of the day-by-day guides in src/data/routes-content.ts.
const ROUTES: HeroRoute[] = [
  {
    id: "r1",
    slug: "costa-blanca",
    nights: 3,
    path: true,
    photo: "/images/routes/costa-blanca-hero-map.jpg",
    stops: [
      { name: "Cullera", lat: 39.16, lng: -0.25 },
      { name: "Gandía", lat: 38.97, lng: -0.18 },
      { name: "Jávea", lat: 38.79, lng: 0.17 },
      { name: "Calpe", lat: 38.64, lng: 0.05 },
      { name: "Altea", lat: 38.6, lng: -0.05 },
      { name: "Villajoyosa", lat: 38.51, lng: -0.23 },
      { name: "Alicante", lat: 38.35, lng: -0.48 },
    ],
  },
  {
    id: "r13",
    slug: "provincia-alicante",
    nights: 5,
    vehicleId: "alc-partner",
    path: true,
    photo: "/images/routes/provincia-alicante-hero-map.jpg",
    photoCredit: "Diego Delso · CC BY-SA 4.0",
    stops: [
      { name: "Alicante", lat: 38.35, lng: -0.48 },
      { name: "Guadalest", lat: 38.68, lng: -0.2 },
      { name: "Jávea", lat: 38.79, lng: 0.17 },
      { name: "Bocairent", lat: 38.77, lng: -0.61, side: "l" },
      { name: "Villena", lat: 38.63, lng: -0.86, side: "l" },
    ],
  },
  {
    id: "r14",
    slug: "alicante-cabo-de-gata",
    nights: 7,
    vehicleId: "alc-partner",
    path: true,
    photo: "/images/routes/alicante-cabo-de-gata-hero-map.jpg",
    stops: [
      { name: "Alicante", lat: 38.35, lng: -0.48 },
      { name: "Cartagena", lat: 37.6, lng: -0.98 },
      { name: "Águilas", lat: 37.41, lng: -1.58, side: "l" },
      { name: "Mojácar", lat: 37.14, lng: -1.85, side: "l" },
      { name: "Cabo de Gata", lat: 36.72, lng: -2.19, side: "l" },
    ],
  },
  {
    id: "r15",
    slug: "valencia-interior",
    nights: 4,
    path: true,
    photo: "/images/routes/valencia-interior-hero-map.jpg",
    photoCredit: "Falconaumanni · CC BY-SA 3.0",
    stops: [
      { name: "Valencia", lat: 39.47, lng: -0.38 },
      { name: "La Vall d'Uixó", lat: 39.82, lng: -0.23 },
      { name: "Chelva", lat: 39.75, lng: -1.0, side: "l" },
      { name: "Cofrentes", lat: 39.23, lng: -1.06, side: "l" },
      { name: "Xàtiva", lat: 38.99, lng: -0.52 },
    ],
  },
  {
    id: "r4",
    slug: "valencia-barcelona",
    nights: 4,
    path: true,
    photo: "/images/routes/hero-valencia-barcelona-map.jpg",
    photoCredit: "Juan Emilio Prades Bel · CC BY 4.0",
    stops: [
      { name: "Benicàssim", lat: 40.05, lng: 0.07 },
      { name: "Peñíscola", lat: 40.36, lng: 0.41 },
      { name: "Delta de l'Ebre", lat: 40.72, lng: 0.8 },
      { name: "Tarragona", lat: 41.12, lng: 1.25 },
      { name: "Sitges", lat: 41.24, lng: 1.81 },
      { name: "Barcelona", lat: 41.39, lng: 2.17 },
    ],
  },
  {
    id: "r10",
    slug: "valencia-madrid",
    nights: 4,
    path: true,
    photo: "/images/routes/valencia-madrid-hero-map.jpg",
    photoCredit: "Diliff · CC BY 2.5",
    stops: [
      { name: "Cuenca", lat: 40.07, lng: -2.13 },
      { name: "Madrid", lat: 40.42, lng: -3.7 },
      { name: "Toledo", lat: 39.86, lng: -4.02 },
      { name: "Consuegra", lat: 39.46, lng: -3.61 },
    ],
  },
  {
    id: "r2",
    slug: "pais-vasco",
    nights: 10,
    path: true,
    photo: "/images/routes/hero-pais-vasco-map.jpg",
    photoCredit: "Juanedc · CC BY 2.0",
    stops: [
      { name: "Teruel", lat: 40.34, lng: -1.11 },
      { name: "Zaragoza", lat: 41.65, lng: -0.88 },
      { name: "Pamplona", lat: 42.81, lng: -1.64 },
      { name: "San Sebastián", lat: 43.32, lng: -1.98 },
      { name: "Bilbao", lat: 43.26, lng: -2.93 },
      { name: "La Rioja", lat: 42.47, lng: -2.45 },
    ],
  },
  {
    id: "r11",
    slug: "cordoba-sevilla-granada",
    nights: 6,
    path: true,
    photo: "/images/routes/cordoba-sevilla-granada-hero-map.jpg",
    photoCredit: "Øyvind Holmstad · CC BY-SA 4.0",
    stops: [
      { name: "Córdoba", lat: 37.89, lng: -4.78 },
      { name: "Sevilla", lat: 37.39, lng: -5.98, side: "l" },
      { name: "Granada", lat: 37.18, lng: -3.6 },
      { name: "Sierra Nevada", lat: 37.09, lng: -3.4 },
    ],
  },
  {
    id: "r12",
    slug: "toledo-avila-segovia",
    nights: 5,
    path: true,
    photo: "/images/routes/toledo-avila-segovia-hero-map.jpg",
    photoCredit: "Ángel Sanz de Andrés · CC BY-SA 4.0",
    stops: [
      { name: "Toledo", lat: 39.86, lng: -4.03, side: "l" },
      { name: "Ávila", lat: 40.66, lng: -4.7, side: "l" },
      { name: "Segovia", lat: 40.95, lng: -4.12 },
      { name: "Sigüenza", lat: 41.07, lng: -2.64 },
    ],
  },
  {
    id: "r3",
    slug: "andalucia",
    nights: 10,
    path: true,
    photo: "/images/routes/hero-andalucia-map.jpg",
    stops: [
      { name: "Granada", lat: 37.18, lng: -3.6 },
      { name: "Ronda", lat: 36.74, lng: -5.17, side: "l" },
      { name: "Málaga", lat: 36.72, lng: -4.42 },
      { name: "Cabo de Gata", lat: 36.72, lng: -2.19 },
      { name: "Cartagena", lat: 37.6, lng: -0.99 },
    ],
  },
  {
    id: "r8",
    slug: "costa-cantabrica",
    nights: 6,
    path: true,
    photo: "/images/routes/costa-cantabrica-hero-map.jpg",
    // Castro Urdiales, Liencres and Llanes sit too close to these at this zoom to label legibly.
    stops: [
      { name: "Bilbao", lat: 43.26, lng: -2.93, side: "r", dy: 4 },
      { name: "Gaztelugatxe", lat: 43.45, lng: -2.78, side: "r", dy: -8 },
      { name: "Santander", lat: 43.46, lng: -3.81, side: "l" },
      { name: "Cabezón de la Sal", lat: 43.31, lng: -4.24, side: "l", dy: 6 },
      { name: "Oviedo", lat: 43.36, lng: -5.84, side: "l" },
    ],
  },
  {
    id: "r6",
    slug: "portugal-norte",
    nights: 10,
    path: true,
    photo: "/images/routes/portugal-norte-hero-map.jpg",
    stops: [
      { name: "Salamanca", lat: 40.97, lng: -5.66 },
      { name: "Douro (Pinhão)", lat: 41.19, lng: -7.55 },
      { name: "Porto", lat: 41.15, lng: -8.61, side: "l" },
      { name: "Aveiro", lat: 40.64, lng: -8.65, side: "l" },
      { name: "Nazaré", lat: 39.6, lng: -9.07, side: "l" },
      { name: "Sintra", lat: 38.8, lng: -9.39, side: "l", dy: -7 },
      { name: "Lisboa", lat: 38.72, lng: -9.14, side: "l", dy: 9 },
      { name: "Évora", lat: 38.57, lng: -7.91 },
      { name: "Mérida", lat: 38.92, lng: -6.34 },
    ],
  },
  {
    id: "r7",
    slug: "portugal-sur",
    nights: 7,
    path: true,
    photo: "/images/routes/portugal-sur-hero-map.jpg",
    photoCredit: "Tobi 87 · CC BY-SA 3.0",
    stops: [
      { name: "Córdoba", lat: 37.88, lng: -4.78 },
      { name: "Sevilla", lat: 37.39, lng: -5.98 },
      { name: "Tavira", lat: 37.13, lng: -7.65, side: "r", dy: -16 },
      { name: "Benagil", lat: 37.09, lng: -8.43, side: "r", dy: 16 },
      { name: "Lagos", lat: 37.1, lng: -8.67, side: "r", dy: -16 },
      { name: "Sagres", lat: 37.01, lng: -8.94, side: "l" },
      { name: "Évora", lat: 38.57, lng: -7.91 },
    ],
  },
  {
    id: "r9",
    slug: "andorra-francia",
    nights: 7,
    path: true,
    stops: [
      { name: "Cardona", lat: 41.91, lng: 1.68, side: "l" },
      { name: "Andorra", lat: 42.51, lng: 1.52, side: "l" },
      { name: "Foix", lat: 42.97, lng: 1.61, side: "l" },
      { name: "Carcassonne", lat: 43.21, lng: 2.36 },
      { name: "Collioure", lat: 42.53, lng: 3.07 },
      { name: "Tarragona", lat: 41.12, lng: 1.25 },
    ],
  },
  {
    id: "r5",
    slug: "festivales-2027",
    nights: null,
    path: false,
    photo: "/images/routes/festivales-2027-hero-map.jpg",
    stops: [
      { name: "FIB · Rototom", lat: 40.05, lng: 0.07 },
      { name: "Arenal Sound", lat: 39.89, lng: -0.08 },
      { name: "Medusa", lat: 39.16, lng: -0.25 },
      { name: "Low", lat: 38.54, lng: -0.13 },
    ],
  },
];

/** "1095" → "1 095" with a no-break space, the same in every language. */
const groupThousands = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");

const CLEANING = EXTRAS.find((e) => e.id === "cleaning_fee")?.price ?? 0;

/**
 * Routes, festivals and the "from" line are trips from Valencia: they are priced
 * with the McLouis, never with another camper's cheaper rate.
 */
const LOW_NIGHT = pricesFor(DEFAULT_VEHICLE_ID).low;

/** Whole trip at the low-season rate: nights, long-stay discount, cleaning, IVA. */
function tripPrice(nights: number, vehicleId: string = DEFAULT_VEHICLE_ID) {
  const subtotal = pricesFor(vehicleId).low * nights;
  const discounted = subtotal - Math.round(subtotal * (longStayDiscountPct(nights) / 100));
  return withIva(discounted + CLEANING);
}

/**
 * Festival card: the cheapest festival stay of the guide, 3 nights around
 * Rocanrola (Apr 29 - May 2, 2027, all three festival days) with the festival pack, cleaning and IVA,
 * priced by the calculator itself.
 */
const FESTIVAL_FROM = calculateQuote({
  start: parseIsoDate("2027-04-29")!,
  end: parseIsoDate("2027-05-02")!,
  extraIds: ["festival"],
  vehicleId: DEFAULT_VEHICLE_ID,
}).finalTotalWithIva;

/** "desde 120 € la noche, IVA incluido · mínimo 3 noches": low-season night with IVA, rounded to the euro. */
const FROM_NIGHT = { price: withIva(LOW_NIGHT), n: MIN_NIGHTS.low };

/** Photo of each route card (the hero photo of its article). */
const CARD_PHOTO: Record<HeroRoute["id"], string> = {
  r1: "/images/routes/costa-blanca-hero.jpg",
  r2: "/images/routes/hero-pais-vasco.jpg",
  r3: "/images/routes/hero-andalucia.jpg",
  r4: "/images/routes/hero-valencia-barcelona.jpg",
  r5: "/images/routes/festivales-2027-hero.jpg",
  r6: "/images/routes/portugal-norte-hero.jpg",
  r7: "/images/routes/portugal-sur-hero.jpg",
  r8: "/images/routes/costa-cantabrica-hero.jpg",
  r9: "/images/routes/andorra-hero.jpg",
  r10: "/images/routes/valencia-madrid-hero.jpg",
  r11: "/images/routes/cordoba-sevilla-granada-hero.jpg",
  r12: "/images/routes/toledo-avila-segovia-hero.jpg",
  r13: "/images/routes/provincia-alicante-hero.jpg",
  r14: "/images/routes/alicante-cabo-de-gata-hero.jpg",
  r15: "/images/routes/valencia-interior-hero.jpg",
};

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
