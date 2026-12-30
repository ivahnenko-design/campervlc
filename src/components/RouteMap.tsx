import { BOX_OPTIONS, boxImage, googleLook, setSatellite } from "@/lib/map-look";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ExternalLink, Navigation, Star, X } from "lucide-react";
import type { Lang } from "@/data/routes-content";
import { PLACES_TEXT } from "./service-places-text";
import { Img } from "./Img";

/**
 * Interactive map of a route article: the driving line, the stops of the article
 * and the motorhome areas, campsites, dump stations and water points along it.
 * Data: src/data/route-maps/<slug>.json, built by scripts/route-map.mjs
 * (OpenStreetMap). The map library and the data load only when the map scrolls
 * into view, so the article itself stays light.
 */

// "free" and "day" are split out on the map: a stopover marked free of charge, and an ordinary
// car park where motorhomes are allowed. In the data a free stopover is an "area" with f = 0.
type Kind = "free" | "area" | "day" | "sight" | "camping" | "dump" | "water";
const kindOf = (p: { k: Kind; f?: 0 | 1 }): Kind => (p.k === "area" && p.f === 0 ? "free" : p.k);
// "Waste disposal" lists every place where a motorhome can empty its tanks and cassette:
// the stand-alone service points and the areas and campsites with one (owner, 2026-12-08:
// the filter showed 2 points while the list under the map named 30).
const canDump = (p: { k: Kind; d?: 1 | number }): boolean => p.k === "dump" || !!p.d;
interface Poi {
  k: Kind;
  n: string;
  p: [number, number];
  f?: 0 | 1;
  d?: 1;
  w?: 1;
  c?: number;
  ch?: string;
  ms?: string;
  h?: string;
  u?: string;
  e?: 1;
  t?: 1;
  s?: 1;
}
interface Stop {
  n: string;
  p: [number, number];
  t: string;
  day?: number;
}
interface RouteMapData {
  slug: string;
  km: number;
  line: [number, number][];
  stops: Stop[];
  pois: Poi[];
  picks?: Pick[];
}
/** A place the article recommends by name, with our own one-line note. */
interface Pick extends Omit<Partial<Poi>, "k" | "n" | "p"> {
  n: string;
  p: [number, number];
  k: "area" | "camping" | "sight";
  note: Record<Lang, string>;
  /** Photo of the place or the town around it, with its Wikimedia credit. */
  img?: string;
  cr?: string;
  cu?: string;
}

const LOADERS = import.meta.glob<{ default: RouteMapData }>("../data/route-maps/*.json");
const loaderFor = (slug: string) => LOADERS[`../data/route-maps/${slug}.json`];
export const hasRouteMap = (slug: string) => !!loaderFor(slug);

const KINDS: Kind[] = ["free", "area", "day", "sight", "camping", "dump", "water"];
const COLOR: Record<Kind, string> = {
  free: "#34d399",
  area: "#facc15",
  sight: "#f8fafc",
  day: "#93c5fd",
  camping: "#a78bfa",
  dump: "#fb7185",
  water: "#38bdf8",
};
const AMBER = "#F4A827";

const TEXT: Record<
  Lang,
  {
    title: string;
    lead: string;
    stops: string;
    kinds: Record<Kind, string>;
    free: string;
    paid: string;
    dump: string;
    water: string;
    places: string;
    go: string;
    loading: string;
    hint: string;
    source: string;
    show: string;
    viewMap: string;
    viewSat: string;
    dayHint: string;
    maxStay: string;
    picksTitle: string;
    sight: string;
    areaTitle: string;
    power: string;
    toilets: string;
    showers: string;
    hours: string;
    site: string;
    reviews: string;
    stop: string;
    close: string;
  }
