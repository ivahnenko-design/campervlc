// "Where to stop on the way" on a route page: our checked places near its line.
import { Fragment } from "react";
import { ArrowRight } from "lucide-react";
import OSM_META from "@/data/osm-places-meta.json";
import type { Lang } from "@/data/routes-content";
import { hrefWithLanguage } from "@/i18n/language";
import type { RoutePlace, RoutePlacesData } from "@/lib/route-places";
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
    coverage: string;
    emptyDay: string;
    passing: (days: string) => string;
    osm: string;
    gap: (km: number) => string;
  }
> = {
  es: {
    title: "Dónde parar por el camino",
    lead: "Lugares comprobados a menos de 10 km de la ruta, en el orden del viaje.",
    day: "Día",
    fromRoute: "km de la ruta en línea recta",
    none: "En esta ruta todavía no tenemos lugares comprobados.",
    all: "Todos los lugares en el mapa",
    coverage: "Hemos comprobado lugares alrededor de Valencia y Alicante. En los tramos lejanos, mira el mapa de OpenStreetMap.",
    emptyDay: "Este día no tenemos lugares comprobados por el camino.",
    passing: (d) => `Este día se pasa junto a lugares ya citados (día ${d}).`,
    osm: "Lugares de OpenStreetMap en el mapa",
    gap: (n) => `En los siguientes ${n} km no tenemos lugares comprobados.`,
  },
  en: {
    title: "Where to stop along the way",
    lead: "Checked places within 10 km of the route, in driving order.",
    day: "Day",
    fromRoute: "km from the route in a straight line",
    none: "We have no checked places on this route yet.",
    all: "All places on the map",
    coverage: "We have checked places around Valencia and Alicante. For the stretches far from them, see the OpenStreetMap map.",
    emptyDay: "We have no checked places along the way on this day.",
    passing: (d) => `This day drives past places already listed (day ${d}).`,
    osm: "OpenStreetMap places on the map",
    gap: (n) => `No checked places for the next ${n} km.`,
  },
  de: {
    title: "Wo du unterwegs halten kannst",
    lead: "Geprüfte Orte höchstens 10 km von der Route, in Fahrtrichtung sortiert.",
    day: "Tag",
    fromRoute: "km Luftlinie von der Route",
    none: "Auf dieser Route haben wir noch keine geprüften Orte.",
    all: "Alle Orte auf der Karte",
    coverage: "Wir haben Orte rund um Valencia und Alicante geprüft. Für weiter entfernte Abschnitte nutze die Karte von OpenStreetMap.",
    emptyDay: "Für diesen Tag haben wir keine geprüften Orte an der Strecke.",
    passing: (d) => `An diesem Tag kommst du an Orten vorbei, die oben schon stehen (Tag ${d}).`,
    osm: "Orte aus OpenStreetMap auf der Karte",
    gap: (n) => `Auf den nächsten ${n} km gibt es keine geprüften Orte.`,
  },
  it: {
    title: "Dove fermarsi lungo il percorso",
    lead: "Luoghi verificati entro 10 km dall'itinerario, nell'ordine di viaggio.",
    day: "Giorno",
    fromRoute: "km dall'itinerario in linea d'aria",
    none: "Su questo itinerario non abbiamo ancora luoghi verificati.",
    all: "Tutti i luoghi sulla mappa",
    coverage: "Abbiamo verificato i luoghi intorno a Valencia e Alicante. Per i tratti lontani guarda la mappa di OpenStreetMap.",
    emptyDay: "Per questo giorno non abbiamo luoghi verificati lungo la strada.",
    passing: (d) => `In questo giorno si passa accanto a luoghi già indicati (giorno ${d}).`,
    osm: "Luoghi di OpenStreetMap sulla mappa",
    gap: (n) => `Nei prossimi ${n} km non abbiamo luoghi verificati.`,
  },
  nl: {
    title: "Waar je onderweg kunt stoppen",
    lead: "Gecontroleerde plekken binnen 10 km van de route, in rijvolgorde.",
    day: "Dag",
    fromRoute: "km hemelsbreed van de route",
    none: "Op deze route hebben we nog geen gecontroleerde plekken.",
    all: "Alle plekken op de kaart",
    coverage: "We hebben plekken rond Valencia en Alicante gecontroleerd. Kijk voor de stukken verder weg op de kaart van OpenStreetMap.",
    emptyDay: "Voor deze dag hebben we geen gecontroleerde plekken langs de weg.",
    passing: (d) => `Op deze dag rijd je langs plekken die al genoemd zijn (dag ${d}).`,
    osm: "Plekken uit OpenStreetMap op de kaart",
    gap: (n) => `De volgende ${n} km hebben we geen gecontroleerde plekken.`,
  },
  pl: {
    title: "Gdzie zatrzymać się po drodze",
    lead: "Sprawdzone miejsca mniej niż 10 km od trasy, w kolejności podróży.",
    day: "Dzień",
    fromRoute: "km od trasy w linii prostej",
    none: "Na tej trasie nie mamy jeszcze sprawdzonych miejsc.",
    all: "Wszystkie miejsca na mapie",
    coverage: "Sprawdziliśmy miejsca w okolicach Walencji i Alicante. Na dalszych odcinkach zajrzyj na mapę OpenStreetMap.",
    emptyDay: "Tego dnia nie mamy po drodze sprawdzonych miejsc.",
    passing: (d) => `Tego dnia trasa mija miejsca podane już wcześniej (dzień ${d}).`,
    osm: "Miejsca z OpenStreetMap na mapie",
    gap: (n) => `Na kolejnych ${n} km nie mamy sprawdzonych miejsc.`,
  },
  fr: {
    title: "Où s'arrêter en chemin",
    lead: "Lieux vérifiés à moins de 10 km de l'itinéraire, dans l'ordre du voyage.",
    day: "Jour",
    fromRoute: "km de l'itinéraire à vol d'oiseau",
    none: "Nous n'avons pas encore de lieux vérifiés sur cet itinéraire.",
    all: "Tous les lieux sur la carte",
    coverage: "Nous avons vérifié des lieux autour de Valence et d'Alicante. Pour les étapes plus éloignées, regardez la carte OpenStreetMap.",
    emptyDay: "Ce jour-là, nous n'avons pas de lieux vérifiés en chemin.",
    passing: (d) => `Ce jour-là, vous passez près de lieux déjà cités (jour ${d}).`,
    osm: "Lieux OpenStreetMap sur la carte",
    gap: (n) => `Sur les ${n} km suivants, nous n'avons pas de lieux vérifiés.`,
  },
  ru: {
    title: "Где остановиться по пути",
    lead: "Проверенные места не дальше 10 км от маршрута, по ходу поездки.",
    day: "День",
    fromRoute: "км от маршрута по прямой",
    none: "На этом маршруте проверенных мест пока нет.",
    all: "Все места на карте",
    coverage: "Мы проверили места вокруг Валенсии и Аликанте. На дальних участках смотрите карту OpenStreetMap.",
    emptyDay: "В этот день проверенных мест по пути нет.",
    passing: (d) => `В этот день дорога идёт мимо мест, уже названных выше (день ${d}).`,
    osm: "Места OpenStreetMap на карте",
    gap: (n) => `Дальше ${n} км проверенных мест нет.`,
  },
  uk: {
    title: "Де зупинитися дорогою",
    lead: "Перевірені місця не далі 10 км від маршруту, за ходом поїздки.",
    day: "День",
    fromRoute: "км від маршруту по прямій",
    none: "На цьому маршруті перевірених місць поки немає.",
    all: "Усі місця на карті",
    coverage: "Ми перевірили місця навколо Валенсії та Аліканте. На дальніх ділянках дивіться карту OpenStreetMap.",
    emptyDay: "Цього дня перевірених місць по дорозі немає.",
    passing: (d) => `Цього дня дорога йде повз місця, вже названі вище (день ${d}).`,
    osm: "Місця OpenStreetMap на карті",
    gap: (n) => `Далі ${n} км перевірених місць немає.`,
  },
};

