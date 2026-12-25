// Articles of the site (guides and routes) as the owner edits them in the admin («Статьи»):
// one shape for both kinds, every text in the 7 site languages. Used by the server (checks
// what is saved, shows the page) and by the browser (edits it).
import { FLEET_LANGS, UPLOADED, fillFrom, isTranslated, line, ordered, withRussian } from "./fleet-content.js";

export const SLUG = /^[a-z0-9-]{3,80}$/;
export const MAX_BLOCKS = 45;
const SITE_PHOTO = /^\/images\/(?!.*\.\.)[\w/() .-]+\.(jpe?g|png)$/i;
const LINK = /\[([^\]\n]+)\]\((\/[^)\s]*)\)/g;

/** Longest Russian text of a field; a translation may be twice as long. */
export const LIMITS = { title: 120, lead: 300, metaTitle: 80, metaDescription: 200, intro: 1500, heading: 120, paragraph: 1500, item: 600, alt: 160, tip: 700, check: 500, question: 160, answer: 700, ctaText: 500, ctaButton: 40, link: 160 };

const fail = (field) => {
  throw Object.assign(new Error(`Bad article: ${field}`), { field });
};

function text(raw, field, max, complete) {
  if (!raw || typeof raw !== "object") fail(field);
  const out = {};
  for (const lang of FLEET_LANGS) {
    const value = line(raw[lang]);
    if (value.length > (lang === "ru" ? max : max * 2)) fail(field);
    if (value) out[lang] = value;
    else if (complete || lang === "ru") fail(field);
  }
  return out;
}

