import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownToLine,
  Bookmark,
  BookmarkCheck,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  LocateFixed,
  Moon,
  Navigation,
  Search,
  Share2,
  Star,
  Sun,
  Tent,
  X,
} from "lucide-react";
import { activeVehicles, getVehicle } from "../../shared/vehicles.js";
import OSM_META from "@/data/osm-places-meta.json";
import { SERVICE_PLACES, km, type ServicePlace } from "@/data/service-places";
import { hrefWithLanguage, type LanguageCode } from "@/i18n/language";
import { googleLook, setSatellite } from "@/lib/map-look";
import { mapWorkerUrl, remember } from "@/lib/mapa-offline";
import { osmUrl, toPlace, type OsmPlace, type OsmRaw } from "@/lib/osm-places";
import {
  CHIPS,
  ORIGINS,
  ROUTE_NAMES,
  areasCovered,
  blocked,
  distanceFrom,
  found,
  loadSights,
  metres,
  readSaved,
  select,
  toggleChip,
  toggleSaved,
  unknownLimits,
  withOsm,
  writeSaved,
  type Chip,
  type LatLon,
  type MapState,
  type Origin,
  type Sight,
  type Size,
} from "@/lib/places-map";
import { loadPublic, type GuestPlaceData, type PublicData } from "@/lib/places-ugc";
import {
  AddPlacePanel,
  MyNotes,
  PlaceGuestNotes,
  action,
  day,
  ring,
  useAfterLogin,
} from "./PlaceGuestNotes";
import { loadRouteLine, type RouteLine } from "@/lib/route-lines";
import { along } from "@/lib/route-corridor";
import { Badges } from "./PlaceBadges";
import { PLACES_MAP_TEXT, areaNames, type PlacesMapText } from "./places-map-text";
import { PLACES_TEXT, type PlacesText } from "./service-places-text";

// The /mapa page: chips, search and list beside (phone: a sheet over) a map with clustering.
// The list is plain HTML rendered on the server; the map is added in the browser and the
// page works without it. State that can be shared by link lives in the URL (the route).

type MapLibre = typeof import("maplibre-gl");
type Kind =
  | "free"
  | "area"
  | "camping"
  | "service"
  | "day_parking"
  | "sight"
  | "osm_parking"
  | "osm_camping"
  | "osm_service"
  | "guest_parking"
  | "guest_camping"
  | "guest_service";
/** A place a guest added and the owner approved. */
type GuestPlace = Omit<ServicePlace, "zone" | "note" | "sources" | "checked" | "url"> & {
  zone?: undefined;
  guest: GuestPlaceData;
};
type Place = ServicePlace | OsmPlace | GuestPlace;
const isOsm = (p: Place): p is OsmPlace => "osm" in p;
/** The colour of everything taken from OpenStreetMap and not checked by us. */
const OSM_COLOR = "#22d3ee";
/** The colour of the places guests added. */
const GUEST_COLOR = "#a3e635";
const isGuest = (p: Place): p is GuestPlace => "guest" in p;
/** How many places the list shows at a time once the OpenStreetMap ones are in it. */
const PAGE = 50;

const COLOR: Record<Kind, string> = {
  free: "#34d399",
  area: "#facc15",
  camping: "#a78bfa",
  service: "#fb7185",
  day_parking: "#93c5fd",
  sight: "#f8fafc",
  osm_parking: OSM_COLOR,
  osm_camping: OSM_COLOR,
  osm_service: OSM_COLOR,
  guest_parking: GUEST_COLOR,
  guest_camping: GUEST_COLOR,
  guest_service: GUEST_COLOR,
};
const kindOf = (p: Place): Kind => {
  if (isOsm(p))
    return p.kind === "camping"
      ? "osm_camping"
      : p.kind === "service"
        ? "osm_service"
        : "osm_parking";
  if (isGuest(p))
    return p.kind === "camping"
      ? "guest_camping"
      : p.kind === "service"
        ? "guest_service"
        : "guest_parking";
  return p.kind === "area" && p.night === 0 ? "free" : p.kind;
};
const storage = () => window.localStorage;
const PHONE = "(max-width: 1023px)";

const directions = (p: LatLon) =>
  `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}`;
