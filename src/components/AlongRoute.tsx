// "Where to stop on the way" on a route page: our checked places and the OpenStreetMap ones
// within 10 km of the route line, day by day, and the 3-day plan of the two routes that have
// one. Drawn in the browser, like the route map; a route without a line has no block.
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useRouter } from "@tanstack/react-router";
import OSM_META from "@/data/osm-places-meta.json";
import { SERVICE_PLACES } from "@/data/service-places";
import { PLANS, type ThreeDayPlan } from "@/data/three-day-plans";
import { hrefWithLanguage, type LanguageCode } from "@/i18n/language";
import { clearDraft, saveDraft } from "@/lib/booking-draft";
import { toPlace, type OsmPlace, type OsmRaw } from "@/lib/osm-places";
import { loadRouteLine, type RouteLine } from "@/lib/route-lines";
import { CORRIDOR_KM, alongRoute, legsAlong, nextNights, type Segment } from "@/lib/route-corridor";
import { chooseCamper } from "@/lib/vehicle-choice";
import { DEFAULT_PICKUP_TIME, getMinNights } from "@/utils/pricing";
import { activeVehicles, defaultVehicle, vehicleByCity } from "../../shared/vehicles.js";
import { LimitNote } from "./LimitNote";
import { PLACES_MAP_TEXT } from "./places-map-text";
import { PLACES_TEXT } from "./service-places-text";

/** Rows of a day shown at once; the rest open on a tap. */
const SHOWN = 6;
// The routes that start where the Knaus is handed over.
const FROM_ALICANTE = ["provincia-alicante", "alicante-cabo-de-gata"];

type Place = (typeof SERVICE_PLACES)[number] | OsmPlace;

const link = "text-primary underline underline-offset-4 hover:brightness-110";

export function AlongRoute({ slug, lang }: { slug: string; lang: LanguageCode }) {
  const { t } = useTranslation();
  const [route, setRoute] = useState<RouteLine | null>(null);
  const [osmRaw, setOsmRaw] = useState<OsmRaw[]>([]);

  useEffect(() => {
    let dead = false;
    setRoute(null);
    void loadRouteLine(slug).then((r) => !dead && setRoute(r));
    return () => {
      dead = true;
    };
  }, [slug]);

  const hasRoute = !!route;
  useEffect(() => {
    if (!hasRoute || !OSM_META.count || osmRaw.length) return;
    // Without this file the block shows our places alone.
    fetch("/data/osm-places-es.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((file: { places: OsmRaw[] } | null) => file && setOsmRaw(file.places))
      .catch(() => {});
  }, [hasRoute, osmRaw.length]);

  const segments = useMemo(() => {
    if (!route) return [];
    const osmText = PLACES_MAP_TEXT[lang] ?? PLACES_MAP_TEXT.es;
    const osm = osmRaw.map((r) => toPlace(r, (type) => osmText.osmType[type]));
    return alongRoute<Place>(route.line, route.stops, SERVICE_PLACES, osm);
  }, [route, osmRaw, lang]);

  if (!route) return null;

  const vehicle = (FROM_ALICANTE.includes(slug) && vehicleByCity("alicante")) || defaultVehicle()!;
  const plan = PLANS[slug];
  const mapPath = `/mapa?r=${slug}${OSM_META.count ? "&o=1" : ""}`;

  return (
    <section className="mt-20 min-w-0 break-words" aria-labelledby="along-route">
      <h2 id="along-route" className="font-display text-2xl sm:text-3xl text-foreground mb-4">
        {t("alongRoute.title")}
      </h2>
      <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
        {t("alongRoute.lead", { km: CORRIDOR_KM })}
        {OSM_META.count > 0 && ` ${t("alongRoute.leadOsm")}`}
      </p>
      <p className="mt-3 text-sm">
        <a href={hrefWithLanguage(mapPath, lang)} className={link}>
          {t("alongRoute.openMap")}
        </a>
      </p>

      {plan && <Plan plan={plan} route={route} lang={lang} />}

      <div className="mt-8 space-y-10">
        {segments.map((segment) => (
          <Day
            key={segment.day ?? 0}
            segment={segment}
            slug={slug}
            lang={lang}
            vehicleId={vehicle.id}
          />
        ))}
      </div>
    </section>
  );
}

const km = (n: number) => n.toFixed(n < 10 ? 1 : 0);

function Day({
  segment,
  slug,
  lang,
  vehicleId,
}: {
  segment: Segment<Place>;
  slug: string;
  lang: LanguageCode;
  vehicleId: string;
}) {
  const { t } = useTranslation();
  const pt = PLACES_TEXT[lang] ?? PLACES_TEXT.es;
  const href = (p: Place) =>
    hrefWithLanguage(`/mapa?r=${slug}${"osm" in p ? "&o=1" : ""}&place=${p.id}`, lang);
  const row = ({ p, off, osm }: Segment<Place>["places"][number]) => (
    <li key={p.id} className="min-w-0 rounded-xl border border-border/60 bg-surface p-3">
      <p className="text-sm font-semibold text-foreground">
        <a href={href(p)} className="hover:text-primary">
          {p.name}
        </a>
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">
        {[pt.kinds[p.kind], p.town, t("alongRoute.off", { km: km(off) })]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">
        {t(osm ? "alongRoute.unverified" : "alongRoute.checked")}
      </p>
      <LimitNote place={p} vehicleId={vehicleId} />
    </li>
  );
  const list = "grid gap-2 sm:grid-cols-2";
  const rest = segment.places.slice(SHOWN);
  return (
    <div className="min-w-0">
      <h3 className="font-display text-lg text-foreground mb-2">
        {segment.day ? t("alongRoute.day", { n: segment.day }) : t("alongRoute.whole")}
      </h3>
      {segment.abroad.map((country) => (
        <p key={country} className="mb-2 text-sm text-amber-200">
          {t(`alongRoute.in${country}`)}
        </p>
      ))}
      {segment.places.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t("alongRoute.empty")}
          {segment.nearest && (
            <>
              {" "}
              <a href={href(segment.nearest.p)} className={link}>
                {t("alongRoute.nearest", {
                  name: segment.nearest.p.name,
                  km: km(segment.nearest.off),
                })}
              </a>
            </>
          )}
        </p>
      ) : (
        <ul className={list}>{segment.places.slice(0, SHOWN).map(row)}</ul>
      )}
      {rest.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer text-sm text-primary">
            {t("alongRoute.more", { n: rest.length })}
          </summary>
          <ul className={`${list} mt-2`}>{rest.map(row)}</ul>
        </details>
      )}
    </div>
  );
}

