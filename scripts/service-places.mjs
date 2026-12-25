// Draws the checked service points (src/data/service-places.json) on the guide maps, so the
// map and the list under it show the same places:
//   areas-autocaravanas-valencia.json: every checked place + the sights already on the map;
//   vaciar-aguas-autocaravana-valencia.json: only the places with water or waste disposal;
//   areas-autocaravanas-alicante.json: every checked place of the Alicante zone.
// Run after editing service-places.json:  node scripts/service-places.mjs
// (scripts/route-map.mjs area mode would put the raw OpenStreetMap points back: run this after it.)
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), "utf8"));
const all = read("src/data/service-places.json").places;
// Places without a zone are the first list, around Valencia.
const places = all.filter((x) => !x.zone);
const alicante = all.filter((x) => x.zone === "alicante");
const areaPath = "src/data/route-maps/areas-autocaravanas-valencia.json";
const area = read(areaPath);

const poiOf = (x) => {
  const k =
    x.kind === "camping"
      ? "camping"
      : x.kind === "day_parking"
        ? "day"
        : x.kind === "service"
          ? x.grey || x.black
            ? "dump"
            : "water"
          : "area";
  const o = { k, n: x.name, p: [x.lon, x.lat] };
  if (k === "area" || k === "camping") {
    if (x.night === 0) o.f = 0;
    else if (x.night != null) o.f = 1;
  }
  if (x.grey || x.black) o.d = 1;
  if (x.water) o.w = 1;
  if (x.electricity) o.e = 1;
  if (x.night) o.ch = `${x.night} EUR`;
  if (x.url) o.u = x.url;
  return o;
};

const checked = places.map(poiOf);
const sights = area.pois.filter((p) => p.k === "sight");
const write = (path, data) => writeFileSync(new URL(path, root), JSON.stringify(data));

write(areaPath, { ...area, pois: [...checked, ...sights] });
write("src/data/route-maps/vaciar-aguas-autocaravana-valencia.json", {
  ...area,
  slug: "vaciar-aguas-autocaravana-valencia",
  pois: places.filter((x) => x.water || x.grey || x.black).map(poiOf),
});
write("src/data/route-maps/areas-autocaravanas-alicante.json", {
  slug: "areas-autocaravanas-alicante",
  km: 0,
  line: area.line,
  stops: [{ n: "Camper Retreat VLC (Alicante)", p: [-0.47378, 38.36188], t: "stop" }],
  pois: alicante.map(poiOf),
});
console.log(`map: ${alicante.length} Alicante + ${checked.length} checked places, ${sights.length} sights kept`);
