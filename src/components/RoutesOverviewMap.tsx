import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight } from "lucide-react";
import type { Lang } from "@/data/routes-content";
import { googleLook } from "@/lib/map-look";

/**
 * Every route on one interactive map (the first screen of the home page). The parent
 * owns which route is selected: its cards and the lines on the map select the same one.
 * Data: src/data/routes-overview.json (scripts/route-overview.mjs).
 */

interface Overview {
  slug: string;
  km: number;
  places: number;
  line: [number, number][];
}

/** Line colour of each route, shared with the cards under the map. */
export const ROUTE_COLOR: Record<string, string> = {
  "costa-blanca": "#34d399",
  "valencia-barcelona": "#f472b6",
  "pais-vasco": "#a78bfa",
  andalucia: "#F4A827",
  "costa-cantabrica": "#fb7185",
  "portugal-norte": "#facc15",
  "portugal-sur": "#2dd4bf",
  "andorra-francia": "#38bdf8",
};

const TEXT: Record<Lang, { all: string; open: string; places: string; label: string }> = {
  es: {
    all: "Todas las rutas",
    open: "Abrir la ruta",
    places: "áreas y puntos de vaciado",
    label: "Mapa de todas las rutas",
  },
  en: {
    all: "All routes",
    open: "Open the route",
    places: "stopovers and waste points",
    label: "Map of all routes",
  },
  de: {
    all: "Alle Routen",
    open: "Route öffnen",
    places: "Stellplätze und Entsorgungspunkte",
    label: "Karte aller Routen",
  },
  it: {
    all: "Tutti gli itinerari",
    open: "Apri l'itinerario",
    places: "aree di sosta e punti di scarico",
    label: "Mappa di tutti gli itinerari",
  },
  nl: {
    all: "Alle routes",
    open: "Route openen",
    places: "camperplaatsen en loospunten",
    label: "Kaart van alle routes",
  },
  ru: {
    all: "Все маршруты",
    open: "Открыть маршрут",
    places: "стоянок и точек слива",
    label: "Карта всех маршрутов",
  },
  uk: {
    all: "Усі маршрути",
    open: "Відкрити маршрут",
    places: "стоянок і точок зливу",
    label: "Карта всіх маршрутів",
  },
};

export function RoutesOverviewMap({
  lang,
  names,
  active,
  onActive,
}: {
  lang: Lang;
  /** slug -> route name, for the routes to draw. */
  names: Record<string, string>;
  active: string | null;
  onActive: (slug: string | null) => void;
}) {
  const tx = TEXT[lang] ?? TEXT.es;
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("maplibre-gl").Map | null>(null);
  const fit = useRef<(slug: string | null) => void>(() => {});
  const pick = useRef(onActive);
  pick.current = onActive;
  const [routes, setRoutes] = useState<Overview[]>([]);
  const [ready, setReady] = useState(false);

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
            const rs = slug ? list.filter((x) => x.slug === slug) : list;
            if (rs.length) map.fitBounds(boundsOf(rs), { padding: slug ? 60 : 28, duration: 800 });
          };
          map.on("load", () => {
            if (dead) return;
            googleLook(map, lang);
            list.forEach((r) => {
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
                  "line-color": ROUTE_COLOR[r.slug] ?? "#F4A827",
                  "line-width": 3,
                  "line-opacity": 0.9,
                },
              });
              // A wide invisible line makes the route easy to hit with a finger.
              map.addLayer({
                id: `${id}-hit`,
                type: "line",
                source: id,
                paint: { "line-color": "#000", "line-width": 18, "line-opacity": 0 },
              });
              map.on("click", `${id}-hit`, () => pick.current(r.slug));
              map.on("mouseenter", `${id}-hit`, () => (map.getCanvas().style.cursor = "pointer"));
              map.on("mouseleave", `${id}-hit`, () => (map.getCanvas().style.cursor = ""));
            });
            // A click on the map outside every line shows all routes again.
            map.on("click", (e) => {
              const hit = map.queryRenderedFeatures(e.point, {
                layers: list.map((r) => `ov-${r.slug}-hit`),
              });
              if (!hit.length) pick.current(null);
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
    // Built once per language; the names only decide which routes are drawn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  // Highlight the chosen route, fade the rest and frame it.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const drawn = routes.some((r) => r.slug === active);
    for (const r of routes) {
      const id = `ov-${r.slug}`;
      map.setPaintProperty(id, "line-opacity", !drawn || active === r.slug ? 0.95 : 0.2);
      map.setPaintProperty(id, "line-width", active === r.slug ? 5 : 3);
      if (active === r.slug) map.moveLayer(id);
    }
    fit.current(drawn ? active : null);
  }, [active, ready, routes]);

  const chosen = routes.find((r) => r.slug === active);

  return (
    <div
      className="relative overflow-hidden rounded-2xl border border-border/60 bg-surface"
      role="region"
      aria-label={tx.label}
    >
      {!ready && (
        <div className="absolute inset-0 flex items-center justify-center gap-2 bg-[#0d2146] text-sm text-white/60">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-primary" />
          {tx.label}
        </div>
      )}
      <div ref={box} className={`h-[420px] w-full sm:h-[560px] ${ready ? "" : "opacity-0"}`} />
      {chosen && ready && (
        <button
          type="button"
          onClick={() => onActive(null)}
          className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-background/90 px-3.5 py-2 text-sm font-medium text-foreground shadow-lg backdrop-blur transition hover:border-primary hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" /> {tx.all}
        </button>
      )}
      {chosen && ready && (
        <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 bg-background/90 px-4 py-3 backdrop-blur sm:left-3 sm:right-auto sm:min-w-[340px]">
          <div>
            <p className="font-display text-lg leading-tight text-foreground">
              {names[chosen.slug]}
            </p>
            <p className="text-xs text-muted-foreground">
              {chosen.km.toLocaleString(lang)} km · {chosen.places} {tx.places}
            </p>
          </div>
          <Link
            to="/rutas/$slug"
            params={{ slug: chosen.slug }}
            className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:brightness-110"
          >
            {tx.open} <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      )}
    </div>
  );
}
