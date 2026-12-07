// Thins out the "sight" points of the route maps to the best known ones (owner, 2026-12-07:
// a route showed "140 sights" while only a dozen icons fitted on screen).
// Run after scripts/route-map.mjs: node scripts/route-map-sights.mjs [slug ...]
//   - every sight is given to its nearest stop of the article (stops within MAX_KM only);
//   - per stop the PER_STOP sights with the most Wikipedia language editions are kept
//     (Wikidata sitelinks: a plain, checkable measure of how well known a place is),
//     and only those with at least MIN_LINKS editions;
//   - area maps (one stop, no driving line) are left as they are.
// Network: Wikipedia + Wikidata APIs. Results are cached in scripts/route-map-sights-cache.json.
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const DIR = join(root, "src/data/route-maps");
const CACHE_FILE = join(root, "scripts/route-map-sights-cache.json");
const PER_STOP = 4;
const MAX_KM = 35;
// Fewer language editions than this = a local curiosity, not worth a detour.
const MIN_LINKS = 3;
// OpenStreetMap links these to the wrong article (a tree species, a karst term), which
// would make them look famous.
const WRONG_LINK = ["Dragoeiro", "Campos de lapiás"];
// Wikimedia asks bots for a descriptive agent with a contact URL.
const UA = { "user-agent": "campervlc-route-map/1.0 (https://campervlc.com)", "api-user-agent": "campervlc-route-map/1.0 (https://campervlc.com)" };

const cache = existsSync(CACHE_FILE) ? JSON.parse(readFileSync(CACHE_FILE, "utf8")) : {};
const rad = (d) => (d * Math.PI) / 180;
function km(a, b) {
  const dLat = rad(b[1] - a[1]), dLon = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function getJson(url) {
  for (let i = 0; i < 6; i++) {
    const r = await fetch(url, { headers: UA });
    if (r.ok) return r.json();
    // 429: wait as long as asked (or a growing pause) and try again.
    await sleep(Math.max(+(r.headers.get("retry-after") || 0) * 1000, 15000 * (i + 1)));
  }
  throw new Error(`fetch failed: ${url}`);
}

// "https://ca.wikipedia.org/wiki/Torre_de_Paterna" -> ["ca", "Torre de Paterna"]
function article(u) {
  const m = /^https:\/\/([a-z-]+)\.wikipedia\.org\/wiki\/(.+)$/.exec(u || "");
  return m ? [m[1], decodeURIComponent(m[2]).replace(/_/g, " ")] : null;
}

// Number of Wikipedia language editions per article URL (0 when unknown).
async function fame(urls) {
  const todo = urls.filter((u) => cache[u] === undefined && article(u));
  const byLang = {};
  for (const u of todo) (byLang[article(u)[0]] ??= []).push(u);
  const qid = {};
  for (const [lang, list] of Object.entries(byLang)) {
    for (let i = 0; i < list.length; i += 20) {
      const part = list.slice(i, i + 20);
      const titles = part.map((u) => article(u)[1]);
      const j = await getJson(`https://${lang}.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=pageprops&ppprop=wikibase_item&titles=${encodeURIComponent(titles.join("|"))}`);
      const norm = {};
      for (const x of j.query?.normalized || []) norm[x.from] = x.to;
      for (const x of j.query?.redirects || []) norm[norm[x.from] ?? x.from] = x.to;
      const pages = Object.values(j.query?.pages || {});
      for (const u of part) {
        let t = article(u)[1];
        t = norm[t] ?? t;
        t = norm[t] ?? t;
        const pg = pages.find((p) => p.title === t);
        qid[u] = pg?.pageprops?.wikibase_item || null;
        if (!qid[u]) cache[u] = 0;
      }
      await sleep(1200);
    }
  }
  const ids = [...new Set(Object.values(qid).filter(Boolean))];
  const links = {};
  for (let i = 0; i < ids.length; i += 50) {
    const j = await getJson(`https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=sitelinks&ids=${ids.slice(i, i + 50).join("|")}`);
    for (const [id, e] of Object.entries(j.entities || {}))
      links[id] = Object.keys(e.sitelinks || {}).filter((k) => /wiki$/.test(k) && !/^(commons|species|meta|wikidata)wiki$/.test(k)).length;
    await sleep(1200);
  }
  for (const [u, id] of Object.entries(qid)) if (id) cache[u] = links[id] ?? 0;
  writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 0));
  return (u) => cache[u] ?? 0;
}

const slugs = process.argv.slice(2).length
  ? process.argv.slice(2)
  : readdirSync(DIR).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));
for (const slug of slugs) {
  const file = join(DIR, `${slug}.json`);
  const d = JSON.parse(readFileSync(file, "utf8"));
  const stops = d.stops.filter((s) => s.t !== "end");
  // The same place is often mapped twice (a building and its grounds): one point per article.
  const seen = new Set();
  d.pois = d.pois.filter((p) => {
    if (p.k !== "sight") return true;
    if (WRONG_LINK.some((w) => p.n.startsWith(w))) return false;
    if (seen.has(p.u)) return false;
    seen.add(p.u);
    return true;
  });
  const sights = d.pois.filter((p) => p.k === "sight");
  if (stops.length < 2 || !sights.length) continue;
  const score = await fame(sights.map((s) => s.u));
  const groups = new Map();
  for (const s of sights) {
    let best = null, bd = Infinity;
    stops.forEach((st, i) => {
      const dd = km(s.p, st.p);
      if (dd < bd) (bd = dd), (best = i);
    });
    if (bd > MAX_KM) continue;
    if (!groups.has(best)) groups.set(best, []);
    groups.get(best).push(s);
  }
  const keep = new Set();
  for (const list of groups.values())
    list.sort((a, b) => score(b.u) - score(a.u) || a.n.localeCompare(b.n)).filter((s) => score(s.u) >= MIN_LINKS).slice(0, PER_STOP).forEach((s) => keep.add(s));
  d.pois = d.pois.filter((p) => p.k !== "sight" || keep.has(p));
  writeFileSync(file, JSON.stringify(d));
  console.log(slug, `sights ${sights.length} -> ${keep.size}`);
  for (const [i, list] of [...groups.entries()].sort((a, b) => a[0] - b[0]))
    console.log("  ", stops[i].n, "|", list.filter((s) => keep.has(s)).map((s) => `${s.n} (${score(s.u)})`).join(", "));
}
