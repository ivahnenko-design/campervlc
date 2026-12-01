// Builds src/data/routes-overview.json from the per-route map files: one light
// line per route for the "all routes" map on the home page.
// Run after scripts/route-map.mjs: node scripts/route-overview.mjs
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const dir = join(root, "src/data/route-maps");
const rad = (d) => (d * Math.PI) / 180;
function segKm(p, a, b) {
  const kx = Math.cos(rad(p[1])) * 111.32, ky = 110.57;
  const ax = (a[0] - p[0]) * kx, ay = (a[1] - p[1]) * ky, bx = (b[0] - p[0]) * kx, by = (b[1] - p[1]) * ky;
  const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
  return Math.hypot(ax + t * dx, ay + t * dy);
}
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  let max = 0, idx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = segKm(pts[i], pts[0], pts[pts.length - 1]);
    if (d > max) { max = d; idx = i; }
  }
  if (max <= tol) return [pts[0], pts[pts.length - 1]];
  return [...simplify(pts.slice(0, idx + 1), tol).slice(0, -1), ...simplify(pts.slice(idx), tol)];
}
const all = readdirSync(dir).filter((f) => f.endsWith(".json")).sort().map((f) => {
  const d = JSON.parse(readFileSync(join(dir, f), "utf8"));
  const places = d.pois.filter((p) => p.k === "area" || p.k === "dump").length;
  return { slug: d.slug, km: d.km, places, line: simplify(d.line, 1.2).map(([x, y]) => [Math.round(x * 1e4) / 1e4, Math.round(y * 1e4) / 1e4]) };
});
// Area maps (no driving line) are not routes.
const out = all.filter((r) => r.line.length);
writeFileSync(join(root, "src/data/routes-overview.json"), JSON.stringify(out));
console.log(out.map((r) => `${r.slug} ${r.line.length} pts`).join(", "));