> = {
  es: {
    viewMap: "Mapa",
    viewSat: "Satélite",
    dayHint:
      "Aparcamiento donde se admiten autocaravanas. Para pasar la noche, mira la señalización.",
    maxStay: "Estancia máxima",
    picksTitle: "Recomendado en la ruta",
    sight: "Qué ver",
    areaTitle: "Mapa de áreas de autocaravanas, agua y vaciado",
    show: "Mostrar en el mapa",
    power: "electricidad",
    toilets: "aseos",
    showers: "duchas",
    hours: "Horario",
    site: "Web",
    reviews: "Fotos y opiniones en Google Maps",
    stop: "Parada",
    close: "Cerrar",
    title: "Mapa de la ruta: áreas, agua y vaciado",
    lead: "Toca un punto para ver qué hay y abrir la navegación. Los filtros muestran u ocultan cada tipo de lugar.",
    stops: "Paradas",
    kinds: {
      free: "Áreas gratuitas",
      area: "Áreas de pago",
      sight: "Qué ver",
      day: "Aparcamientos para autocaravanas (de día)",
      camping: "Campings",
      dump: "Vaciado de aguas",
      water: "Agua potable",
    },
    free: "Gratis",
    paid: "De pago",
    dump: "vaciado",
    water: "agua",
    places: "plazas",
    go: "Cómo llegar",
    loading: "Cargando el mapa…",
    hint: "Usa dos dedos para mover el mapa",
    source:
      "Áreas y puntos de servicio: OpenStreetMap. Comprueba horarios y precios antes de llegar.",
  },
  en: {
    viewMap: "Map",
    viewSat: "Satellite",
    dayHint: "Car park where motorhomes are allowed. For overnight stays, check the signs.",
    maxStay: "Maximum stay",
    picksTitle: "Recommended on the route",
    sight: "Sight",
    areaTitle: "Map of motorhome stopovers, water and waste points",
    show: "Show on the map",
    power: "electricity",
    toilets: "toilets",
    showers: "showers",
    hours: "Hours",
    site: "Website",
    reviews: "Photos and reviews on Google Maps",
    stop: "Stop",
    close: "Close",
    title: "Route map: stopovers, water and waste points",
    lead: "Tap a point to see what is there and open directions. The filters show or hide each kind of place.",
    stops: "Stops",
    kinds: {
      free: "Free stopovers",
      area: "Paid stopovers",
      sight: "Sights",
      day: "Car parks for motorhomes (daytime)",
      camping: "Campsites",
      dump: "Waste disposal",
      water: "Drinking water",
    },
    free: "Free",
    paid: "Paid",
    dump: "waste disposal",
    water: "water",
    places: "pitches",
    go: "Directions",
    loading: "Loading the map…",
    hint: "Use two fingers to move the map",
    source:
      "Stopovers and service points: OpenStreetMap. Check opening times and prices before you arrive.",
  },
  de: {
    viewMap: "Karte",
    viewSat: "Satellit",
    dayHint: "Parkplatz, auf dem Wohnmobile erlaubt sind. Für die Nacht die Beschilderung prüfen.",
    maxStay: "Höchstparkdauer",
    picksTitle: "Empfohlen auf der Route",
    sight: "Sehenswert",
    areaTitle: "Karte der Stellplätze, Wasser- und Entsorgungspunkte",
    show: "Auf der Karte zeigen",
    power: "Strom",
    toilets: "WC",
    showers: "Duschen",
    hours: "Öffnungszeiten",
    site: "Website",
    reviews: "Fotos und Bewertungen auf Google Maps",
    stop: "Etappe",
    close: "Schließen",
    title: "Routenkarte: Stellplätze, Wasser und Entsorgung",
    lead: "Tippe auf einen Punkt, um Details zu sehen und die Navigation zu öffnen. Mit den Filtern blendest du jede Art von Ort ein oder aus.",
    stops: "Etappen",
    kinds: {
      free: "Kostenlose Stellplätze",
      area: "Kostenpflichtige Stellplätze",
      sight: "Sehenswürdigkeiten",
      day: "Parkplätze für Wohnmobile (tagsüber)",
      camping: "Campingplätze",
      dump: "Entsorgung",
      water: "Trinkwasser",
    },
    free: "Kostenlos",
    paid: "Kostenpflichtig",
    dump: "Entsorgung",
    water: "Wasser",
    places: "Plätze",
    go: "Route",
    loading: "Karte wird geladen…",
    hint: "Karte mit zwei Fingern bewegen",
    source:
      "Stellplätze und Servicepunkte: OpenStreetMap. Öffnungszeiten und Preise vor der Ankunft prüfen.",
  },
  it: {
    viewMap: "Mappa",
    viewSat: "Satellite",
    dayHint: "Parcheggio dove i camper sono ammessi. Per la notte controlla la segnaletica.",
    maxStay: "Sosta massima",
    picksTitle: "Consigliato lungo l'itinerario",
    sight: "Da vedere",
    areaTitle: "Mappa di aree di sosta, acqua e scarico",
    show: "Mostra sulla mappa",
    power: "elettricità",
    toilets: "bagni",
    showers: "docce",
    hours: "Orari",
    site: "Sito",
    reviews: "Foto e recensioni su Google Maps",
    stop: "Tappa",
    close: "Chiudi",
    title: "Mappa dell'itinerario: aree di sosta, acqua e scarico",
    lead: "Tocca un punto per vedere cosa c'è e aprire la navigazione. I filtri mostrano o nascondono ogni tipo di luogo.",
    stops: "Tappe",
    kinds: {
      free: "Aree gratuite",
      area: "Aree a pagamento",
      sight: "Da vedere",
      day: "Parcheggi per camper (di giorno)",
      camping: "Campeggi",
      dump: "Scarico acque",
      water: "Acqua potabile",
    },
    free: "Gratis",
    paid: "A pagamento",
    dump: "scarico",
    water: "acqua",
    places: "posti",
    go: "Indicazioni",
    loading: "Caricamento della mappa…",
    hint: "Usa due dita per muovere la mappa",
    source:
      "Aree di sosta e punti di servizio: OpenStreetMap. Controlla orari e prezzi prima di arrivare.",
  },
  nl: {
    viewMap: "Kaart",
    viewSat: "Satelliet",
    dayHint: "Parkeerplaats waar campers zijn toegestaan. Controleer voor overnachten de borden.",
    maxStay: "Maximale parkeerduur",
    picksTitle: "Aanbevolen op de route",
    sight: "Bezienswaardigheid",
    areaTitle: "Kaart met camperplaatsen, water en loospunten",
    show: "Toon op de kaart",
    power: "stroom",
    toilets: "toiletten",
    showers: "douches",
    hours: "Openingstijden",
    site: "Website",
    reviews: "Foto's en reviews op Google Maps",
    stop: "Stop",
    close: "Sluiten",
    title: "Routekaart: camperplaatsen, water en lozen",
    lead: "Tik op een punt om te zien wat er is en de navigatie te openen. Met de filters toon of verberg je elk type plek.",
    stops: "Stops",
    kinds: {
      free: "Gratis camperplaatsen",
      area: "Betaalde camperplaatsen",
      sight: "Bezienswaardigheden",
      day: "Parkeerplaatsen voor campers (overdag)",
      camping: "Campings",
      dump: "Loospunten",
      water: "Drinkwater",
    },
    free: "Gratis",
    paid: "Betaald",
    dump: "lozen",
    water: "water",
    places: "plaatsen",
    go: "Route",
    loading: "Kaart laden…",
    hint: "Gebruik twee vingers om de kaart te bewegen",
    source:
      "Camperplaatsen en servicepunten: OpenStreetMap. Controleer openingstijden en prijzen voordat je aankomt.",
  },
  pl: {
    viewMap: "Mapa",
    viewSat: "Satelita",
    dayHint:
      "Parking, na który mogą wjechać kampery. Jeśli chcesz tu nocować, sprawdź znaki.",
    maxStay: "Maksymalny postój",
    picksTitle: "Polecane na trasie",
    sight: "Co zobaczyć",
    areaTitle: "Mapa kamperparków, wody i zrzutu ścieków",
    show: "Pokaż na mapie",
    power: "electricidad",
    toilets: "aseos",
    showers: "duchas",
    hours: "Godziny otwarcia",
    site: "Strona www",
    reviews: "Zdjęcia i opinie w Google Maps",
    stop: "Postój",
    close: "Zamknij",
    title: "Mapa trasy: kamperparki, woda i zrzut ścieków",
    lead: "Dotknij punktu, żeby zobaczyć, co tam jest, i włączyć nawigację. Filtry pokazują lub ukrywają poszczególne rodzaje miejsc.",
    stops: "Postoje",
    kinds: {
      free: "Bezpłatne kamperparki",
      area: "Płatne kamperparki",
      sight: "Co zobaczyć",
      day: "Parkingi dla kamperów (w dzień)",
      camping: "Kempingi",
      dump: "Zrzut ścieków",
      water: "Woda pitna",
    },
    free: "Bezpłatnie",
    paid: "Płatne",
    dump: "vaciado",
    water: "agua",
    places: "plazas",
    go: "Jak dojechać",
    loading: "Ładowanie mapy…",
    hint: "Przesuwaj mapę dwoma palcami",
    source:
      "Kamperparki i punkty serwisowe: OpenStreetMap. Przed przyjazdem sprawdź godziny i ceny.",
  },
  fr: {
    viewMap: "Carte",
    viewSat: "Satellite",
    dayHint:
      "Parking où les camping-cars sont admis. Pour y passer la nuit, regardez les panneaux.",
    maxStay: "Durée maximale",
    picksTitle: "Recommandé sur l'itinéraire",
    sight: "À voir",
    areaTitle: "Carte des aires de camping-car, de l'eau et de la vidange",
    show: "Afficher sur la carte",
    power: "electricidad",
    toilets: "aseos",
    showers: "duchas",
    hours: "Horaires",
    site: "Site web",
    reviews: "Photos et avis sur Google Maps",
    stop: "Étape",
    close: "Fermer",
    title: "Carte de l'itinéraire : aires, eau et vidange",
    lead: "Touchez un point pour voir ce qu'il propose et ouvrir la navigation. Les filtres affichent ou masquent chaque type de lieu.",
    stops: "Étapes",
    kinds: {
      free: "Aires gratuites",
      area: "Aires payantes",
      sight: "À voir",
      day: "Parkings pour camping-cars (de jour)",
      camping: "Campings",
      dump: "Vidange",
      water: "Eau potable",
    },
    free: "Gratuit",
    paid: "Payant",
    dump: "vaciado",
    water: "agua",
    places: "plazas",
    go: "Y aller",
    loading: "Chargement de la carte…",
    hint: "Utilisez deux doigts pour déplacer la carte",
    source:
      "Aires et points de service : OpenStreetMap. Vérifiez les horaires et les prix avant d'arriver.",
  },
  ru: {
    viewMap: "Карта",
    viewSat: "Спутник",
    dayHint: "Парковка, где разрешены автодомы. Можно ли ночевать, смотрите по знакам на месте.",
    maxStay: "Максимальное время",
    picksTitle: "Рекомендуем на маршруте",
    sight: "Что посмотреть",
    areaTitle: "Карта стоянок, воды и слива",
    show: "Показать на карте",
    power: "электричество",
    toilets: "туалеты",
    showers: "душ",
    hours: "Часы работы",
    site: "Сайт",
    reviews: "Фото и отзывы в Google Maps",
    stop: "Остановка",
    close: "Закрыть",
    title: "Карта маршрута: стоянки, вода и слив",
    lead: "Нажмите на точку, чтобы увидеть, что там есть, и открыть навигацию. Фильтры показывают и скрывают каждый тип мест.",
    stops: "Остановки",
    kinds: {
      free: "Бесплатные стоянки",
      area: "Платные стоянки",
      sight: "Достопримечательности",
      day: "Парковки для автодомов (днём)",
      camping: "Кемпинги",
      dump: "Слив воды",
      water: "Питьевая вода",
    },
    free: "Бесплатно",
    paid: "Платно",
    dump: "слив",
    water: "вода",
    places: "мест",
    go: "Проложить маршрут",
    loading: "Загружаем карту…",
    hint: "Двигайте карту двумя пальцами",
    source: "Стоянки и сервисные точки: OpenStreetMap. Проверяйте часы работы и цены до приезда.",
  },
  uk: {
    viewMap: "Карта",
    viewSat: "Супутник",
    dayHint: "Парковка, де дозволені автодоми. Чи можна ночувати, дивіться за знаками на місці.",
    maxStay: "Максимальний час",
    picksTitle: "Радимо на маршруті",
    sight: "Що подивитися",
    areaTitle: "Карта стоянок, води та зливу",
    show: "Показати на карті",
    power: "електрика",
    toilets: "туалети",
    showers: "душ",
    hours: "Години роботи",
    site: "Сайт",
    reviews: "Фото й відгуки в Google Maps",
    stop: "Зупинка",
    close: "Закрити",
    title: "Карта маршруту: стоянки, вода і злив",
    lead: "Натисніть на точку, щоб побачити, що там є, і відкрити навігацію. Фільтри показують і ховають кожен тип місць.",
    stops: "Зупинки",
    kinds: {
      free: "Безкоштовні стоянки",
      area: "Платні стоянки",
      sight: "Визначні місця",
      day: "Парковки для автодомів (удень)",
      camping: "Кемпінги",
      dump: "Злив води",
      water: "Питна вода",
    },
    free: "Безкоштовно",
    paid: "Платно",
    dump: "злив",
    water: "вода",
    places: "місць",
    go: "Прокласти маршрут",
    loading: "Завантажуємо карту…",
    hint: "Рухайте карту двома пальцями",
    source:
      "Стоянки й сервісні точки: OpenStreetMap. Перевіряйте години роботи та ціни до приїзду.",
  },
};