function Plan({ plan, route, lang }: { plan: ThreeDayPlan; route: RouteLine; lang: LanguageCode }) {
  const { t } = useTranslation();
  const camper = activeVehicles().find((v) => v.city.slug === plan.city);
  // The dates depend on today: filled in the browser only (the whole block is).
  const [dates] = useState(() => nextNights(DEFAULT_PICKUP_TIME));
  const nights = plan.days.map((day) => SERVICE_PLACES.find((p) => p.id === day.night)!);
  const legs = legsAlong(route.line, route.km, nights);
  if (!camper) return null;
  const shortDate = (iso: string) => iso.split("-").reverse().join(".");
  const router = useRouter();
  /** More than the plan's three in high season: then the guest picks the dates. */
  const minNights = getMinNights(new Date(`${dates.start}T12:00:00`));
  const bookPath = `${camper.id === defaultVehicle()!.id ? "/" : `/?city=${camper.city.slug}`}#booking`;
  const bookHref = hrefWithLanguage(bookPath, lang);
  // The booking calendar takes its dates from the unfinished booking of this tab
  // (src/lib/booking-draft.ts) and drops them by itself when a day is taken. It reads them as
  // it appears, so the page changes without a reload: after one it would still see the McLouis.
  const open = (e: React.MouseEvent) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    chooseCamper(camper.id);
    clearDraft();
    if (minNights <= 3) saveDraft({ vehicleId: camper.id, start: dates.start, end: dates.end });
    router.history.push(bookHref);
  };
  return (
    <div className="mt-8 rounded-2xl border border-primary/30 bg-surface p-4 sm:p-6">
      <h3 className="font-display text-xl text-foreground">
        {t(plan.city === "alicante" ? "alongRoute.planAlicante" : "alongRoute.planValencia")}
      </h3>
      <p className="mt-2 text-sm text-muted-foreground">{t("alongRoute.planLead")}</p>
      <ol className="mt-4 space-y-4">
        {plan.days.map((day, i) => (
          <li key={day.night} className="min-w-0">
            <p className="text-sm font-semibold text-foreground">
              {t("alongRoute.planDay", {
                n: i + 1,
                towns: day.towns.join(" → "),
                km: Math.round(legs[i] / 5) * 5,
              })}
            </p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {t("alongRoute.planNight")}{" "}
              <a href={hrefWithLanguage(`/mapa?place=${nights[i].id}`, lang)} className={link}>
                {nights[i].name}
              </a>
              {`, ${nights[i].town}`}
            </p>
            <LimitNote place={nights[i]} vehicleId={camper.id} />
          </li>
        ))}
      </ol>
      <a
        href={bookHref}
        onClick={open}
        className="mt-5 inline-flex max-w-full items-center rounded-full bg-primary px-5 py-3 text-center text-sm font-semibold text-primary-foreground hover:brightness-110"
      >
        {t(minNights <= 3 ? "alongRoute.book" : "alongRoute.bookAny", { camper: camper.brand })}
      </a>
      <p className="mt-2 text-xs text-muted-foreground">
        {minNights <= 3
          ? t("alongRoute.bookNote", { start: shortDate(dates.start), end: shortDate(dates.end) })
          : t("alongRoute.bookMin", { n: minNights })}
      </p>
    </div>
  );
}
