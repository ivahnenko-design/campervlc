import { googleLook } from "@/lib/map-look";
import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Navigation } from "lucide-react";
import type { Lang } from "@/data/routes-content";

/**
 * Home page: every route on one map. Pick a route (chip or line) to highlight it
 * and open its article, where the detailed map with stopovers lives.
 * Data: src/data/routes-overview.json (scripts/route-overview.mjs). The map
 * library loads only when the block scrolls into view.
 */

interface Overview {
  slug: string;
  km: number;
  places: number;
  line: [number, number][];
}

const COLORS = [
  "#F4A827",
  "#38bdf8",
  "#34d399",
  "#fb7185",
  "#a78bfa",
  "#facc15",
  "#2dd4bf",
  "#f472b6",
];

const TEXT: Record<
  Lang,
  { title: string; lead: string; open: string; places: string; loading: string }
> = {
  es: {
    title: "Todas las rutas en un mapa",
    lead: "Elige una ruta para verla en el mapa. Dentro de cada una hay un mapa con áreas de autocaravanas, agua y vaciado.",
    open: "Abrir la ruta",
    places: "áreas y puntos de vaciado",
    loading: "Cargando el mapa…",
  },
  en: {
    title: "All routes on one map",
    lead: "Pick a route to see it on the map. Each one has its own map of motorhome stopovers, water and waste points.",
    open: "Open the route",
    places: "stopovers and waste points",
    loading: "Loading the map…",
  },
  de: {
    title: "Alle Routen auf einer Karte",
    lead: "Wähle eine Route, um sie auf der Karte zu sehen. Jede hat eine eigene Karte mit Stellplätzen, Wasser und Entsorgung.",
    open: "Route öffnen",
    places: "Stellplätze und Entsorgungspunkte",
    loading: "Karte wird geladen…",
  },
  it: {
    title: "Tutti gli itinerari su una mappa",
    lead: "Scegli un itinerario per vederlo sulla mappa. Ognuno ha la sua mappa con aree di sosta, acqua e scarico.",
    open: "Apri l'itinerario",
    places: "aree di sosta e punti di scarico",
    loading: "Caricamento della mappa…",
  },
  nl: {
    title: "Alle routes op één kaart",
    lead: "Kies een route om haar op de kaart te zien. Elke route heeft een eigen kaart met camperplaatsen, water en loospunten.",
    open: "Route openen",
    places: "camperplaatsen en loospunten",
    loading: "Kaart laden…",
  },
  ru: {
    title: "Все маршруты на одной карте",
    lead: "Выберите маршрут, чтобы увидеть его на карте. Внутри каждого есть своя карта со стоянками для автодомов, водой и сливом.",
    open: "Открыть маршрут",
    places: "стоянок и точек слива",
    loading: "Загружаем карту…",
  },
  uk: {
    title: "Усі маршрути на одній карті",
    lead: "Оберіть маршрут, щоб побачити його на карті. Усередині кожного є своя карта зі стоянками для автодомів, водою та зливом.",
    open: "Відкрити маршрут",
    places: "стоянок і точок зливу",
    loading: "Завантажуємо карту…",
  },
};