/** Round badge with a white pictogram, drawn once per kind and used as the map icon. */
function badge(kind: Kind | "stop" | "sight", color: string): ImageData {
  const S = 64;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.beginPath();
  g.arc(32, 32, 27, 0, Math.PI * 2);
  g.fillStyle = color;
  g.fill();
  g.lineWidth = 5;
  g.strokeStyle = "#0D1B2A";
  g.stroke();
  g.fillStyle = g.strokeStyle = "#0D1B2A";
  g.lineWidth = 5;
  g.lineCap = g.lineJoin = "round";
  if (kind === "area" || kind === "free" || kind === "day") {
    g.font = "bold 36px Arial, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("P", 32, 34);
  } else if (kind === "camping") {
    g.beginPath();
    g.moveTo(15, 45);
    g.lineTo(32, 17);
    g.lineTo(49, 45);
    g.closePath();
    g.stroke();
    g.beginPath();
    g.moveTo(32, 45);
    g.lineTo(32, 33);
    g.stroke();
  } else if (kind === "dump") {
    g.beginPath();
    g.moveTo(32, 15);
    g.lineTo(32, 37);
    g.moveTo(22, 28);
    g.lineTo(32, 38);
    g.lineTo(42, 28);
    g.moveTo(19, 47);
    g.lineTo(45, 47);
    g.stroke();
  } else if (kind === "sight") {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 8 : 18;
      const a = (Math.PI / 5) * i - Math.PI / 2;
      g[i ? "lineTo" : "moveTo"](32 + r * Math.cos(a), 33 + r * Math.sin(a));
    }
    g.closePath();
    g.fill();
  } else if (kind === "water") {
    g.beginPath();
    g.moveTo(32, 14);
    g.bezierCurveTo(44, 28, 46, 34, 46, 38);
    g.arc(32, 38, 14, 0, Math.PI);
    g.bezierCurveTo(18, 34, 20, 28, 32, 14);
    g.fill();
  }
  return g.getImageData(0, 0, S, S);
}

