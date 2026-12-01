import { useEffect, useMemo, useRef, useState } from "react";
import { Navigation } from "lucide-react";
import type { Lang } from "@/data/routes-content";

/**
 * Interactive map of a route article: the driving line, the stops of the article
 * and the motorhome areas, campsites, dump stations and water points along it.
 * Data: src/data/route-maps/<slug>.json, built by scripts/route-map.mjs
 * (OpenStreetMap). The map library and the data load only when the map scrolls
 * into view, so the article itself stays light.
 */

type Kind = "area" | "camping" | "dump" | "water";
interface Poi {
  k: Kind;
  n: string;
  p: [number, number];
  f?: 0 | 1;
  d?: 1;
  w?: 1;
  c?: number;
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
}

const LOADERS = import.meta.glob<{ default: RouteMapData }>("../data/route-maps/*.json");
const loaderFor = (slug: string) => LOADERS[`../data/route-maps/${slug}.json`];
export const hasRouteMap = (slug: string) => !!loaderFor(slug);

const KINDS: Kind[] = ["area", "camping", "dump", "water"];
const COLOR: Record<Kind, string> = {
  area: "#34d399",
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
  }
> = {
  es: {
    title: "Mapa de la ruta: áreas, agua y vaciado",
    lead: "Toca un punto para ver qué hay y abrir la navegación. Los filtros muestran u ocultan cada tipo de lugar.",
    stops: "Paradas",
    kinds: {
      area: "Áreas de autocaravanas",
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
    title: "Route map: stopovers, water and waste points",
    lead: "Tap a point to see what is there and open directions. The filters show or hide each kind of place.",
    stops: "Stops",
    kinds: {
      area: "Motorhome stopovers",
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
    title: "Routenkarte: Stellplätze, Wasser und Entsorgung",
    lead: "Tippe auf einen Punkt, um Details zu sehen und die Navigation zu öffnen. Mit den Filtern blendest du jede Art von Ort ein oder aus.",
    stops: "Etappen",
    kinds: {
      area: "Wohnmobilstellplätze",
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
    title: "Mappa dell'itinerario: aree di sosta, acqua e scarico",
    lead: "Tocca un punto per vedere cosa c'è e aprire la navigazione. I filtri mostrano o nascondono ogni tipo di luogo.",
    stops: "Tappe",
    kinds: {
      area: "Aree di sosta camper",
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
    title: "Routekaart: camperplaatsen, water en lozen",
    lead: "Tik op een punt om te zien wat er is en de navigatie te openen. Met de filters toon of verberg je elk type plek.",
    stops: "Stops",
    kinds: { area: "Camperplaatsen", camping: "Campings", dump: "Loospunten", water: "Drinkwater" },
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
  ru: {
    title: "Карта маршрута: стоянки, вода и слив",
    lead: "Нажмите на точку, чтобы увидеть, что там есть, и открыть навигацию. Фильтры показывают и скрывают каждый тип мест.",
    stops: "Остановки",
    kinds: {
      area: "Стоянки для автодомов",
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
    title: "Карта маршруту: стоянки, вода і злив",
    lead: "Натисніть на точку, щоб побачити, що там є, і відкрити навігацію. Фільтри показують і ховають кожен тип місць.",
    stops: "Зупинки",
    kinds: {
      area: "Стоянки для автодомів",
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

const esc = (s: string) =>
  s.replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string,
  );

export function RouteMap({ slug, lang }: { slug: string; lang: Lang }) {
  const tx = TEXT[lang] ?? TEXT.es;
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("maplibre-gl").Map | null>(null);
  const [data, setData] = useState<RouteMapData | null>(null);
  const [ready, setReady] = useState(false);
  const [off, setOff] = useState<Record<string, boolean>>({ camping: true, water: true });

  const counts = useMemo(() => {
    const c: Record<Kind, number> = { area: 0, camping: 0, dump: 0, water: 0 };
    data?.pois.forEach((p) => c[p.k]++);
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
          const t = TEXT[lang] ?? TEXT.es;
          const b = new maplibregl.LngLatBounds();
          d.line.forEach((p) => b.extend(p));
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

          // One popup at a time: a stop drawn over an area would otherwise open two.
          let open: import("maplibre-gl").Popup | null = null;
          const popup = (lngLat: [number, number], html: string) => {
            open?.remove();
            open = new maplibregl.Popup({
              offset: 10,
              maxWidth: "260px",
              className: "route-map-popup",
            })
              .setLngLat(lngLat)
              .setHTML(html)
              .addTo(map);
          };
          const goLink = (p: [number, number]) =>
            `<a href="https://www.google.com/maps/dir/?api=1&destination=${p[1]},${p[0]}" target="_blank" rel="noopener noreferrer">${esc(t.go)} →</a>`;

          map.on("load", () => {
            if (dead) return;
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
              paint: { "line-color": "#0D1B2A", "line-width": 6, "line-opacity": 0.7 },
            });
            map.addLayer({
              id: "rm-line",
              type: "line",
              source: "rm-line",
              layout: { "line-cap": "round", "line-join": "round" },
              paint: { "line-color": AMBER, "line-width": 3 },
            });

            for (const k of KINDS) {
              map.addSource(`rm-${k}`, {
                type: "geojson",
                data: {
                  type: "FeatureCollection",
                  features: d.pois
                    .filter((p) => p.k === k)
                    .map((p) => ({
                      type: "Feature" as const,
                      properties: { ...p, p: undefined },
                      geometry: { type: "Point" as const, coordinates: p.p },
                    })),
                },
              });
              map.addLayer({
                id: `rm-${k}`,
                type: "circle",
                source: `rm-${k}`,
                layout: { visibility: k === "camping" || k === "water" ? "none" : "visible" },
                paint: {
                  "circle-color": COLOR[k],
                  "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 3, 9, 6, 13, 9],
                  "circle-stroke-color": "#0D1B2A",
                  "circle-stroke-width": 1.5,
                },
              });
              map.on("click", `rm-${k}`, (e) => {
                const f = e.features?.[0];
                if (!f || f.geometry.type !== "Point") return;
                const pr = f.properties as Partial<Poi>;
                const at = f.geometry.coordinates as [number, number];
                const tags = [
                  pr.f === 0 ? t.free : pr.f === 1 ? t.paid : "",
                  pr.d ? t.dump : "",
                  pr.w ? t.water : "",
                  pr.c ? `${pr.c} ${t.places}` : "",
                ]
                  .filter(Boolean)
                  .join(" · ");
                popup(
                  at,
                  `<p class="rm-kind" style="color:${COLOR[k]}">${esc(t.kinds[k])}</p>${pr.n ? `<p class="rm-name">${esc(pr.n)}</p>` : ""}${tags ? `<p class="rm-tags">${esc(tags)}</p>` : ""}${goLink(at)}`,
                );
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
                "circle-radius": 11,
                "circle-stroke-color": "#0D1B2A",
                "circle-stroke-width": 2,
              },
            });
            map.addLayer({
              id: "rm-stops-n",
              type: "symbol",
              source: "rm-stops",
              layout: {
                "text-field": ["get", "i"],
                "text-font": ["Noto Sans Regular"],
                "text-size": 12,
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
            map.on("click", "rm-stops", (e) => {
              const f = e.features?.[0];
              if (!f || f.geometry.type !== "Point") return;
              const at = f.geometry.coordinates as [number, number];
              popup(
                at,
                `<p class="rm-kind" style="color:${AMBER}">${esc(t.stops)} · ${esc(String(f.properties?.i))}</p><p class="rm-name">${esc(String(f.properties?.n))}</p>${goLink(at)}`,
              );
            });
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
    // The map is built once per route; its popups use the language of that moment.
  }, [slug, lang]);

  const toggle = (id: string) => {
    const next = !off[id];
    setOff((o) => ({ ...o, [id]: next }));
    const map = mapRef.current;
    if (!map || !ready) return;
    for (const layer of id === "stops"
      ? ["rm-stops", "rm-stops-n", "rm-stops-name"]
      : [`rm-${id}`]) {
      map.setLayoutProperty(layer, "visibility", next ? "none" : "visible");
    }
  };

  if (!loaderFor(slug)) return null;

  const chip = (id: string, label: string, color: string, n?: number) => (
    <button
      key={id}
      type="button"
      onClick={() => toggle(id)}
      aria-pressed={!off[id]}
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs sm:text-sm transition ${
        off[id]
          ? "border-border/60 text-muted-foreground/70"
          : "border-primary/40 bg-surface text-foreground"
      }`}
    >
      <span
        className="h-2.5 w-2.5 rounded-full"
        style={{ background: color, opacity: off[id] ? 0.35 : 1 }}
      />
      {label}
      {n !== undefined && <span className="text-muted-foreground">{n}</span>}
    </button>
  );

  return (
    <section className="mb-16" aria-label={tx.title}>
      <h2 className="font-display text-2xl sm:text-3xl text-foreground mb-3">{tx.title}</h2>
      <p className="text-sm text-muted-foreground mb-5 max-w-3xl">{tx.lead}</p>
      <div className="flex flex-wrap gap-2 mb-4">
        {chip("stops", tx.stops, AMBER)}
        {KINDS.filter((k) => !data || counts[k] > 0).map((k) =>
          chip(k, tx.kinds[k], COLOR[k], data ? counts[k] : undefined),
        )}
      </div>
      <div className="relative overflow-hidden rounded-2xl border border-border/60 bg-surface">
        <div ref={box} className="h-[440px] sm:h-[560px] w-full" />
        {!ready && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Navigation className="h-4 w-4 animate-pulse text-primary" />
            {tx.loading}
          </div>
        )}
      </div>
      <p className="mt-3 text-xs text-muted-foreground/70">{tx.source}</p>
    </section>
  );
}
