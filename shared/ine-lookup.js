// Guest's town -> INE municipality code (5 digits), for the Interior Ministry report
// of guests who live in Spain (owner, 2026-12-04: "the site fills it in itself").
// The first two digits of a Spanish postal code are the province, as in the INE
// code, so the town name is matched within that province only.
import { INE_MUNICIPIOS } from "./ine-municipios.js";

const ARTICLES = /^(el|la|los|las|les|els|l|o|a|os|as|lo|sa|ses|es)\s+/;

const norm = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[''`´]/g, " ")
    .replace(/[^a-z0-9ñ ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const CYR = {
  а: "a", б: "b", в: "b", г: "g", ґ: "g", д: "d", е: "e", є: "ie", ё: "io", ж: "h", з: "s", и: "i", і: "i", ї: "i", й: "i",
  к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "s", ч: "ch", ш: "s",
  щ: "s", ъ: "", ы: "i", ь: "", э: "e", ю: "iu", я: "ia",
};
/**
 * How the name sounds, roughly: "Аликанте", "Alikante" and "Alicante" give the
 * same key. Only used inside one province, and only when one town matches.
 */
const sound = (s) =>
  norm(String(s || "").toLowerCase().replace(/[гґ](?=[еиіїє])/g, "gu").replace(/[а-яёіїєґ]/g, (c) => CYR[c] ?? ""))
    .replace(ARTICLES, "")
    .replace(/[^a-zñ]/g, "")
    .replace(/ñ/g, "n")
    .replace(/t[cx]h?|ch/g, "1")
    .replace(/qu|c(?![ei])/g, "k")
    .replace(/gu(?=[ei])/g, "2")
    .replace(/g(?=[ei])|[jx]/g, "h")
    .replace(/2/g, "g")
    .replace(/[cz]/g, "s")
    .replace(/v/g, "b")
    .replace(/y/g, "i")
    .replace(/(.)\1+/g, "$1")
    .replace(/i(?=[aeou])/g, "")
    .replace(/(.)\1+/g, "$1");

/** "Palmas de Gran Canaria, Las" / "Montcada/Moncada" -> every way people write it. */
function variants(name) {
  const out = new Set();
  for (const part of String(name).split("/")) {
    const m = part.match(/^(.*),\s*(.+)$/); // "Palmas de Gran Canaria, Las"
    const forms = m ? [`${m[2]} ${m[1]}`, m[1]] : [part];
    for (const f of forms) {
      const n = norm(f);
      if (!n) continue;
      out.add(n);
      out.add(n.replace(ARTICLES, ""));
      out.add(n.replace(/ /g, ""));
    }
  }
  return out;
}

// Spanish names people use for towns whose official name is in another language.
const ALIASES = {
  castellon: "castello de la plana",
  "castellon de la plana": "castello de la plana",
  gerona: "girona",
  lerida: "lleida",
  "la coruna": "a coruna",
  coruna: "a coruna",
  orense: "ourense",
  vitoria: "vitoria gasteiz",
  "san sebastian": "donostia",
  "palma de mallorca": "palma",
  calpe: "calp",
  jativa: "xativa",
  liria: "lliria",
  burjasot: "burjassot",
};

const soundIndex = new Map(); // province -> Map(sound -> code, null when several towns)
function soundsOf(prov) {
  if (soundIndex.has(prov)) return soundIndex.get(prov);
  const map = new Map();
  const add = (name, code) => {
    const k = sound(name);
    if (k) map.set(k, map.has(k) && map.get(k) !== code ? null : code);
  };
  const exact = load().get(prov);
  for (const [name, code] of exact) add(name, code); // null (two towns) stays null
  for (const [name, official] of Object.entries(ALIASES)) if (exact.get(official)) add(name, exact.get(official));
  soundIndex.set(prov, map);
  return map;
}

let index = null; // province -> Map(variant -> code)
function load() {
  if (index) return index;
  index = new Map();
  for (const line of INE_MUNICIPIOS.split("\n")) {
    const code = line.slice(0, 5);
    const name = line.slice(6);
    const prov = code.slice(0, 2);
    if (!index.has(prov)) index.set(prov, new Map());
    const map = index.get(prov);
    for (const v of variants(name)) {
      // The same spelling in two towns of one province: ambiguous, keep none.
      map.set(v, map.has(v) && map.get(v) !== code ? null : code);
    }
  }
  return index;
}

/**
 * @param {string} city as the guest wrote it ("Moncada", "Valencia", "L'Alfàs del Pi")
 * @param {string} [postalCode] Spanish postal code; its first two digits pick the province
 * @returns {string} 5-digit INE code, or "" when not sure
 */
export function ineFor(city, postalCode = "") {
  const idx = load();
  const base = norm(city);
  const n = ALIASES[base] || base;
  const keys = [n, n.replace(ARTICLES, ""), n.replace(/ /g, "")].filter(Boolean);
  const prov = /^\d{5}$/.test(String(postalCode).trim()) ? String(postalCode).trim().slice(0, 2) : "";
  const provinces = prov && idx.has(prov) ? [prov] : [...idx.keys()];
  const found = new Set();
  if (keys.length) for (const p of provinces) {
    const map = idx.get(p);
    for (const k of keys) {
      const c = map.get(k);
      if (c) { found.add(c); break; }
    }
  }
  if (found.size === 1) return [...found][0];
  if (found.size > 1 || !prov || !idx.has(prov)) return "";
  // "Castelló" for "Castelló de la Plana": the only town of the province starting so.
  const starts = new Set();
  if (n) for (const [v, c] of idx.get(prov)) if (c && v.startsWith(`${n} `)) starts.add(c);
  if (starts.size) return starts.size === 1 ? [...starts][0] : "";
  // Written in Cyrillic or by ear ("Аликанте", "Alikante").
  return soundsOf(prov).get(sound(city)) || "";
}

/** Official name of an INE code ("46171" -> "Montcada/Moncada"), "" if unknown. */
export function ineName(code) {
  const at = INE_MUNICIPIOS.indexOf(`${code} `);
  if (at < 0 || !/^\d{5}$/.test(code)) return "";
  const end = INE_MUNICIPIOS.indexOf("\n", at);
  return INE_MUNICIPIOS.slice(at + 6, end < 0 ? undefined : end);
}

/** Towns of the province of a Spanish postal code, as people write them (for suggestions). */
export function townsFor(postalCode) {
  const pc = String(postalCode || "").trim();
  if (!/^\d{5}$/.test(pc)) return [];
  const prov = pc.slice(0, 2);
  const out = [];
  for (const line of INE_MUNICIPIOS.split("\n")) {
    if (!line.startsWith(prov)) continue;
    for (const part of line.slice(6).split("/")) {
      const m = part.match(/^(.*),\s*(.+)$/);
      out.push(m ? `${m[2].charAt(0).toUpperCase()}${m[2].slice(1)}${m[2].endsWith("'") ? "" : " "}${m[1]}` : part);
    }
  }
  return [...new Set(out)].sort((a, b) => a.localeCompare(b, "es"));
}
