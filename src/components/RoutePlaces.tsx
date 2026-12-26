// "Where to stop on the way" on a route page: our checked places near its line.
import { ArrowRight } from "lucide-react";
import OSM_META from "@/data/osm-places-meta.json";
import type { Lang } from "@/data/routes-content";
import { hrefWithLanguage } from "@/i18n/language";
import type { RoutePlace } from "@/lib/route-places";
import { Badges } from "./PlaceBadges";
import { PLACES_TEXT } from "./service-places-text";

const TEXT: Record<
  Lang,
  {
    title: string;
    lead: string;
    day: string;
    fromRoute: string;
    none: string;
    all: string;
  }
> = {
  es: {
    title: "Dónde parar por el camino",
    lead: "Lugares comprobados a menos de 10 km de la ruta, en el orden del viaje.",
    day: "Día",
    fromRoute: "km de la ruta",
    none: "En esta ruta todavía no tenemos lugares comprobados.",
    all: "Todos los lugares en el mapa",
  },
  en: {
    title: "Where to stop along the way",
    lead: "Checked places within 10 km of the route, in driving order.",
    day: "Day",
    fromRoute: "km from the route",
    none: "We have no checked places on this route yet.",
    all: "All places on the map",
  },
  de: {
    title: "Wo du unterwegs halten kannst",
    lead: "Geprüfte Orte höchstens 10 km von der Route, in Fahrtrichtung sortiert.",
    day: "Tag",
    fromRoute: "km von der Route",
    none: "Auf dieser Route haben wir noch keine geprüften Orte.",
    all: "Alle Orte auf der Karte",
  },
  it: {
    title: "Dove fermarsi lungo il percorso",
    lead: "Luoghi verificati entro 10 km dall'itinerario, nell'ordine di viaggio.",
    day: "Giorno",
    fromRoute: "km dall'itinerario",
    none: "Su questo itinerario non abbiamo ancora luoghi verificati.",
    all: "Tutti i luoghi sulla mappa",
  },
  nl: {
    title: "Waar je onderweg kunt stoppen",
    lead: "Gecontroleerde plekken binnen 10 km van de route, in rijvolgorde.",
    day: "Dag",
    fromRoute: "km van de route",
    none: "Op deze route hebben we nog geen gecontroleerde plekken.",
    all: "Alle plekken op de kaart",
  },
  ru: {
    title: "Где остановиться по пути",
    lead: "Проверенные места не дальше 10 км от маршрута, по ходу поездки.",
    day: "День",
    fromRoute: "км от маршрута",
    none: "На этом маршруте проверенных мест пока нет.",
    all: "Все места на карте",
  },
  uk: {
    title: "Де зупинитися дорогою",
    lead: "Перевірені місця не далі 10 км від маршруту, за ходом поїздки.",
    day: "День",
    fromRoute: "км від маршруту",
    none: "На цьому маршруті перевірених місць поки немає.",
    all: "Усі місця на карті",
  },
};

export function RoutePlaces({
  slug,
  lang,
  places,
}: {
  slug: string;
  lang: Lang;
  places: RoutePlace[];
}) {
  const t = TEXT[lang] ?? TEXT.es;
  const pt = PLACES_TEXT[lang] ?? PLACES_TEXT.es;
  // The list comes in driving order, so the days only grow; no days = one group.
  const days = [...new Set(places.map((p) => p.day))];
  // With nothing of ours to show, the map is worth a visit only with the OpenStreetMap layer.
  const map = places.length
    ? `/mapa?r=${slug}`
    : OSM_META.count > 0
      ? `/mapa?r=${slug}&o=1`
      : null;

  return (
    <section className="mt-20">
      <h2 className="font-display text-2xl sm:text-3xl text-foreground mb-3">{t.title}</h2>
      <p className="text-sm text-muted-foreground">{places.length ? t.lead : t.none}</p>
      {days.map((day) => (
        <div key={day ?? 0} className="mt-6">
          {day !== null && (
            <h3 className="font-display text-lg text-foreground mb-3">
              {t.day} {day}
            </h3>
          )}
          <ul className="grid gap-2 sm:grid-cols-2">
            {places
              .filter((p) => p.day === day)
              .map((p) => (
                <li
                  key={p.id}
                  className="relative min-w-0 rounded-2xl border border-border/60 bg-surface p-3 hover:border-primary/60 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary"
                >
                  <a
                    href={hrefWithLanguage(`/mapa?place=${p.id}&r=${slug}`, lang)}
                    className="text-sm font-semibold text-foreground after:absolute after:inset-0 focus:outline-none"
                  >
                    {p.name}
                  </a>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {p.town} · {p.off.toFixed(p.off < 10 ? 1 : 0)} {t.fromRoute}
                  </p>
                  <Badges p={p} pt={pt} />
                </li>
              ))}
          </ul>
        </div>
      ))}
      {map && (
        <p className="mt-6 text-sm">
          <a
            href={hrefWithLanguage(map, lang)}
            className="inline-flex items-center gap-1.5 text-primary underline underline-offset-4 hover:brightness-110"
          >
            {t.all} <ArrowRight className="h-4 w-4" />
          </a>
        </p>
      )}
    </section>
  );
}