const onGoogle = (query: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
const date = (iso: string) => iso.split("-").reverse().join(".");
const distance = (d: number) => d.toFixed(d < 10 ? 1 : 0);
const host = (url: string) => new URL(url).hostname.replace(/^www\./, "");

/** Round badge with a dark pictogram, the same look as on the route maps. */
function badge(kind: Kind): ImageData {
  const S = 64;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.beginPath();
  g.arc(32, 32, 27, 0, Math.PI * 2);
  g.fillStyle = COLOR[kind];
  g.fill();
  g.lineWidth = 5;
  g.strokeStyle = "#0D1B2A";
  g.stroke();
  g.fillStyle = "#0D1B2A";
  g.lineCap = g.lineJoin = "round";
  if (kind.endsWith("camping")) {
    g.beginPath();
    g.moveTo(15, 45);
    g.lineTo(32, 17);
    g.lineTo(49, 45);
    g.closePath();
    g.moveTo(32, 45);
    g.lineTo(32, 33);
    g.stroke();
  } else if (kind.endsWith("service")) {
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
  } else {
    g.font = "bold 36px Arial, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("P", 32, 34);
  }
  return g.getImageData(0, 0, S, S);
}

function Pin({ kind }: { kind: Kind }) {
  const tent = kind.endsWith("camping");
  const Icon = tent ? Tent : kind.endsWith("service") ? ArrowDownToLine : Star;
  return (
    <span
      aria-hidden
      className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold text-[#0D1B2A]"
      style={{ background: COLOR[kind] }}
    >
      {tent || kind.endsWith("service") || kind === "sight" ? (
        <Icon className="h-3.5 w-3.5" />
      ) : (
        "P"
      )}
    </span>
  );
}

const points = (items: { id: string; lat: number; lon: number; icon: string }[]) => ({
  type: "FeatureCollection" as const,
  features: items.map((x) => ({
    type: "Feature" as const,
    properties: { id: x.id, icon: x.icon },
    geometry: { type: "Point" as const, coordinates: [x.lon, x.lat] },
  })),
});

const routeData = (line: RouteLine["line"] | null) => ({
  type: "FeatureCollection" as const,
  features: line
    ? [
        {
          type: "Feature" as const,
          properties: {},
          geometry: { type: "LineString" as const, coordinates: line },
        },
      ]
    : [],
});

const chip = (active: boolean) =>
  `shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-sm transition lg:px-2.5 lg:py-1 lg:text-[13px] ${ring} ${
    active
      ? "border-primary bg-primary text-primary-foreground"
      : "border-border/60 bg-surface text-foreground/85 hover:border-primary/60"
  }`;
export function PlacesMap({
  lang,
  state,
  onChange,
}: {
  lang: LanguageCode;
  state: MapState;
  onChange: (patch: Partial<MapState>) => void;
}) {
  const t = PLACES_MAP_TEXT[lang] ?? PLACES_MAP_TEXT.es;
  const pt = PLACES_TEXT[lang] ?? PLACES_TEXT.es;
  const areas = areaNames(t, areasCovered(SERVICE_PLACES));

  const [me, setMe] = useState<LatLon | null>(null);
  const [locating, setLocating] = useState<"" | "busy" | "fail">("");
  const [saved, setSaved] = useState<string[]>([]);
  const [savedOnly, setSavedOnly] = useState(false);
  const [hideBlocked, setHideBlocked] = useState(false);
  const camper = state.v ? getVehicle(state.v) : null;
  /** Set only while places the camper can't enter are to be hidden. */
  const fits = hideBlocked ? camper : null;
  const [full, setFull] = useState(false);
  const [sights, setSights] = useState<Sight[]>([]);
  useEffect(() => setSaved(readSaved(storage)), []);

  const wantsSights = state.sights || !!state.place?.startsWith("sight-");
  useEffect(() => {
    if (wantsSights && !sights.length) void loadSights().then(setSights);
  }, [wantsSights, sights.length]);

  // The OpenStreetMap file is loaded only when something on screen needs it.
  const hasOsm = OSM_META.count > 0;
  const osmOn = hasOsm && state.osm;
  const wantsOsm =
    hasOsm &&
    (state.osm ||
      !!state.place?.startsWith("osm-") ||
      (savedOnly && saved.some((id) => id.startsWith("osm-"))));
  const [osmRaw, setOsmRaw] = useState<OsmRaw[] | null>(null);
  const [osmStatus, setOsmStatus] = useState<"" | "loading" | "fail">("");
  const loading = useRef(false);
  useEffect(() => {
    if (!wantsOsm || osmRaw || loading.current) return;
    loading.current = true;
    setOsmStatus("loading");
    fetch("/data/osm-places-es.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((file: { places: OsmRaw[] }) => {
        if (!Array.isArray(file.places)) throw new Error("bad file");
        setOsmRaw(file.places);
        setOsmStatus("");
      })
      .catch(() => setOsmStatus("fail"))
      .finally(() => (loading.current = false));
    // A new tap on the switch or a new card tries again after a failure.
  }, [wantsOsm, state.osm, state.place, osmRaw]);
  const osm = useMemo(
    () => (osmRaw ?? []).map((r) => toPlace(r, (type) => t.osmType[type])),
    [osmRaw, t],
  );

  // Approved by the owner; without the network there is just no guest block.
  const [community, setCommunity] = useState<PublicData | null>(null);
  useEffect(() => {
    loadPublic()
      .then(setCommunity)
      .catch(() => {});
  }, []);
  const guests = useMemo(
    () => (community?.places ?? []).map((g) => toGuest(g, pt.kinds[g.kind])),
    [community, pt],
  );
  const ours = useMemo<(ServicePlace | GuestPlace)[]>(
    () => [...SERVICE_PLACES, ...guests],
    [guests],
  );

  // The line of the chosen route, loaded on its own when one is chosen.
  const [route, setRoute] = useState<{ slug: string; data: RouteLine | null } | null>(null);
  useEffect(() => {
    const slug = state.r;
    if (!slug) return;
    let dead = false;
    void loadRouteLine(slug)
      .catch(() => null)
      .then((data) => dead || setRoute({ slug, data }));
    return () => {
      dead = true;
    };
  }, [state.r]);
  const loaded = state.r && route?.slug === state.r ? route : null;
  const line = loaded?.data?.line ?? null;
  /** Places and sights along the route, by id; empty until its line is there. */
  const corridor = useMemo(() => {
    if (!state.r) return null;
    const all = line ? along([...ours, ...osm, ...sights], line) : [];
    return new Map(all.map((x) => [x.p.id, x]));
  }, [state.r, line, ours, osm, sights]);
  const routeName = state.r ? (ROUTE_NAMES[state.r as keyof typeof ROUTE_NAMES][lang] ?? "") : "";

  // Typing stays local and reaches the URL a moment later.
  const [q, setQ] = useState(state.q);
  const sent = useRef(state.q);
  useEffect(() => {
    if (state.q === sent.current) return;
    sent.current = state.q;
    setQ(state.q);
  }, [state.q]);
  useEffect(() => {
    if (q === sent.current) return;
    const timer = window.setTimeout(() => {
      sent.current = q;
      onChange({ q, place: null });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [q, onChange]);

  // "Add a place": a point first (a tap on the map), then the form in the panel.
  const [adding, setAdding] = useState<{ point: LatLon | null } | null>(null);
  const [mine, setMine] = useState(false);
  const afterLogin = useAfterLogin("map", (what) => {
    if (what === "mine") return setMine(true);
    setFull(false);
    setMine(false);
    setAdding({ point: null });
    onChange({ place: null });
  });

  const list = useMemo(() => {
    const only = savedOnly ? saved : null;
    const pool = withOsm<ServicePlace | GuestPlace, OsmPlace>(ours, osm, osmOn, only);
    return select<Place>(pool, { ...state, q }, { me, saved: only, corridor, fits });
  }, [state, q, me, savedOnly, saved, osm, osmOn, ours, corridor, fits]);
  // With the OpenStreetMap places the list is long: shown 50 at a time.
  const [pages, setPages] = useState(1);
  useEffect(
    () => setPages(1),
    [q, me, savedOnly, fits, osmOn, state.r, state.from, state.filters.join()], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const rows = osmOn || list.length > ours.length ? list.slice(0, pages * PAGE) : list;
  const origin = distanceFrom(state.from, me);
  const near = useMemo(
    () =>
      state.sights && !savedOnly
        ? sights
            .filter((s) => found(q, s.name) && (!corridor || corridor.has(s.id)))
            .map((s) => ({ s, d: corridor?.get(s.id)!.off ?? km(origin, s) }))
            .sort((a, b) =>
              corridor ? corridor.get(a.s.id)!.at - corridor.get(b.s.id)!.at : a.d - b.d,
            )
        : [],
    [state.sights, savedOnly, sights, q, origin, corridor],
  );

  const place: Place | null = state.place
    ? (ours.find((p) => p.id === state.place) ?? osm.find((p) => p.id === state.place) ?? null)
    : null;
  /** The same card, when it is one we checked ourselves. */
  const own = place && !isOsm(place) && !isGuest(place) ? place : null;
  const added = place && isGuest(place) ? place : null;
  const unverified = place && isOsm(place) ? place : null;
  const sight = state.place ? (sights.find((s) => s.id === state.place) ?? null) : null;
  const picked: Place | Sight | null = place ?? sight;

  // Focus follows the card: into it when the visitor opens one, back to the list after.
  const opener = useRef<HTMLElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const wantFocus = useRef(false);
  const [failed, setFailed] = useState(false);
  const open = (id: string, from?: HTMLElement) => {
    opener.current = from ?? null;
    wantFocus.current = true;
    setFull(failed); // the map comes back into view, unless there is none
    onChange({ place: id });
  };
  const close = () => {
    onChange({ place: null });
    const back = opener.current;
    opener.current = null;
    requestAnimationFrame(() => back?.focus({ preventScroll: true }));
  };
  useEffect(() => {
    if (!picked || !wantFocus.current) return;
    wantFocus.current = false;
    heading.current?.focus({ preventScroll: true });
  }, [picked]);
  useEffect(() => {
    if (!picked) return;
    // Escape that closed the login window has been used up.
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const locate = () => {
    if (!("geolocation" in navigator)) return setLocating("fail");
    setLocating("busy");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setMe({ lat: pos.coords.latitude, lon: pos.coords.longitude });
        setLocating("");
      },
      () => setLocating("fail"),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  };

  const save = (id: string) => {
    const next = toggleSaved(saved, id);
    setSaved(next);
    writeSaved(storage, next);
  };

  const savedCount = saved.filter((id) =>
    id.startsWith("osm-")
      ? hasOsm && (!osmRaw || osm.some((p) => p.id === id))
      : ours.some((p) => p.id === id),
  ).length;

  const filtered = state.filters.length > 0 || !!q || savedOnly || !!fits;
  const reset = () => {
    setSavedOnly(false);
    setHideBlocked(false);
    setQ("");
    sent.current = "";
    onChange({ filters: [], q: "", place: null });
  };
  const chipLabel: Record<Chip, string> = {
    water: pt.filters.water,
    grey: pt.filters.grey,
    black: pt.filters.black,
    night: pt.filters.night,
    day: pt.filters.day,
    camping: pt.kinds.camping,
    free: pt.free,
    electricity: pt.electricity,
  };
  const fromLabel = state.r ? t.fromRoute : me ? pt.fromYou : t.fromBase(t.areas[state.from]);
  /** The open card may lie off the chosen route: then the distance is from the base, as usual. */
  const onRoute = picked ? corridor?.get(picked.id) : undefined;
  const pickedFrom =
    state.r && !onRoute ? (me ? pt.fromYou : t.fromBase(t.areas[state.from])) : fromLabel;

  // ---------------------------------------------------------------- the map

  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("maplibre-gl").Map | null>(null);
  const libRef = useRef<MapLibre | null>(null);
  const [ready, setReady] = useState(false);
  const [sat, setSat] = useState(false);
  const openRef = useRef(open);
  openRef.current = open;
  const startRef = useRef({ place, from: state.from });
  const linkedRef = useRef(state.place);
  const addingRef = useRef(false);
  addingRef.current = !!adding;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let dead = false;
    let timer = 0;
    const fail = () => {
      if (dead) return;
      setFailed(true);
      setFull(true);
    };
    void (async () => {
      try {
        if (!document.createElement("canvas").getContext("webgl2")) return fail();
        const [maplibregl, { default: workerUrl }] = await Promise.all([
          import("maplibre-gl"),
          import("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url"),
          import("maplibre-gl/dist/maplibre-gl.css"),
        ]);
        if (dead) return;
        maplibregl.setWorkerUrl(mapWorkerUrl(workerUrl));
        libRef.current = maplibregl;
        const { place: first, from } = startRef.current;
        const bounds = new maplibregl.LngLatBounds();
        SERVICE_PLACES.forEach((p) => bounds.extend([p.lon, p.lat]));
        const at = first ?? (from === "alicante" ? ORIGINS.alicante : null);
        const phone = window.matchMedia(PHONE).matches;
        const map = new maplibregl.Map({
          container: el,
          style: "https://tiles.openfreemap.org/styles/fiord",
          ...(at
            ? { center: [at.lon, at.lat] as [number, number], zoom: first ? 12 : 9 }
            : {
                bounds,
                fitBoundsOptions: {
                  padding: {
                    top: 50,
                    left: 30,
                    right: 30,
                    bottom: phone ? el.clientHeight * 0.4 : 30,
                  },
                },
              }),
          attributionControl: false,
          // Seen here so that the looked-at parts of the map are there offline.
          transformRequest: (url) => {
            remember(url);
            return { url };
          },
          locale: { "NavigationControl.ZoomIn": t.zoomIn, "NavigationControl.ZoomOut": t.zoomOut },
        });
        mapRef.current = map;
        // Not folded: the credit for the map data has to be readable.
        map.addControl(new maplibregl.AttributionControl({ compact: false }), "top-left");
        map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
        // No style after this long, or an error before it arrived: say so, the list stays.
        timer = window.setTimeout(fail, 15000);
        let styled = false;
        map.on("styledata", () => (styled = true));
        map.on("error", () => {
          if (!styled) fail();
        });
        map.on("load", () => {
          if (dead) return;
          window.clearTimeout(timer);
          setFailed(false);
          googleLook(map, lang);
          for (const k of Object.keys(COLOR) as Kind[])
            map.addImage(`pm-${k}`, badge(k), { pixelRatio: 2 });
          map.addSource("pm-route", { type: "geojson", data: routeData(null) });
          for (const [id, color, width] of [
            ["pm-route-edge", "#0D1B2A", 7],
            ["pm-route", "#F4A827", 3.5],
          ] as const)
            map.addLayer({
              id,
              type: "line",
              source: "pm-route",
              layout: { "line-cap": "round", "line-join": "round" },
              paint: { "line-color": color, "line-width": width },
            });
          map.addSource("pm-sights", { type: "geojson", data: points([]) });
          map.addSource("pm-places", {
            type: "geojson",
            data: points([]),
            cluster: true,
            clusterRadius: 44,
            // Thousands of OpenStreetMap points merge into clusters on the way.
            clusterMaxZoom: 11,
          });
          map.addSource("pm-sel", { type: "geojson", data: points([]) });
          map.addSource("pm-me", { type: "geojson", data: points([]) });
          map.addLayer({
            id: "pm-sights",
            type: "symbol",
            source: "pm-sights",
            layout: {
              "icon-image": ["get", "icon"],
              "icon-size": ["interpolate", ["linear"], ["zoom"], 7, 0.55, 12, 0.9],
              "icon-allow-overlap": true,
            },
          });
          map.addLayer({
            id: "pm-sel",
            type: "circle",
            source: "pm-sel",
            paint: {
              "circle-radius": 23,
              "circle-color": "rgba(244,168,39,0.35)",
              "circle-stroke-color": "#F4A827",
              "circle-stroke-width": 3,
            },
          });
          map.addLayer({
            id: "pm-cluster",
            type: "circle",
            source: "pm-places",
            filter: ["has", "point_count"],
            paint: {
              "circle-color": "#F4A827",
              "circle-radius": ["step", ["get", "point_count"], 17, 10, 21, 30, 26, 1000, 32],
              "circle-stroke-color": "#0D1B2A",
              "circle-stroke-width": 2.5,
            },
          });
          map.addLayer({
            id: "pm-count",
            type: "symbol",
            source: "pm-places",
            filter: ["has", "point_count"],
            layout: {
              "text-field": ["get", "point_count_abbreviated"],
              "text-font": ["Noto Sans Regular"],
              "text-size": 14,
              "text-allow-overlap": true,
            },
            paint: { "text-color": "#0D1B2A" },
          });
          map.addLayer({
            id: "pm-point",
            type: "symbol",
            source: "pm-places",
            filter: ["!", ["has", "point_count"]],
            layout: {
              "icon-image": ["get", "icon"],
              "icon-size": ["interpolate", ["linear"], ["zoom"], 7, 0.8, 12, 1.1],
              "icon-allow-overlap": true,
            },
          });
          // The chosen one on top: places next door to each other overlap.
          map.addLayer({
            id: "pm-sel-icon",
            type: "symbol",
            source: "pm-sel",
            layout: {
              "icon-image": ["get", "icon"],
              "icon-size": 1.15,
              "icon-allow-overlap": true,
            },
          });
          map.addLayer({
            id: "pm-me",
            type: "circle",
            source: "pm-me",
            paint: {
              "circle-radius": 8,
              "circle-color": "#3b82f6",
              "circle-stroke-color": "#ffffff",
              "circle-stroke-width": 3,
            },
          });
          for (const layer of ["pm-cluster", "pm-point", "pm-sights"]) {
            map.on("mouseenter", layer, () => (map.getCanvas().style.cursor = "pointer"));
            map.on("mouseleave", layer, () => (map.getCanvas().style.cursor = ""));
          }
          map.on("click", (e) => {
            if (addingRef.current)
              return setAdding({ point: { lat: e.lngLat.lat, lon: e.lngLat.lng } });
            // A finger is not a pixel: look in a small box around the tap.
            const r = 10;
            const hit = map.queryRenderedFeatures(
              [
                [e.point.x - r, e.point.y - r],
                [e.point.x + r, e.point.y + r],
              ],
              { layers: ["pm-point", "pm-cluster", "pm-sights"] },
            )[0];
            if (!hit || hit.geometry.type !== "Point") return;
            const center = hit.geometry.coordinates as [number, number];
            if (hit.layer.id === "pm-cluster") {
              const source = map.getSource("pm-places") as import("maplibre-gl").GeoJSONSource;
              void source
                .getClusterExpansionZoom(Number(hit.properties.cluster_id))
                .then((zoom) => map.easeTo({ center, zoom: zoom + 0.3 }));
            } else openRef.current(String(hit.properties.id));
          });
          setReady(true);
        });
      } catch {
        fail();
      }
    })();
    return () => {
      dead = true;
      window.clearTimeout(timer);
      mapRef.current?.remove();
      mapRef.current = null;
      setReady(false);
    };
  }, [lang]);

  const source = (id: string) =>
    mapRef.current?.getSource(id) as import("maplibre-gl").GeoJSONSource | undefined;
  const shown = useMemo(() => list.map((x) => x.p.id).join(), [list]);
  useEffect(() => {
    if (!ready) return;
    source("pm-places")?.setData(points(list.map(({ p }) => ({ ...p, icon: `pm-${kindOf(p)}` }))));
  }, [ready, shown]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!ready) return;
    source("pm-sights")?.setData(points(near.map(({ s }) => ({ ...s, icon: "pm-sight" }))));
  }, [ready, near]);
  useEffect(() => {
    if (!ready) return;
    source("pm-me")?.setData(points(me ? [{ id: "me", icon: "", ...me }] : []));
  }, [ready, me]);

  // A chosen route is drawn and brought into view, unless a card is open.
  useEffect(() => {
    const map = mapRef.current;
    const lib = libRef.current;
    if (!ready || !map || !lib) return;
    source("pm-route")?.setData(routeData(line));
    if (!line || state.place) return;
    const b = new lib.LngLatBounds();
    line.forEach((p) => b.extend([p[0], p[1]]));
    const phone = window.matchMedia(PHONE).matches;
    const bottom = phone ? (box.current?.clientHeight ?? 0) * 0.4 : 40;
    map.fitBounds(b, { padding: { top: 60, left: 40, right: 40, bottom }, maxZoom: 12 });
  }, [ready, line]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Keeps what we show above the phone's sheet. */
  const lift = (part: number): [number, number] => [
    0,
    window.matchMedia(PHONE).matches ? -(box.current?.clientHeight ?? 0) * part : 0,
  ];
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const icon = place ? `pm-${kindOf(place)}` : "pm-sight";
    const marked = adding
      ? adding.point
        ? [{ id: "new", icon: "pm-guest_parking", ...adding.point }]
        : []
      : picked
        ? [{ ...picked, icon }]
        : [];
    source("pm-sel")?.setData(points(marked));
    // The visitor's own zoom stays (owner, 27.12.2026): the map only moves to the place.
    // Except once, for the place of the link the page was opened with.
    if (!picked) return;
    const linked = picked.id === linkedRef.current;
    linkedRef.current = null;
    map.easeTo({
      center: [picked.lon, picked.lat],
      ...(linked ? { zoom: Math.max(map.getZoom(), 12) } : {}),
      offset: lift(0.33),
    });
  }, [ready, picked?.id, adding?.point]); // eslint-disable-line react-hooks/exhaustive-deps

  // Only a change the visitor made moves the map, not the first drawing.
  const moved = useRef(`${state.from}|`);
  useEffect(() => {
    const key = `${state.from}|${me ? `${me.lat},${me.lon}` : ""}`;
    if (!ready || moved.current === key) return;
    moved.current = key;
    mapRef.current?.easeTo({
      center: [origin.lon, origin.lat],
      zoom: me ? 10 : 9,
      offset: lift(0.18),
    });
  }, [ready, state.from, me]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const map = mapRef.current;
    const lib = libRef.current;
    if (!ready || !map || !lib || !q.trim() || !list.length || state.place) return;
    const b = new lib.LngLatBounds();
    list.forEach(({ p }) => b.extend([p.lon, p.lat]));
    const phone = window.matchMedia(PHONE).matches;
    const bottom = phone ? (box.current?.clientHeight ?? 0) * 0.4 : 40;
    map.fitBounds(b, { padding: { top: 60, left: 40, right: 40, bottom }, maxZoom: 12 });
  }, [ready, q, shown]); // eslint-disable-line react-hooks/exhaustive-deps

  // A filter that leaves nothing on screen: move to what it found.
  useEffect(() => {
    const map = mapRef.current;
    const lib = libRef.current;
    if (!ready || !map || !lib || !list.length || !(state.filters.length || savedOnly)) return;
    const view = map.getBounds();
    if (list.some(({ p }) => view.contains([p.lon, p.lat]))) return;
    const b = new lib.LngLatBounds();
    list.forEach(({ p }) => b.extend([p.lon, p.lat]));
    const phone = window.matchMedia(PHONE).matches;
    const bottom = phone ? (box.current?.clientHeight ?? 0) * 0.4 : 40;
    map.fitBounds(b, { padding: { top: 60, left: 40, right: 40, bottom }, maxZoom: 12 });
  }, [ready, state.filters.join(), savedOnly]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------- the page

  const height = full ? "h-full" : picked || adding?.point ? "h-[68%]" : "h-[38%]";

  return (
    <div className="flex h-[100dvh] min-h-[36rem] flex-col pt-[6.25rem] lg:grid lg:grid-cols-[28rem_minmax(0,1fr)] lg:grid-rows-[auto_minmax(0,1fr)]">
      <div className="min-w-0 border-b border-border/60 px-3 py-2 lg:col-start-1 lg:row-start-1 lg:border-r lg:px-4 lg:py-3">
        <h1 className="font-display text-lg leading-snug text-foreground text-balance lg:text-2xl">
          {t.title(areas)}
        </h1>
        {state.r && (
          <p className="mt-1 flex items-center gap-2 rounded-xl border border-primary/40 bg-primary/10 py-1 pl-3 pr-1 text-xs text-foreground lg:text-sm">
            <span className="min-w-0 flex-1 truncate" title={`${t.alongRoute}: ${routeName}`}>
              {t.alongRoute}: {routeName}
            </span>
            <button
              type="button"
              onClick={() => onChange({ r: null, place: null })}
              aria-label={t.routeClear}
              className={`shrink-0 rounded-full p-1.5 hover:text-primary ${ring}`}
            >
              <X className="h-4 w-4" />
            </button>
          </p>
        )}
        <div
          role="group"
          aria-label={t.filtersLabel}
          className="-mx-3 mt-1 flex gap-2 overflow-x-auto px-3 py-1 lg:mx-0 lg:mt-2 lg:flex-wrap lg:overflow-visible lg:px-0"
        >
          {hasOsm && (
            <button
              type="button"
              aria-pressed={state.osm}
              className={chip(state.osm)}
              onClick={() => onChange({ osm: !state.osm, place: null })}
            >
              {t.osm}
            </button>
          )}
          {CHIPS.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={state.filters.includes(c)}
              className={chip(state.filters.includes(c))}
              onClick={() => onChange({ filters: toggleChip(state.filters, c), place: null })}
            >
              {chipLabel[c]}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={state.sights}
            className={chip(state.sights)}
            onClick={() => onChange({ sights: !state.sights, place: null })}
          >
            <Star className="mr-1 inline h-3.5 w-3.5 -translate-y-px" />
            {t.sights}
          </button>
          <button
            type="button"
            aria-pressed={savedOnly}
            className={chip(savedOnly)}
            onClick={() => {
              setSavedOnly(!savedOnly);
              onChange({ place: null });
            }}
          >
            <Bookmark className="mr-1 inline h-3.5 w-3.5 -translate-y-px" />
            {t.saved} ({savedCount})
          </button>
        </div>
        <div className="mt-1 flex gap-2 lg:mt-2">
          <label className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <span className="sr-only">{t.search}</span>
            <input
              type="search"
              value={q}
              maxLength={60}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t.search}
              // 16px: smaller text makes iPhones zoom into the field.
              className={`w-full rounded-full border border-border/60 bg-surface py-2 pl-9 pr-3 text-base text-foreground lg:text-sm ${ring}`}
            />
          </label>
          <button type="button" onClick={locate} className={`${action} shrink-0`}>
            <LocateFixed className="h-4 w-4 text-primary" />
            {locating === "busy" ? pt.nearBusy : t.nearMe}
          </button>
        </div>
        <p role="status" className="text-xs text-amber-200">
          {locating === "fail" ? t.nearFail : ""}
        </p>
      </div>

      <div className="relative min-h-0 flex-1 lg:contents">
        <div className="absolute inset-0 bg-[#1c4651] lg:relative lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div
            ref={box}
            role="region"
            aria-label={t.mapLabel}
            className="h-full w-full [&_.maplibregl-ctrl-attrib]:text-slate-900"
          />
          {(failed || !ready) && (
            <p
              role="status"
              className="absolute inset-x-4 top-14 z-[1] mx-auto max-w-sm rounded-xl border border-border/60 bg-background/95 px-4 py-3 text-center text-sm text-foreground"
            >
              {failed ? t.mapFail : t.loading}
            </p>
          )}
          {ready && (
            <button
              type="button"
              aria-pressed={sat}
              className={`${action} absolute right-2 top-24 z-[1] px-3 py-1.5 text-xs`}
              onClick={() => {
                setSatellite(mapRef.current!, !sat);
                setSat(!sat);
              }}
            >
              {sat ? t.map : t.satellite}
            </button>
          )}
        </div>

        <div
          className={`absolute inset-x-0 bottom-0 z-10 flex flex-col rounded-t-2xl border-t border-border bg-background shadow-2xl transition-[height] motion-reduce:transition-none ${height} lg:static lg:col-start-1 lg:row-start-2 lg:h-auto lg:min-h-0 lg:rounded-none lg:border-r lg:border-t-0 lg:shadow-none`}
        >
          <button
            type="button"
            hidden={failed}
            aria-expanded={full}
            onClick={() => setFull(!full)}
            className={`flex shrink-0 items-center justify-center gap-2 rounded-t-2xl py-2 text-xs text-muted-foreground lg:hidden ${failed ? "hidden" : ""} ${ring}`}
          >
            {full ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
            {full ? t.collapse : t.expand}
          </button>

          {adding && (
            <AddPlacePanel
              point={adding.point}
              onLocate={(point) => {
                setAdding({ point });
                mapRef.current?.easeTo({
                  center: [point.lon, point.lat],
                  zoom: 15,
                  offset: lift(0.33),
                });
              }}
              onClose={() => setAdding(null)}
              lang={lang}
              t={t}
              pt={pt}
            />
          )}

          {picked && !adding && (
            <article
              key={picked.id}
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-6 pt-1 lg:pt-3"
              aria-labelledby="pm-card-title"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2
                    id="pm-card-title"
                    ref={heading}
                    tabIndex={-1}
                    className="font-display text-xl text-foreground focus:outline-none"
                  >
                    {picked.name}
                  </h2>
                  {unverified && <Unverified t={t} />}
                  {added && <AddedByGuest g={added.guest} t={t} />}
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {place ? placeLine(place, t, pt) : t.sight} ·{" "}
                    {distance(onRoute?.off ?? km(origin, picked))} {pickedFrom}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={close}
                  aria-label={t.close}
                  className={`${action} shrink-0 p-2`}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <a
                  href={directions(picked)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:brightness-110 ${ring}`}
                >
                  <Navigation className="h-4 w-4" /> {pt.route}
                </a>
                <a
                  href={onGoogle(
                    unverified
                      ? // A generic title would not find anything: the point itself does.
                        osmRaw?.find((r) => `osm-${r.i}` === unverified.id)?.n
                        ? [unverified.name, unverified.town].filter(Boolean).join(", ")
                        : `${unverified.lat},${unverified.lon}`
                      : added
                        ? `${added.lat},${added.lon}`
                        : own
                          ? `${own.name}, ${own.town}`
                          : picked.name,
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={action}
                >
                  <Star className="h-4 w-4" /> {pt.google}
                </a>
                {(own ?? sight)?.url && (
                  <a
                    href={(own ?? sight)!.url!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={action}
                  >
                    <ExternalLink className="h-4 w-4" /> {own ? pt.site : t.more}
                  </a>
                )}
                {unverified && (
                  <a
                    href={osmUrl(unverified.id)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={action}
                  >
                    <ExternalLink className="h-4 w-4" /> {t.osmObject}
                  </a>
                )}
                {place && (
                  <button
                    type="button"
                    aria-pressed={saved.includes(place.id)}
                    onClick={() => save(place.id)}
                    className={action}
                  >
                    {saved.includes(place.id) ? (
                      <BookmarkCheck className="h-4 w-4 text-primary" />
                    ) : (
                      <Bookmark className="h-4 w-4" />
                    )}
                    {saved.includes(place.id) ? t.isSaved : t.save}
                  </button>
                )}
                <ShareButton
                  path={`/mapa?${unverified ? "o=1&" : ""}place=${picked.id}`}
                  name={picked.name}
                  lang={lang}
                  t={t}
                />
              </div>
              {sight?.photo && (
                <figure className="mt-4">
                  <img
                    src={`/images/sights/${sight.id}.webp`}
                    alt={sight.name}
                    width={sight.photo.w}
                    height={sight.photo.h}
                    decoding="async"
                    className="max-h-80 w-full rounded-2xl bg-muted/40 object-contain"
                  />
                  <figcaption className="mt-1.5 text-xs text-muted-foreground">
                    <a
                      href={sight.photo.page}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`underline underline-offset-2 hover:text-primary ${ring}`}
                    >
                      {t.photo}: {sight.photo.by} · {sight.photo.lic} · Wikimedia Commons
                    </a>
                  </figcaption>
                </figure>
              )}
              {place && camper && <Fit p={place} camper={camper} t={t} lang={lang} />}
              {place && <Facts p={place} t={t} pt={pt} lang={lang} />}
              {place && community && (
                <PlaceGuestNotes placeId={place.id} data={community} lang={lang} t={t} pt={pt} />
              )}
              {unverified && (
                <p className="mt-4 text-xs text-muted-foreground">
                  {t.osmNote}. <OsmCredit />
                </p>
              )}
              {own && (
                <>
                  <p className="mt-4 text-xs text-muted-foreground">
                    {pt.checked}: {date(own.checked)} · {t.sources}:{" "}
                    {own.sources.map((url, i) => (
                      <span key={url}>
                        {i > 0 && ", "}
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline hover:text-foreground"
                        >
                          {host(url)}
                        </a>
                      </span>
                    ))}
                  </p>
                  <p className="mt-2 text-xs text-muted-foreground">{pt.warn}</p>
                </>
              )}
            </article>
          )}

          {/* Stays in the page while a card is open: the scroll position and the text for search engines. */}
          <div
            className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-6 lg:px-4 lg:pt-3 ${picked || adding ? "hidden" : ""}`}
          >
            {/* On a phone the full sheet covers the message drawn over the map. */}
            {failed && (
              <p role="status" className="mb-2 pt-2 text-sm text-amber-200 lg:hidden">
                {t.mapFail}
              </p>
            )}
            <p className="text-sm leading-relaxed text-muted-foreground">
              {t.intro(SERVICE_PLACES.length, areas)}
            </p>
            {!state.r && (
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span>{t.from}</span>
                {(Object.keys(ORIGINS) as Origin[]).map((o) => (
                  <button
                    key={o}
                    type="button"
                    aria-pressed={!me && state.from === o}
                    className={`${chip(!me && state.from === o)} px-2.5 py-1 text-xs`}
                    onClick={() => {
                      setMe(null);
                      setLocating("");
                      onChange({ from: o });
                    }}
                  >
                    {t.areas[o]}
                  </button>
                ))}
                {me && <span className="text-foreground">· {t.nearMe}</span>}
              </div>
            )}
            <label className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
              <span className="shrink-0">{t.route}</span>
              <select
                value={state.r ?? ""}
                onChange={(e) => onChange({ r: e.target.value || null, place: null })}
                // 16px: smaller text makes iPhones zoom into the field.
                className={`min-w-0 flex-1 truncate rounded-full border border-border/60 bg-surface px-3 py-1.5 text-base text-foreground lg:text-sm ${ring}`}
              >
                <option value="">{t.routeNo}</option>
                {Object.entries(ROUTE_NAMES).map(([slug, name]) => (
                  <option key={slug} value={slug}>
                    {name[lang] ?? name.es}
                  </option>
                ))}
              </select>
            </label>
            <label className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
              <span className="shrink-0">{t.camper}</span>
              <select
                value={state.v ?? ""}
                onChange={(e) => onChange({ v: e.target.value || null })}
                className={`min-w-0 flex-1 truncate rounded-full border border-border/60 bg-surface px-3 py-1.5 text-base text-foreground lg:text-sm ${ring}`}
              >
                <option value="">{t.camperNone}</option>
                {activeVehicles().map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </label>
            {camper && (
              <button
                type="button"
                aria-pressed={hideBlocked}
                className={`${chip(hideBlocked)} mt-2 whitespace-normal text-left`}
                onClick={() => setHideBlocked(!hideBlocked)}
              >
                {t.hideBlocked}
              </button>
            )}
            {community && (
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => afterLogin("add")} className={action}>
                  {t.guest.addPlace}
                </button>
                <button
                  type="button"
                  aria-expanded={mine}
                  onClick={() => (mine ? setMine(false) : afterLogin("mine"))}
                  className={action}
                >
                  {t.guest.mine}
                </button>
              </div>
            )}
            {mine && (
              <MyNotes
                t={t}
                placeName={(id) =>
                  ours.find((p) => p.id === id)?.name ??
                  osm.find((p) => p.id === id)?.name ??
                  (id.startsWith("osm-") ? "OpenStreetMap" : null)
                }
                onOpen={(id) => open(id)}
              />
            )}
            <div className="mt-3 flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-foreground" aria-live="polite">
                {t.count(list.length)}
              </h2>
              {filtered && (
                <button
                  type="button"
                  onClick={reset}
                  className={`rounded text-xs text-primary underline ${ring}`}
                >
                  {t.clear}
                </button>
              )}
            </div>
            {osmOn && (
              <p className="mt-1 text-xs text-muted-foreground">
                <OsmCredit />
              </p>
            )}
            {wantsOsm && osmStatus && (
              <p
                role="status"
                className={`mt-2 text-sm ${osmStatus === "fail" ? "text-amber-200" : "text-muted-foreground"}`}
              >
                {osmStatus === "fail" ? t.osmFail : t.osmLoading}
              </p>
            )}
            {state.r && !line && (
              <p
                role="status"
                className={`mt-2 text-sm ${loaded ? "text-amber-200" : "text-muted-foreground"}`}
              >
                {loaded ? t.routeFail : t.routeLoading}
              </p>
            )}
            {list.length === 0 && (!state.r || line) && (
              <div className="mt-3 rounded-2xl border border-border/60 bg-surface p-4 text-sm text-foreground">
                <p>
                  {savedOnly && !saved.length
                    ? t.savedEmpty
                    : state.r && !filtered
                      ? t.routeNone
                      : pt.none}
                </p>
                <button
                  type="button"
                  onClick={state.r && !filtered ? () => onChange({ r: null, place: null }) : reset}
                  className={`${action} mt-3`}
                >
                  {state.r && !filtered ? t.routeClear : t.clear}
                </button>
              </div>
            )}
            <ul className="mt-2 space-y-2">
              {rows.map(({ p, d }) => (
                <li
                  key={p.id}
                  className="relative flex gap-3 rounded-2xl border border-border/60 bg-surface p-3 hover:border-primary/60 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary"
                >
                  <Pin kind={kindOf(p)} />
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-semibold text-foreground">
                      <button
                        type="button"
                        className="text-left after:absolute after:inset-0 focus:outline-none"
                        onClick={(e) => open(p.id, e.currentTarget)}
                      >
                        {p.name}
                      </button>
                    </h3>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {placeLine(p, t, pt)} · {distance(d)} {fromLabel}
                      {saved.includes(p.id) && (
                        <BookmarkCheck
                          className="ml-1 inline h-3.5 w-3.5 text-primary"
                          aria-label={t.isSaved}
                        />
                      )}
                    </p>
                    {isOsm(p) && <Unverified t={t} />}
                    {isGuest(p) && <AddedByGuest g={p.guest} t={t} />}
                    {camper && <WontFit p={p} camper={camper} t={t} lang={lang} />}
                    <Badges p={p} pt={pt} />
                    {isGuest(p) && p.guest.text && (
                      <p className="mt-1.5 line-clamp-2 break-words text-xs leading-relaxed text-foreground/80">
                        {p.guest.text}
                      </p>
                    )}
                    {!isOsm(p) && !isGuest(p) && (p.note[lang] ?? p.note.es) && (
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-foreground/80">
                        {p.note[lang] ?? p.note.es}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            {rows.length < list.length && (
              <button
                type="button"
                onClick={() => setPages(pages + 1)}
                className={`${action} mt-3 w-full justify-center`}
              >
                {t.showMore}
              </button>
            )}
            {near.length > 0 && (
              <>
                <h2 className="mt-5 text-sm font-semibold text-foreground">{t.sightsTitle}</h2>
                <ul className="mt-2 space-y-2">
                  {near.map(({ s, d }) => (
                    <li
                      key={s.id}
                      className="relative flex gap-3 rounded-2xl border border-border/60 bg-surface p-3 hover:border-primary/60 focus-within:ring-2 focus-within:ring-primary"
                    >
                      {s.photo ? (
                        <img
                          src={`/images/sights/${s.id}.webp`}
                          alt=""
                          width={64}
                          height={64}
                          loading="lazy"
                          decoding="async"
                          className="h-16 w-16 shrink-0 rounded-xl object-cover"
                        />
                      ) : (
                        <Pin kind="sight" />
                      )}
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-foreground">
                          <button
                            type="button"
                            className="text-left after:absolute after:inset-0 focus:outline-none"
                            onClick={(e) => open(s.id, e.currentTarget)}
                          >
                            {s.name}
                          </button>
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          {distance(d)} {fromLabel}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <p className="mt-4 text-xs text-muted-foreground">{pt.warn}</p>
            <p className="mt-2 text-xs text-muted-foreground">
              <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-foreground"
              >
                © OpenStreetMap contributors
              </a>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function toGuest(g: GuestPlaceData, title: string): GuestPlace {
  const free = g.fee === "free";
  const price = free ? 0 : (g.price ?? null);
  const stay = g.overnight === "yes";
  return {
    id: g.id,
    guest: g,
    kind: g.kind,
    name: g.placeName || title,
    town: g.town ?? "",
    lat: g.lat,
    lon: g.lon,
    water: g.water ?? null,
    grey: g.grey ?? null,
    black: g.black ?? null,
    electricity: g.electricity ?? null,
    overnight: g.overnight ?? null,
    night: stay ? price : null,
    service: !stay && free ? 0 : null,
  };
}

/** "Campsite · Town"; an unnamed OpenStreetMap place already has its type as the name. */
function placeLine(p: Place, t: PlacesMapText, pt: PlacesText) {
  const type = isOsm(p) ? t.osmType[p.osm] : pt.kinds[p.kind];
  return p.town ? `${type} · ${p.town}` : type;
}

function Unverified({ t }: { t: PlacesMapText }) {
  return (
    <span
      className="mt-1 inline-block rounded-full border px-2 py-0.5 text-[11px]"
      style={{ borderColor: OSM_COLOR, color: OSM_COLOR }}
    >
      {t.unverified}
    </span>
  );
}

function AddedByGuest({ g, t }: { g: GuestPlaceData; t: PlacesMapText }) {
  return (
    <span
      className="mt-1 inline-block rounded-full border px-2 py-0.5 text-[11px]"
      style={{ borderColor: GUEST_COLOR, color: GUEST_COLOR }}
    >
      {t.guest.addedBy}: {g.author || t.guest.anonymous}
      {g.date && `, ${day(g.date)}`}
    </span>
  );
}

/** The red mark of a place whose known limit the camper exceeds. */
function WontFit({
  p,
  camper,
  t,
  lang,
}: {
  p: Place;
  camper: Size;
  t: PlacesMapText;
  lang: LanguageCode;
}) {
  const over = isOsm(p) ? blocked(p, camper) : null;
  if (!over) return null;
  const limits = [
    over.height && t.limitHeight(metres(over.height, lang, 1)),
    over.length && t.limitLength(metres(over.length, lang)),
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <span className="mr-1 mt-1 inline-block rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white">
      {t.wontFit(limits)}
    </span>
  );
}

/** The card: the red mark, and a plain "unknown" for every limit the data does not have. */
function Fit(props: { p: Place; camper: Size; t: PlacesMapText; lang: LanguageCode }) {
  const missing = unknownLimits(isOsm(props.p) ? props.p : {});
  return (
    <div className="mt-3">
      <WontFit {...props} />
      {missing && <p className="text-sm text-amber-200">{props.t.limitUnknown[missing]}</p>}
    </div>
  );
}

function OsmCredit() {
  return (
    <a
      href="https://www.openstreetmap.org/copyright"
      target="_blank"
      rel="noopener noreferrer"
      className="relative underline hover:text-foreground"
    >
      © OpenStreetMap contributors (ODbL)
    </a>
  );
}

/** The facts of a card: yes, no and unknown are three different answers. */
function Facts({
  p,
  t,
  pt,
  lang,
}: {
  p: Place;
  t: PlacesMapText;
  pt: PlacesText;
  lang: LanguageCode;
}) {
  const stay =
    p.overnight === "yes"
      ? pt.night
      : p.overnight === "day_only"
        ? t.stayDay
        : p.overnight === "no"
          ? t.stayNo
          : t.stayUnknown;
  const money = (v: number | null) => (v === null ? t.unknown : v === 0 ? pt.free : `${v} €`);
  const services: [string, boolean | null][] = [
    [pt.filters.water, p.water],
    [pt.filters.grey, p.grey],
    [pt.filters.black, p.black],
    [pt.electricity, p.electricity],
  ];
  const note = isOsm(p) ? "" : isGuest(p) ? p.guest.text : (p.note[lang] ?? p.note.es);
  return (
    <>
      <p
        className={`mt-3 flex items-start gap-2 rounded-xl border px-3 py-2 text-sm ${
          p.overnight === "yes"
            ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-100"
            : "border-amber-400/40 bg-amber-400/10 text-amber-100"
        }`}
      >
        {p.overnight === "yes" ? (
          <Moon className="mt-0.5 h-4 w-4 shrink-0" />
        ) : (
          <Sun className="mt-0.5 h-4 w-4 shrink-0" />
        )}
        {stay}
      </p>
      <dl className="mt-3 text-sm">
        {services.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3 border-b border-border/40 py-1.5">
            <dt className="text-foreground/85">{label}</dt>
            <dd
              className={
                value === true
                  ? "font-medium text-emerald-300"
                  : value === false
                    ? "text-rose-300"
                    : "text-muted-foreground"
              }
            >
              {value === true ? t.yes : value === false ? t.no : t.unknown}
            </dd>
          </div>
        ))}
        {isOsm(p) && (
          <>
            <div className="flex justify-between gap-3 border-b border-border/40 py-1.5">
              <dt className="text-foreground/85">{t.paid}</dt>
              <dd className="text-foreground">
                {p.fee === null ? t.unknown : p.fee ? t.yes : t.no}
              </dd>
            </div>
            {[[t.maxHeight, p.maxheight] as const, [t.maxLength, p.maxlength] as const].map(
              ([label, value]) =>
                value !== null && (
                  <div
                    key={label}
                    className="flex justify-between gap-3 border-b border-border/40 py-1.5"
                  >
                    <dt className="text-foreground/85">{label}</dt>
                    <dd className="text-foreground">
                      {lang === "ru" || lang === "uk"
                        ? `${metres(value, lang)} м`
                        : `${metres(value, lang)} m`}
                    </dd>
                  </div>
                ),
            )}
          </>
        )}
        {isGuest(p) && (
          <>
            {p.guest.fee && (
              <div className="flex justify-between gap-3 border-b border-border/40 py-1.5">
                <dt className="text-foreground/85">{t.guest.fee}</dt>
                <dd className="text-foreground">
                  {p.guest.fee === "free" ? t.guest.free : t.paid}
                </dd>
              </div>
            )}
            {p.guest.price !== null && p.guest.price !== undefined && (
              <div className="flex justify-between gap-3 border-b border-border/40 py-1.5">
                <dt className="text-foreground/85">{t.guest.priceEur}</dt>
                <dd className="text-foreground">{p.guest.price}</dd>
              </div>
            )}
          </>
        )}
        {!isOsm(p) && !isGuest(p) && (p.overnight === "yes" || p.night !== null) && (
          <div className="flex justify-between gap-3 border-b border-border/40 py-1.5">
            <dt className="text-foreground/85">
              {t.price}: {p.overnight === "yes" ? t.priceNight : pt.dayOnly}
            </dt>
            <dd className="text-foreground">{money(p.night)}</dd>
          </div>
        )}
        {!isOsm(p) && !isGuest(p) && (p.service !== null || p.overnight !== "yes") && (
          <div className="flex justify-between gap-3 border-b border-border/40 py-1.5">
            <dt className="text-foreground/85">
              {t.price}: {t.priceService}
            </dt>
            <dd className="text-foreground">{money(p.service)}</dd>
          </div>
        )}
      </dl>
      {note && (
        <p className="mt-3 break-words text-sm leading-relaxed text-foreground/90">{note}</p>
      )}
    </>
  );
}

/** The phone's own share sheet, else the clipboard, else the link on screen. */
function ShareButton({
  path,
  name,
  lang,
  t,
}: {
  path: string;
  name: string;
  lang: LanguageCode;
  t: PlacesMapText;
}) {
  const [status, setStatus] = useState<"" | "copied" | "fail">("");
  const link = () => window.location.origin + hrefWithLanguage(path, lang);
  const share = async () => {
    const url = link();
    try {
      if (navigator.share) return await navigator.share({ title: name, url });
      await navigator.clipboard.writeText(url);
      setStatus("copied");
    } catch (err) {
      // Closing the share sheet is not a failure.
      if ((err as Error).name !== "AbortError") setStatus("fail");
    }
  };
  return (
    <>
      <button type="button" onClick={() => void share()} className={action}>
        <Share2 className="h-4 w-4" /> {t.share}
      </button>
      <span role="status" className="w-full select-all break-all text-xs text-muted-foreground">
        {status === "copied" ? t.copied : status === "fail" ? `${t.copyFail} ${link()}` : ""}
      </span>
    </>
  );
}