/** A photo known to the code by its name, one of the site's files, or one uploaded in the admin. */
function photo(raw) {
  if (!raw) return null;
  if (typeof raw.code === "string" && /^[\w-]{1,60}$/.test(raw.code)) return { code: raw.code };
  if (typeof raw.src !== "string") fail("photo");
  if (UPLOADED.test(raw.src)) {
    const size = (n) => Number.isInteger(n) && n >= 100 && n <= 5000;
    if (!size(raw.w) || !size(raw.h)) fail("photo");
    return { src: raw.src, w: raw.w, h: raw.h };
  }
  if (!SITE_PHOTO.test(raw.src)) fail("photo");
  const credit = line(raw.credit).slice(0, 300);
  const link = typeof raw.creditUrl === "string" && /^https:\/\/[^\s"<>]{3,500}$/.test(raw.creditUrl) ? raw.creditUrl : "";
  return { src: raw.src, ...(credit ? { credit } : {}), ...(credit && link ? { creditUrl: link } : {}) };
}

/** Only known fields, checked; throws an Error with `.field`. `complete`: all 7 languages are there. */
export function cleanArticle(raw, { complete = false } = {}) {
  const list = (value, field, min, max) => (Array.isArray(value) && value.length >= min && value.length <= max ? value : fail(field));
  const t = (value, field, max) => text(value, field, LIMITS[max], complete);
  const out = { photo: photo(raw?.photo) };
  out.title = t(raw?.title, "title", "title");
  if (raw.lead) out.lead = t(raw.lead, "lead", "lead");
  for (const f of ["metaTitle", "metaDescription", "intro", "ctaText", "ctaButton"]) out[f] = t(raw[f], f, f);
  out.blocks = list(raw.blocks, "blocks", 1, MAX_BLOCKS).map((b) => ({
    title: t(b?.title, "blocks", "heading"),
    paragraphs: list(b?.paragraphs, "blocks", 0, 30).map((p) => t(p, "blocks", "paragraph")),
    list: list(b?.list ?? [], "blocks", 0, 60).map((p) => t(p, "blocks", "item")),
    links: list(b?.links ?? [], "blocks", 0, 20).map((l) => {
      if (typeof l?.href !== "string" || !/^\/(?!\/)[\w/#?=&.-]*$/.test(l.href)) fail("blocks");
      return { href: l.href, text: t(l.text, "blocks", "link") };
    }),
    photo: photo(b?.photo),
    ...(b?.alt && b?.photo ? { alt: t(b.alt, "blocks", "alt") } : {}),
  }));
  if (out.blocks.some((b) => !b.paragraphs.length && !b.list.length)) fail("blocks");
  out.tips = list(raw.tips ?? [], "tips", 0, 20).map((x) => t(x, "tips", "tip"));
  if (raw.check) out.check = t(raw.check, "check", "check");
  out.faq = list(raw.faq ?? [], "faq", 0, 20).map((f) => ({ q: t(f?.q, "faq", "question"), a: t(f?.a, "faq", "answer") }));
  return out;
}

/** The same article with every text passed through `change(text, kind)`, in reading order. */
export function mapArticle(a, change) {
  const out = { ...a, title: change(a.title, "title") };
  if (a.lead) out.lead = change(a.lead, "lead");
  out.metaTitle = change(a.metaTitle, "metaTitle");
  out.metaDescription = change(a.metaDescription, "metaDescription");
  out.intro = change(a.intro, "text");
  out.blocks = a.blocks.map((b) => ({
    ...b,
    title: change(b.title, "title"),
    paragraphs: b.paragraphs.map((p) => change(p, "text")),
    list: b.list.map((p) => change(p, "text")),
    links: b.links.map((l) => ({ ...l, text: change(l.text, "text") })),
    ...(b.alt ? { alt: change(b.alt, "text") } : {}),
  }));
  out.tips = a.tips.map((x) => change(x, "text"));
  if (a.check) out.check = change(a.check, "text");
  out.faq = a.faq.map((f) => ({ q: change(f.q, "title"), a: change(f.a, "text") }));
  out.ctaText = change(a.ctaText, "text");
  out.ctaButton = change(a.ctaButton, "button");
  return out;
}

export function textsOfArticle(a) {
  const all = [];
  mapArticle(a, (t, kind) => (all.push({ text: t, kind }), t));
  return all;
}

const flat = (a) => a && JSON.stringify([mapArticle(a, ordered), a.photo].map((x) => sorted(x)));
const sorted = (v) =>
  Array.isArray(v) ? v.map(sorted) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v;
export const sameArticle = (a, b) => flat(a) === flat(b);

/** Parts of the article that differ from the site: a block, the questions, a field. */
export function changedParts(now, site) {
  const same = (a, b) => JSON.stringify(sorted(a ?? null)) === JSON.stringify(sorted(b ?? null));
  const a = mapArticle(now, ordered);
  const b = mapArticle(site, ordered);
  const parts = ["photo", "title", "lead", "metaTitle", "metaDescription", "intro", "tips", "check", "faq", "ctaText", "ctaButton"].filter((k) => !same(a[k], b[k]));
  const before = b.blocks.map((x) => JSON.stringify(sorted(x)));
  const after = a.blocks.map((x) => JSON.stringify(sorted(x)));
  const added = after.filter((x) => !before.includes(x)).length;
  const gone = before.filter((x) => !after.includes(x)).length;
  // Nothing added or gone, but in another order: one change.
  const moved = !added && !gone && !same(before, after) ? 1 : 0;
  return parts.length + Math.max(added, gone, moved);
}

const words = (s) => new Set(String(s).toLowerCase().match(/[\p{L}\d]+/gu) || []);
const likeness = (a, b) => {
  const x = words(a);
  const y = words(b);
  const both = [...x].filter((w) => y.has(w)).length;
  return both / Math.max(x.size, y.size, 1);
};

/** Russian lines typed by the owner -> texts; an unchanged line keeps its translations. */
export function withLines(old, lines) {
  const left = [...old];
  return lines.map(line).filter(Boolean).map((ru) => {
    const at = left.findIndex((t) => t.ru === ru);
    return at < 0 ? withRussian(null, ru) : left.splice(at, 1)[0];
  });
}

/** The same Russian translated once, on the site or in another place here, is not translated again. */
export function shareTranslations(now, site) {
  const known = new Map();
  for (const { text: t } of [...textsOfArticle(now), ...textsOfArticle(site)]) known.set(t.ru, fillFrom(known.get(t.ru) || { ru: t.ru }, t));
  return mapArticle(now, (t) => fillFrom(t, known.get(t.ru)));
}

/**
 * What to translate: every text without all languages, with the wording it replaces
 * (the closest one of the site's article), so that a small edit stays small in 6 languages.
 */
export function untranslated(now, site) {
  const current = textsOfArticle(now);
  const kept = new Set(current.filter((x) => isTranslated(x.text)).map((x) => x.text.ru));
  const free = textsOfArticle(site).filter((x) => !kept.has(x.text.ru));
  const seen = new Set();
  const out = [];
  for (const { text: t, kind } of current) {
    if (isTranslated(t) || seen.has(t.ru)) continue;
    seen.add(t.ru);
    let was = null;
    let best = 0.4;
    for (const x of free) {
      const n = x.kind === kind ? likeness(x.text.ru, t.ru) : 0;
      if (n > best) [was, best] = [x.text, n];
    }
    out.push({ ru: t.ru, kind, was });
  }
  return out;
}

/** Lists of texts that one request can finish in time. */
export function portions(items, max = 2600, most = 40) {
  const out = [];
  let size = Infinity;
  for (const item of items) {
    const n = item.ru.length + (item.was?.ru.length || 0);
    if (size + n > max || out.at(-1).length >= most) {
      out.push([]);
      size = 0;
    }
    out.at(-1).push(item);
    size += n;
  }
  return out;
}

const figures = (s) => (s.replace(LINK, "$1").match(/\d+(?:[.,\u00a0\u202f ]\d{3}(?!\d))*(?:[.,]\d+)?/g) || []).map((n) => n.replace(/[.,\u00a0\u202f ]/g, "")).sort().join(" ");
const links = (s) => [...s.matchAll(LINK)].map((m) => m[2]).sort().join(" ");

/** What a translation has lost against the Russian text: "figures", "links"; [] = nothing. */
export function lostIn(ru, translated) {
  return [...(figures(ru) === figures(translated) ? [] : ["figures"]), ...(links(ru) === links(translated) ? [] : ["links"])];
}

/** "[слова](/адрес)" pointing outside the site or written wrong: shown to the owner. */
export const brokenLink = (s) => /\]\s*\(/.test(s.replace(LINK, "")) || /https?:\/\//.test(s);
