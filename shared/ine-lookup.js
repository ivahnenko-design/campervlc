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
  if (!keys.length) return "";
  const prov = /^\d{5}$/.test(String(postalCode).trim()) ? String(postalCode).trim().slice(0, 2) : "";
  const provinces = prov && idx.has(prov) ? [prov] : [...idx.keys()];
  const found = new Set();
  for (const p of provinces) {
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
  for (const [v, c] of idx.get(prov)) if (c && v.startsWith(`${n} `)) starts.add(c);
  return starts.size === 1 ? [...starts][0] : "";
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