export function RoutePlaces({
  slug,
  lang,
  data,
}: {
  slug: string;
  lang: Lang;
  data: RoutePlacesData;
}) {
  const t = TEXT[lang] ?? TEXT.es;
  const pt = PLACES_TEXT[lang] ?? PLACES_TEXT.es;
  const { places, emptyDays, gaps } = data;
  // A route with days shows each of them, the empty ones too; without days, one group.
  const days = [...new Set([...places.map((p) => p.day), ...emptyDays.map((e) => e.day)])].sort(
    (a, b) => (a ?? 0) - (b ?? 0),
  );
  const osm = OSM_META.count > 0 ? `/mapa?r=${slug}&o=1` : null;
  // With nothing of ours to show, the map is worth a visit only with the OpenStreetMap layer.
  const map = places.length ? `/mapa?r=${slug}` : osm;
  const link = "text-primary underline underline-offset-4 hover:brightness-110";

  const card = (p: RoutePlace) => (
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
  );

  return (
    <section className="mt-20">
      <h2 className="font-display text-2xl sm:text-3xl text-foreground mb-3">{t.title}</h2>
      {places.length ? (
        <>
          {/* The second sentence sends to the OpenStreetMap layer: only once its data is there. */}
          <p className="text-sm text-foreground mb-1">
            {osm ? t.coverage : t.coverage.split(/(?<=\.)\s/)[0]}
          </p>
          <p className="text-sm text-muted-foreground">{t.lead}</p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">{t.none}</p>
      )}
      {places.length > 0 &&
        days.map((day) => {
          const empty = emptyDays.find((e) => e.day === day);
          return (
            <div key={day ?? 0} className="mt-6">
              {day !== null && (
                <h3 className="font-display text-lg text-foreground mb-3">
                  {t.day} {day}
                </h3>
              )}
              {empty ? (
                <p className="text-sm text-muted-foreground">
                  {empty.passed.length ? t.passing(empty.passed.join(", ")) : t.emptyDay}
                  {osm && (
                    <>
                      {" "}
                      <a href={hrefWithLanguage(osm, lang)} className={link}>
                        {t.osm}
                      </a>
                    </>
                  )}
                </p>
              ) : (
                <ul className="grid gap-2 sm:grid-cols-2">
                  {places.map((p, i) =>
                    p.day !== day ? null : (
                      <Fragment key={p.id}>
                        {card(p)}
                        {gaps
                          .filter((g) => g.after === i)
                          .map((g) => (
                            <li
                              key={g.km}
                              className="rounded-xl border border-dashed border-border px-3 py-2 text-sm text-muted-foreground sm:col-span-2"
                            >
                              {t.gap(g.km)}
                            </li>
                          ))}
                      </Fragment>
                    ),
                  )}
                </ul>
              )}
            </div>
          );
        })}
      {map && (
        <p className="mt-6 text-sm">
          <a
            href={hrefWithLanguage(map, lang)}
            className={`inline-flex items-center gap-1.5 ${link}`}
          >
            {t.all} <ArrowRight className="h-4 w-4" />
          </a>
        </p>
      )}
    </section>
  );
}
