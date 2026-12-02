import type { ExpressionSpecification, Map as MapLibreMap } from "maplibre-gl";

/**
 * Recolours the OpenFreeMap "fiord" basemap into the dark teal look people know from
 * Google Maps at night, and shows place names in the visitor's language when the map
 * data has them. Call it once, in the map's "load" event, before adding our own layers.
 * A layer the style no longer has is skipped, so a style update cannot break the page.
 */
const LAND = "#1c4651";
const PAINT: Record<string, Record<string, unknown>> = {
  background: { "background-color": LAND },
  water: { "fill-color": "#0d2146" },
  waterway: { "line-color": "#0d2146" },
  landuse_residential: { "fill-color": "#215560", "fill-opacity": 0.5 },
  landcover_wood: { "fill-color": "#2b3a66", "fill-opacity": 0.5 },
  landcover_ice_shelf: { "fill-color": "#3a6570" },
  park: { "fill-color": "#1f5a5f", "fill-opacity": 0.6 },
  park_outline: { "line-color": "#2a6a6c" },
  building: { "fill-color": "#173b45" },
  road_area_pier: { "fill-color": LAND },
  road_pier: { "line-color": LAND },
  highway_path: { "line-color": "#2a5c66" },
  highway_minor: { "line-color": "#2c626c" },
  highway_major_casing: { "line-color": "#163c46" },
  highway_major_inner: { "line-color": "#34737d" },
  highway_major_subtle: { "line-color": "#2f6a74" },
  highway_motorway_casing: { "line-color": "#143842" },
  highway_motorway_inner: { "line-color": "#458d97" },
  highway_motorway_subtle: { "line-color": "#3b7e88" },
  tunnel_motorway_casing: { "line-color": "#163c46" },
  tunnel_motorway_inner: { "line-color": "#2f6a74" },
  railway: { "line-color": "#255560" },
  railway_dashline: { "line-color": "#2f6a74" },
  railway_service: { "line-color": "#255560" },
  railway_transit: { "line-color": "#255560" },
  "aeroway-area": { "fill-color": "#215560" },
  "aeroway-runway": { "line-color": "#2c626c" },
  "aeroway-runway-casing": { "line-color": "#2c626c" },
  "aeroway-taxiway": { "line-color": "#2c626c" },
  boundary_state: { "line-color": "rgba(226,236,238,0.3)" },
  "boundary_country_z0-4": { "line-color": "rgba(236,243,244,0.8)" },
  "boundary_country_z5-": { "line-color": "rgba(236,243,244,0.8)" },
  water_name: { "text-color": "#86a8d2", "text-halo-color": "#0d2146" },
  highway_name_other: { "text-color": "#a9c4c9", "text-halo-color": "#123540" },
  highway_ref: { "text-color": "#d5e6e9", "text-halo-color": "#123540" },
};
const HALO = "#0f2f39";
const LABELS: Record<string, string> = {
  place_other: "#b7cdd1",
  place_suburb: "#b7cdd1",
  place_village: "#c9dadd",
  place_town: "#eef4f5",
  place_city: "#ffffff",
  place_city_large: "#ffffff",
  place_state: "#9fb8bd",
  place_country_other: "#c9dadd",
  place_country_minor: "#c9dadd",
  place_country_major: "#dde8ea",
  place_continent: "#dde8ea",
};

/** Rounded box that stretches around a label (road shields, name pills). */
export function boxImage(fill: string, stroke: string, radius: number): ImageData {
  const S = 40;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.beginPath();
  g.roundRect(2, 2, S - 4, S - 4, radius);
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = 2;
  g.strokeStyle = stroke;
  g.stroke();
  return g.getImageData(0, 0, S, S);
}
export const BOX_OPTIONS = {
  pixelRatio: 2,
  stretchX: [[14, 26]] as [number, number][],
  stretchY: [[14, 26]] as [number, number][],
  content: [10, 8, 30, 32] as [number, number, number, number],
};