export function RoutesOverviewMap({ lang, names }: { lang: Lang; names: Record<string, string> }) {
  const tx = TEXT[lang] ?? TEXT.es;
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("maplibre-gl").Map | null>(null);
  const fit = useRef<(slug: string) => void>(() => {});
  const [routes, setRoutes] = useState<Overview[]>([]);
  const [ready, setReady] = useState(false);
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let dead = false;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        void (async () => {
          const [maplibregl, { default: all }, { default: workerUrl }] = await Promise.all([
            import("maplibre-gl"),
            import("@/data/routes-overview.json"),
            import("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url"),
            import("maplibre-gl/dist/maplibre-gl.css"),
          ]);
          if (dead) return;
          maplibregl.setWorkerUrl(workerUrl);
          const list = (all as Overview[]).filter((r) => names[r.slug]);
          setRoutes(list);
          const boundsOf = (rs: Overview[]) => {
            const b = new maplibregl.LngLatBounds();
            rs.forEach((r) => r.line.forEach((p) => b.extend(p)));
            return b;
          };
          const map = new maplibregl.Map({
            container: el,
            style: "https://tiles.openfreemap.org/styles/fiord",
            bounds: boundsOf(list),
            fitBoundsOptions: { padding: 28 },
            cooperativeGestures: true,
            attributionControl: { compact: true },
          });
          mapRef.current = map;
          map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
          fit.current = (slug) => {
            const r = list.find((x) => x.slug === slug);
            if (r) map.fitBounds(boundsOf([r]), { padding: 40, duration: 700 });
          };
          map.on("load", () => {
            if (dead) return;
            googleLook(map, lang);
            list.forEach((r, i) => {
              const id = `ov-${r.slug}`;
              map.addSource(id, {
                type: "geojson",
                data: {
                  type: "Feature",
                  properties: { slug: r.slug },
                  geometry: { type: "LineString", coordinates: r.line },
                },
              });
              map.addLayer({
                id,
                type: "line",
                source: id,
                layout: { "line-cap": "round", "line-join": "round" },
                paint: {
                  "line-color": COLORS[i % COLORS.length],
                  "line-width": 3,
                  "line-opacity": 0.85,
                },
              });
              // A wide invisible line makes the route easy to hit with a finger.
              map.addLayer({
                id: `${id}-hit`,
                type: "line",
                source: id,
                paint: { "line-color": "#000", "line-width": 18, "line-opacity": 0 },
              });
              map.on("click", `${id}-hit`, () => setActive(r.slug));
              map.on("mouseenter", `${id}-hit`, () => (map.getCanvas().style.cursor = "pointer"));
              map.on("mouseleave", `${id}-hit`, () => (map.getCanvas().style.cursor = ""));
            });
            el.querySelector(".maplibregl-ctrl-attrib")?.classList.remove(
              "maplibregl-compact-show",
            );
            el.querySelector(".maplibregl-ctrl-attrib")?.removeAttribute("open");
            setReady(true);
          });
        })();
      },
      { rootMargin: "300px" },
    );
    io.observe(el);
    return () => {
      dead = true;
      io.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // Built once; the route names only label the chips outside the map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Highlight the chosen route and fade the rest.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    for (const r of routes) {
      const id = `ov-${r.slug}`;
      const on = !active || active === r.slug;
      map.setPaintProperty(id, "line-opacity", on ? 0.95 : 0.18);
      map.setPaintProperty(id, "line-width", active === r.slug ? 5 : 3);
      if (active === r.slug) map.moveLayer(id);
    }
    if (active) fit.current(active);
  }, [active, ready, routes]);

  const chosen = routes.find((r) => r.slug === active);

  return (
    <div className="mt-12">
      <h3 className="font-display text-2xl text-foreground">{tx.title}</h3>
      <p className="mt-2 text-sm text-muted-foreground max-w-3xl">{tx.lead}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {Object.keys(names).map((slug) => {
          const i = routes.findIndex((r) => r.slug === slug);
          return (
            <button
              key={slug}
              type="button"
              onClick={() => setActive(active === slug ? null : slug)}
              aria-pressed={active === slug}
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs sm:text-sm transition ${
                active === slug
                  ? "border-primary/60 bg-surface text-foreground"
                  : "border-border/60 text-muted-foreground hover:text-foreground"
              }`}
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{
                  background: i >= 0 ? COLORS[i % COLORS.length] : "transparent",
                  border: i >= 0 ? undefined : "1px solid currentColor",
                }}
              />
              {names[slug]}
            </button>
          );
        })}
      </div>
      <div className="relative mt-4 overflow-hidden rounded-2xl border border-border/60 bg-surface">
        <div ref={box} className="h-[380px] sm:h-[520px] w-full" />
        {!ready && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Navigation className="h-4 w-4 animate-pulse text-primary" />
            {tx.loading}
          </div>
        )}
        {chosen && (
          <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 bg-background/90 px-4 py-3 backdrop-blur">
            <div>
              <p className="font-display text-lg text-foreground leading-tight">
                {names[chosen.slug]}
              </p>
              <p className="text-xs text-muted-foreground">
                {chosen.km.toLocaleString(lang)} km · {chosen.places} {tx.places}
              </p>
            </div>
            <Link
              to="/rutas/$slug"
              params={{ slug: chosen.slug }}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:brightness-110 transition"
            >
              {tx.open} <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