const SIGHT = "#f8fafc";
const pickKind = (x: Pick): Kind => (x.k === "sight" ? "sight" : kindOf({ k: x.k, f: x.f }));
/** The same badge as on the map, as an image for the legend. */
function badgeUrl(kind: Kind | "stop", color: string): string {
  const img = badge(kind, color);
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  c.getContext("2d")!.putImageData(img, 0, 0);
  return c.toDataURL();
}

interface Picked {
  kind: Kind | "stop" | "sight";
  note?: string;
  img?: string;
  cr?: string;
  cu?: string;
  at: [number, number];
  name: string;
  poi?: Omit<Partial<Poi>, "k">;
  index?: string;
}

export function RouteMap({
  slug,
  lang,
  area = false,
}: {
  slug: string;
  lang: Lang;
  area?: boolean;
}) {
  const tx = TEXT[lang] ?? TEXT.es;
  // A map of an area (no route line) sits inside a guide column and has its own title.
  const title = area ? tx.areaTitle : tx.title;
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("maplibre-gl").Map | null>(null);
  const [data, setData] = useState<RouteMapData | null>(null);
  const [ready, setReady] = useState(false);
  const [off, setOff] = useState<Record<string, boolean>>({ camping: true, water: true });
  const hiddenAtStart = (k: Kind) => k === "camping" || k === "water";
  const [picked, setPicked] = useState<Picked | null>(null);
  const [sat, setSat] = useState(false);
  const [icons, setIcons] = useState<Record<string, string>>({});
  useEffect(() => {
    setIcons(
      Object.fromEntries([
        ["stops", badgeUrl("stop", AMBER)],
        ["picks", badgeUrl("sight", "#e2e8f0")],
        ...KINDS.map((k) => [k, badgeUrl(k, COLOR[k])]),
      ]),
    );
  }, []);
  const flyTo = useRef<(at: [number, number]) => void>(() => {});

  const counts = useMemo(() => {
    const c: Record<Kind, number> = {
      free: 0,
      area: 0,
      day: 0,
      sight: 0,
      camping: 0,
      dump: 0,
      water: 0,
    };
    data?.pois.forEach((p) => {
      if (p.k !== "dump") c[kindOf(p)]++;
      if (canDump(p)) c.dump++;
    });
    return c;
  }, [data]);

  // Build the map once it is close to the viewport.
  useEffect(() => {
    const el = box.current;
    const load = loaderFor(slug);
    if (!el || !load) return;
    let dead = false;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        void (async () => {
          const [maplibregl, { default: d }, { default: workerUrl }] = await Promise.all([
            import("maplibre-gl"),
            load(),
            // The bundler has to emit the worker itself: the library cannot find it next to a bundled chunk.
            import("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url"),
            import("maplibre-gl/dist/maplibre-gl.css"),
          ]);
          if (dead) return;
          maplibregl.setWorkerUrl(workerUrl);
          setData(d);
          const b = new maplibregl.LngLatBounds();
          // A map of an area has no driving line: frame its places instead.
          (d.line.length
            ? d.line
            : [...d.pois.map((x) => x.p), ...d.stops.map((x) => x.p)]
          ).forEach((p) => b.extend(p));
          const map = new maplibregl.Map({
            container: el,
            style: "https://tiles.openfreemap.org/styles/fiord",
            bounds: b,
            fitBoundsOptions: { padding: 36 },
            cooperativeGestures: true,
            attributionControl: { compact: true },
          });
          mapRef.current = map;
          map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
          map.addControl(new maplibregl.FullscreenControl(), "top-right");

          map.on("load", () => {
            if (dead) return;
            googleLook(map, lang);
            if (d.line.length) {
              map.addSource("rm-line", {
                type: "geojson",
                data: {
                  type: "Feature",
                  properties: {},
                  geometry: { type: "LineString", coordinates: d.line },
                },
              });
              map.addLayer({
                id: "rm-line-case",
                type: "line",
                source: "rm-line",
                layout: { "line-cap": "round", "line-join": "round" },
                paint: { "line-color": "#0D1B2A", "line-width": 7, "line-opacity": 0.7 },
              });
              map.addLayer({
                id: "rm-line",
                type: "line",
                source: "rm-line",
                layout: { "line-cap": "round", "line-join": "round" },
                paint: { "line-color": AMBER, "line-width": 3.5 },
              });
            }

            // Least important kind first, so areas are drawn over water points.
            for (const k of [...KINDS].reverse()) {
              map.addImage(`rm-i-${k}`, badge(k, COLOR[k]), { pixelRatio: 2 });
              map.addSource(`rm-${k}`, {
                type: "geojson",
                data: {
                  type: "FeatureCollection",
                  features: d.pois
                    .filter((p) => (k === "dump" ? canDump(p) : kindOf(p) === k))
                    .map((p) => ({
                      type: "Feature" as const,
                      properties: { ...p, p: undefined },
                      geometry: { type: "Point" as const, coordinates: p.p },
                    })),
                },
              });
              map.addLayer({
                id: `rm-${k}`,
                type: "symbol",
                source: `rm-${k}`,
                layout: {
                  visibility: hiddenAtStart(k) ? "none" : "visible",
                  "icon-image": `rm-i-${k}`,
                  "icon-size": ["interpolate", ["linear"], ["zoom"], 5, 0.5, 9, 0.8, 13, 1.05],
                  // Icons that would pile up are thinned out until the visitor zooms in.
                  "icon-allow-overlap": ["step", ["zoom"], false, 9, true],
                  "icon-padding": 0,
                  "text-field": ["step", ["zoom"], "", 10.5, ["get", "n"]],
                  "text-font": ["Noto Sans Regular"],
                  "text-size": 12,
                  "text-offset": [0, 1.3],
                  "text-anchor": "top",
                  "text-optional": true,
                  "text-max-width": 9,
                },
                paint: {
                  "text-color": "#e8edf5",
                  "text-halo-color": "#0D1B2A",
                  "text-halo-width": 1.4,
                },
              });
              map.on("mouseenter", `rm-${k}`, () => (map.getCanvas().style.cursor = "pointer"));
              map.on("mouseleave", `rm-${k}`, () => (map.getCanvas().style.cursor = ""));
            }

            // Stops of the article, numbered in driving order.
            const stops = d.stops.filter((s) => s.t !== "end");
            map.addSource("rm-stops", {
              type: "geojson",
              data: {
                type: "FeatureCollection",
                features: stops.map((s, i) => ({
                  type: "Feature" as const,
                  properties: { n: s.n, i: String(i + 1) },
                  geometry: { type: "Point" as const, coordinates: s.p },
                })),
              },
            });
            map.addLayer({
              id: "rm-stops",
              type: "circle",
              source: "rm-stops",
              paint: {
                "circle-color": AMBER,
                "circle-radius": 12,
                "circle-stroke-color": "#0D1B2A",
                "circle-stroke-width": 2.5,
              },
            });
            map.addLayer({
              id: "rm-stops-n",
              type: "symbol",
              source: "rm-stops",
              layout: {
                "text-field": ["get", "i"],
                "text-font": ["Noto Sans Regular"],
                "text-size": 13,
                "text-allow-overlap": true,
                "text-ignore-placement": true,
              },
              paint: { "text-color": "#0D1B2A" },
            });
            map.addLayer({
              id: "rm-stops-name",
              type: "symbol",
              source: "rm-stops",
              layout: {
                "text-field": ["get", "n"],
                "text-font": ["Noto Sans Regular"],
                "text-size": 13,
                "text-offset": [0, 1.5],
                "text-anchor": "top",
                "text-optional": true,
              },
              paint: {
                "text-color": "#ffffff",
                "text-halo-color": "#0D1B2A",
                "text-halo-width": 1.6,
              },
            });

            // Recommended places: bigger icons with their names always on.
            if (d.picks?.length) {
              if (!map.hasImage("rm-i-sight"))
                map.addImage("rm-i-sight", badge("sight", SIGHT), { pixelRatio: 2 });
              map.addSource("rm-picks", {
                type: "geojson",
                data: {
                  type: "FeatureCollection",
                  features: d.picks.map((x, i) => ({
                    type: "Feature" as const,
                    properties: { i, n: x.n, icon: `rm-i-${pickKind(x)}` },
                    geometry: { type: "Point" as const, coordinates: x.p },
                  })),
                },
              });
              // Name on a dark pill to the right of the badge, like the labels of a places search.
              map.addImage("rm-pill", boxImage("rgba(13,27,42,0.94)", "#3c5068", 12), BOX_OPTIONS);
              map.addLayer({
                id: "rm-picks-pill",
                type: "symbol",
                source: "rm-picks",
                minzoom: 7,
                layout: {
                  "text-field": ["get", "n"],
                  "text-font": ["Noto Sans Regular"],
                  "text-size": 12,
                  "text-anchor": "left",
                  "text-offset": [1.9, 0],
                  "text-max-width": 13,
                  "icon-image": "rm-pill",
                  "icon-text-fit": "both",
                  "icon-text-fit-padding": [4, 8, 4, 8],
                  // Only a handful of places: always show them, over everything else.
                  "text-allow-overlap": true,
                  "icon-allow-overlap": true,
                  "text-ignore-placement": true,
                  "icon-ignore-placement": true,
                },
                paint: { "text-color": "#ffffff" },
              });
              map.addLayer({
                id: "rm-picks",
                type: "symbol",
                source: "rm-picks",
                layout: {
                  "icon-image": ["get", "icon"],
                  "icon-size": ["interpolate", ["linear"], ["zoom"], 5, 0.75, 9, 1.1, 13, 1.3],
                  "icon-allow-overlap": true,
                },
              });
              map.on(
                "mouseenter",
                "rm-picks-pill",
                () => (map.getCanvas().style.cursor = "pointer"),
              );
              map.on("mouseleave", "rm-picks-pill", () => (map.getCanvas().style.cursor = ""));
              map.on("mouseenter", "rm-picks", () => (map.getCanvas().style.cursor = "pointer"));
              map.on("mouseleave", "rm-picks", () => (map.getCanvas().style.cursor = ""));
            }
            flyTo.current = (at) =>
              map.flyTo({ center: at, zoom: Math.max(map.getZoom(), 12.5), duration: 900 });

            // One click picks one place: a stop wins over the places drawn under it.
            map.on("click", (e) => {
              // A finger is not a pixel: look in a small box around the tap.
              const r = 10;
              const hit = map.queryRenderedFeatures(
                [
                  [e.point.x - r, e.point.y - r],
                  [e.point.x + r, e.point.y + r],
                ],
                {
                  layers: [
                    ...(d.picks?.length ? ["rm-picks", "rm-picks-pill"] : []),
                    "rm-stops",
                    ...KINDS.map((k) => `rm-${k}`),
                  ],
                },
              )[0];
              if (!hit || hit.geometry.type !== "Point") return setPicked(null);
              const at = hit.geometry.coordinates as [number, number];
              const pr = hit.properties as Record<string, string | number | undefined>;
              if (hit.layer.id === "rm-picks" || hit.layer.id === "rm-picks-pill") {
                const x = d.picks![Number(pr.i)];
                setPicked({
                  kind: pickKind(x),
                  at: x.p,
                  name: x.n,
                  poi: x,
                  note: x.note[lang] ?? x.note.es,
                  img: x.img,
                  cr: x.cr,
                  cu: x.cu,
                });
              } else if (hit.layer.id === "rm-stops")
                setPicked({ kind: "stop", at, name: String(pr.n), index: String(pr.i) });
              else
                setPicked({
                  // An area or campsite shown by the waste-disposal filter keeps its own name
                  // ("Paid stopover"); its card lists the disposal among the services.
                  kind:
                    hit.layer.id === "rm-dump" && pr.k !== "dump"
                      ? kindOf({ k: pr.k as Kind, f: pr.f as 0 | 1 | undefined })
                      : (hit.layer.id.slice(3) as Kind),
                  at,
                  name: String(pr.n || ""),
                  poi: pr as Partial<Poi>,
                });
            });
            map.on("mouseenter", "rm-stops", () => (map.getCanvas().style.cursor = "pointer"));
            map.on("mouseleave", "rm-stops", () => (map.getCanvas().style.cursor = ""));

            // Start with the attribution folded (it stays one tap away) so it does not cover the map on phones.
            el.querySelector(".maplibregl-ctrl-attrib")?.classList.remove(
              "maplibregl-compact-show",
            );
            el.querySelector(".maplibregl-ctrl-attrib")?.removeAttribute("open");
            setReady(true);
          });
        })();
      },
      { rootMargin: "400px" },
    );
    io.observe(el);
    return () => {
      dead = true;
      io.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [slug, lang]);

  const toggle = (id: string) => {
    const next = !off[id];
    setOff((o) => ({ ...o, [id]: next }));
    if (picked && (picked.kind === id || (id === "stops" && picked.kind === "stop")) && next)
      setPicked(null);
    const map = mapRef.current;
    if (!map || !ready) return;
    for (const layer of id === "stops"
      ? ["rm-stops", "rm-stops-n", "rm-stops-name"]
      : id === "picks"
        ? ["rm-picks", "rm-picks-pill"]
        : [`rm-${id}`]) {
      map.setLayoutProperty(layer, "visibility", next ? "none" : "visible");
    }
  };

  if (!loaderFor(slug)) return null;

  const row = (id: string, label: string, color: string, n?: number) => (
    <label
      key={id}
      className="flex cursor-pointer items-center gap-3 rounded-xl px-2 py-2 text-sm text-foreground hover:bg-background/40"
    >
      <input
        type="checkbox"
        className="peer sr-only"
        checked={!off[id]}
        onChange={() => toggle(id)}
      />
      <span
        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 peer-focus-visible:ring-2 peer-focus-visible:ring-primary"
        style={{ borderColor: color, background: off[id] ? "transparent" : color }}
      >
        {!off[id] && <Check className="h-3.5 w-3.5 text-background" strokeWidth={3.5} />}
      </span>
      {icons[id] && (
        <img
          src={icons[id]}
          alt=""
          width={22}
          height={22}
          className={`h-[22px] w-[22px] shrink-0 ${off[id] ? "opacity-40" : ""}`}
        />
      )}
      {/* Long one-word labels (ru "Достопримечательности", de, nl) wrap with a hyphen
          inside the column instead of pushing the count out of the box (owner, 2026-12-07). */}
      <span
        className={`min-w-0 flex-1 hyphens-auto break-words ${off[id] ? "text-muted-foreground" : ""}`}
      >
        {label}
      </span>
      {n !== undefined && (
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{n}</span>
      )}
    </label>
  );

  const p = picked?.poi;
  const fee = p?.f === 0 ? tx.free : p?.f === 1 ? (p.ch ? `${tx.paid} · ${p.ch}` : tx.paid) : "";
  const facts = p
    ? [
        p.d && tx.dump,
        p.w && tx.water,
        p.e && tx.power,
        p.t && tx.toilets,
        p.s && tx.showers,
        p.c && `${p.c} ${tx.places}`,
      ].filter(Boolean)
    : [];
  const color =
    !picked || picked.kind === "stop"
      ? AMBER
      : picked.kind === "sight"
        ? SIGHT
        : COLOR[picked.kind];

  const gmaps = picked && picked.name && picked.kind !== "stop" ? `https://www.google.com/maps/search/${encodeURIComponent(picked.name)}/@${picked.at[1]},${picked.at[0]},16z` : null;
  const card = (cls: string) =>
    picked && (
            <div className={cls}>
              {picked.img && (
                <div className="relative h-40 w-full">
                  <Img
                    src={picked.img}
                    alt={picked.name}
                    loading="lazy"
                    sizes="360px"
                    className="h-full w-full object-cover"
                  />
                  {picked.cr && (
                    <a
                      href={picked.cu}
                      target="_blank"
                      rel="noopener noreferrer license"
                      className="absolute bottom-1 right-1.5 rounded bg-background/70 px-1.5 py-0.5 text-[10px] text-foreground/80"
                    >
                      Foto: {picked.cr}
                    </a>
                  )}
                </div>
              )}
              <div className="relative p-4">
                <button
                  type="button"
                  onClick={() => setPicked(null)}
                  aria-label={tx.close}
                  className="absolute right-2 top-2 rounded-full p-1.5 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
                <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color }}>
                  {picked.kind === "stop"
                    ? `${tx.stop} ${picked.index}`
                    : picked.kind === "sight"
                      ? tx.sight
                      : tx.kinds[picked.kind]}
                </p>
                {picked.name && (
                  <p className="mt-1 pr-6 font-display text-lg leading-snug text-foreground">
                    {picked.name}
                  </p>
                )}
                {picked.note && (
                  <p className="mt-1.5 text-sm leading-snug text-muted-foreground">{picked.note}</p>
                )}
                {(fee || facts.length > 0) && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {fee && (
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${p?.f === 0 ? "bg-emerald-400/15 text-emerald-300" : "bg-primary/15 text-primary"}`}
                      >
                        {fee}
                      </span>
                    )}
                    {facts.map((f) => (
                      <span
                        key={String(f)}
                        className="rounded-full bg-surface px-2.5 py-0.5 text-xs text-muted-foreground"
                      >
                        {f}
                      </span>
                    ))}
                  </div>
                )}
                {picked?.kind === "day" && (
                  <p className="mt-2 text-xs leading-snug text-muted-foreground">
                    {tx.dayHint}
                    {p?.ms ? ` ${tx.maxStay}: ${p.ms}.` : ""}
                  </p>
                )}
                {p?.h && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {tx.hours}: {p.h}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                  {gmaps && (
                    <a
                      href={gmaps}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground hover:brightness-110"
                    >
                      <Star className="h-3.5 w-3.5" /> {tx.reviews}
                    </a>
                  )}
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${picked.at[1]},${picked.at[0]}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={gmaps ? "inline-flex items-center gap-1 text-xs text-primary hover:underline" : "inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground hover:brightness-110"}
                  >
                    <Navigation className="h-3.5 w-3.5" /> {tx.go}
                  </a>
                  {p?.u && (
                    <a
                      href={p.u}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />{" "}
                      {picked.kind === "sight" && p.u.includes("wikipedia.org")
                        ? "Wikipedia"
                        : tx.site}
                    </a>
                  )}
                </div>
              </div>
            </div>
    );

  return (
    <section
      // Same width as the article column (route and guide pages use max-w-6xl), so map and
      // text share one edge (owner, 2026-12-07).
      className="mb-16"
      aria-label={title}
    >
      <h2 className="font-display text-2xl sm:text-3xl text-foreground mb-3">{title}</h2>
      <p className="text-sm text-muted-foreground mb-5 max-w-3xl">{tx.lead}</p>
      <div
        className={`grid gap-4 lg:h-[calc(100svh-9rem)] lg:min-h-[560px] ${data?.picks?.length ? "lg:grid-cols-[minmax(0,1fr)_320px]" : "lg:grid-cols-[minmax(0,1fr)_250px]"}`}
      >
        <div className="relative overflow-hidden rounded-2xl border border-border/60 bg-surface">
          <div ref={box} className={`h-[460px] w-full sm:h-[600px] lg:h-full`} />
          {ready && (
            <div
              role="radiogroup"
              aria-label={`${tx.viewMap} / ${tx.viewSat}`}
              className="absolute left-3 top-3 inline-flex rounded-full border border-border/60 bg-background/90 p-0.5 text-xs font-medium shadow-lg backdrop-blur"
            >
              {[false, true].map((v) => (
                <button
                  key={String(v)}
                  type="button"
                  role="radio"
                  aria-checked={sat === v}
                  onClick={() => {
                    setSat(v);
                    if (mapRef.current) setSatellite(mapRef.current, v);
                  }}
                  className={`rounded-full px-3 py-1.5 transition ${sat === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                  {v ? tx.viewSat : tx.viewMap}
                </button>
              ))}
            </div>
          )}
          {!ready && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <Navigation className="h-4 w-4 animate-pulse text-primary" />
              {tx.loading}
            </div>
          )}
          {picked && <div className="lg:hidden">{card("absolute inset-x-3 bottom-3 overflow-hidden rounded-2xl border border-border/60 bg-background/95 shadow-2xl backdrop-blur sm:left-3 sm:right-auto sm:w-[360px]")}</div>}
        </div>
        <div className="flex min-h-0 min-w-0 flex-col gap-4">
          {picked && (
            <div className="hidden lg:block">
              {card("relative overflow-hidden rounded-2xl border border-border/60 bg-surface")}
            </div>
          )}
          {data?.picks?.length ? (
            <div className={`flex min-h-0 flex-col rounded-2xl border border-border/60 bg-surface p-2 ${picked ? "lg:hidden" : ""}`}>
              <p className="px-2 pb-1 pt-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {tx.picksTitle}
              </p>
              <ul className="max-h-[340px] overflow-y-auto lg:max-h-none lg:min-h-0 lg:flex-1">
                {data.picks.map((x) => {
                  const pk = pickKind(x);
                  const c = pk === "sight" ? SIGHT : COLOR[pk];
                  const on = picked?.name === x.n;
                  return (
                    <li key={x.n}>
                      <button
                        type="button"
                        onClick={() => {
                          setPicked({
                            kind: pickKind(x),
                            at: x.p,
                            name: x.n,
                            poi: x,
                            note: x.note[lang] ?? x.note.es,
                            img: x.img,
                            cr: x.cr,
                            cu: x.cu,
                          });
                          flyTo.current(x.p);
                        }}
                        className={`flex w-full items-start gap-3 rounded-xl px-2 py-2.5 text-left transition hover:bg-background/40 ${on ? "bg-background/50" : ""}`}
                      >
                        {x.img ? (
                          <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg">
                            <Img
                              src={x.img}
                              alt=""
                              loading="lazy"
                              sizes="56px"
                              className="h-full w-full object-cover"
                            />
                            <span
                              className="absolute left-1 top-1 h-2.5 w-2.5 rounded-full ring-2 ring-background"
                              style={{ background: c }}
                            />
                          </span>
                        ) : (
                          <span
                            className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ background: c }}
                          />
                        )}
                        <span className="min-w-0">
                          <span className="block text-sm font-medium leading-snug text-foreground">
                            {x.n}
                          </span>
                          <span className="mt-0.5 block text-xs text-muted-foreground">
                            {pk === "sight" ? tx.sight : tx.kinds[pk]}
                          </span>
                          <span className="mt-1 block text-xs leading-snug text-muted-foreground/80">
                            {x.note[lang] ?? x.note.es}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
          <fieldset className="h-fit shrink-0 rounded-2xl border border-border/60 bg-surface p-3">
            <legend className="sr-only">{tx.show}</legend>
            <p className="px-2 pb-1 pt-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {tx.show}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1">
              {row("stops", tx.stops, AMBER)}
              {data?.picks?.length
                ? row("picks", tx.picksTitle, "#e2e8f0", data.picks.length)
                : null}
              {KINDS.filter((k) => !data || counts[k] > 0).map((k) =>
                row(k, tx.kinds[k], COLOR[k], data ? counts[k] : undefined),
              )}
            </div>
            <p className="mt-2 border-t border-border/40 px-2 pt-3 text-xs leading-relaxed text-muted-foreground">
              {/* Area maps draw the checked list (service-places.json), not raw OpenStreetMap. */}
              {area ? PLACES_TEXT[lang].warn : tx.source}
            </p>
          </fieldset>
        </div>
      </div>
    </section>
  );
}