export function googleLook(map: MapLibreMap, lang: string) {
  const has = (id: string) => !!map.getLayer(id);
  for (const [id, props] of Object.entries(PAINT)) {
    if (!has(id)) continue;
    for (const [k, v] of Object.entries(props)) map.setPaintProperty(id, k as never, v as never);
  }
  // Names: the visitor's language first, then Latin script, then the local name.
  const name = [
    "coalesce",
    ["get", `name:${lang}`],
    ["get", "name:latin"],
    ["get", "name"],
  ] as ExpressionSpecification;
  for (const [id, color] of Object.entries(LABELS)) {
    if (!has(id)) continue;
    map.setPaintProperty(id, "text-color", color);
    map.setPaintProperty(id, "text-halo-color", HALO);
    map.setPaintProperty(id, "text-halo-width", 1.4);
    map.setLayoutProperty(id, "text-field", name);
  }
  if (has("water_name")) map.setLayoutProperty("water_name", "text-field", name);
  // Road numbers (A61, AP-7) on a pink shield.
  if (has("highway_ref")) {
    if (!map.hasImage("look-shield"))
      map.addImage("look-shield", boxImage("#f2a7b0", "#6d2a34", 7), BOX_OPTIONS);
    // The style ships this layer hidden and for motorways only.
    map.setLayoutProperty("highway_ref", "visibility", "visible");
    map.setFilter("highway_ref", [
      "all",
      ["has", "ref"],
      ["match", ["get", "class"], ["motorway", "trunk", "primary"], true, false],
    ]);
    map.setLayoutProperty("highway_ref", "symbol-spacing", 480);
    map.setLayoutProperty("highway_ref", "icon-rotation-alignment", "viewport");
    map.setPaintProperty("highway_ref", "text-translate", [0, 0]);
    map.setLayoutProperty("highway_ref", "icon-image", "look-shield");
    map.setLayoutProperty("highway_ref", "icon-text-fit", "both");
    map.setLayoutProperty("highway_ref", "icon-text-fit-padding", [1, 3, 1, 3]);
    map.setLayoutProperty("highway_ref", "text-size", 10.5);
    map.setPaintProperty("highway_ref", "text-color", "#3a0f17");
    map.setPaintProperty("highway_ref", "text-halo-width", 0);
  }
}

/**
 * Satellite view: Sentinel-2 cloudless 2016 by EOX (CC BY 4.0, 10 m per pixel, free public
 * tiles without an uptime promise). With VITE_MAPTILER_KEY set, MapTiler's sharper imagery
 * is used instead. Roads, borders and names stay on top of the picture.
 */
const AREA_LAYERS = [
  "water",
  "landuse_residential",
  "landcover_wood",
  "landcover_ice_shelf",
  "park",
  "park_outline",
  "building",
  "aeroway-area",
];
export function setSatellite(map: MapLibreMap, on: boolean) {
  if (!map.getSource("look-sat")) {
    const key = import.meta.env.VITE_MAPTILER_KEY as string | undefined;
    map.addSource("look-sat", {
      type: "raster",
      tileSize: 256,
      maxzoom: key ? 20 : 14,
      tiles: [
        key
          ? `https://api.maptiler.com/tiles/satellite-v2/{z}/{x}/{y}.jpg?key=${key}`
          : "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg",
      ],
      attribution: key
        ? '<a href="https://www.maptiler.com/copyright/" target="_blank" rel="noopener">© MapTiler</a>'
        : '<a href="https://cloudless.eox.at" target="_blank" rel="noopener">EOxCloudless</a> by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016)',
    });
    // Just above the plain background, under everything else.
    const first = map.getStyle().layers.find((l) => l.type !== "background")?.id;
    map.addLayer(
      { id: "look-sat", type: "raster", source: "look-sat", layout: { visibility: "none" } },
      first,
    );
  }
  map.setLayoutProperty("look-sat", "visibility", on ? "visible" : "none");
  for (const id of AREA_LAYERS)
    if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", on ? "none" : "visible");
}
