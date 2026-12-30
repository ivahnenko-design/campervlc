// The camper card of the home page as the owner edits it in the admin («Автодома»):
// photos, headline, technical facts and equipment, every text in the 9 site languages.
// Used by the server (checks what is saved) and the browser (shows and edits it).
// Prices, km, plate, seats and the pickup address are NOT here: payments, contracts and
// police reports depend on them (shared/pricing.js, shared/vehicles.js).

export const FLEET_LANGS = ["es", "en", "de", "it", "nl", "pl", "fr", "ru", "uk"];
/** Added on 30.12.2026: what the owner published before has no such text, the page shows English. */
const LATER_LANGS = ["pl", "fr"];
/** `complete`: true = a new publication, every language; "saved" = read back, the later ones may lack. */
export const mustHave = (lang, complete) => lang === "ru" || complete === true || (complete === "saved" && !LATER_LANGS.includes(lang));

/** Icons of the equipment cards; a card added by the owner gets "other". */
export const EQUIP_ICONS = ["bedKit", "kitchen", "welcome", "outdoor", "climate", "solar", "water", "tv", "child", "other"];
/** The three captioned photos under the big one. */
export const PHOTO_PLACES = ["kitchen", "bedroom", "outside"];
/** One text each; `sockets` may be absent. */
export const FACTS = ["headline", "engine", "gearbox", "water", "fridge", "sockets"];

export const UPLOADED = /^\/api\/contract\?scope=photo&id=([0-9a-f]{64})-(\d{3,4})\.jpg$/;
export const PHOTO_FILE = /^[0-9a-f]{64}-\d{3,4}\.jpg$/;
export const photoUrl = (sha, width) => `/api/contract?scope=photo&id=${sha}-${width}.jpg`;
/** Smaller copies made next to a photo of this width. */
export const copyWidths = (width) => [480, 960].filter((w) => w < width);
const SITE_PHOTO = /^\/images\/(?!.*\.\.)[\w/() .-]+\.(jpe?g|png)$/i;

const fail = (field) => {
  throw Object.assign(new Error(`Bad camper card: ${field}`), { field });
};

/** One line of text: straight quotes, no line breaks; the hard space of "1 281 €" stays. */
export const line = (s) =>
  String(s ?? "")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/(?:[\u0000-\u001f\u007f]|[^\S\u00a0\u202f])+/g, " ")
    .trim();

/** Most photos and beds of one card. */
export const MAX_PHOTOS = 60;
export const MAX_BEDS = 6;

/** Translations run longer than the Russian they come from: they may be twice the size.
 *  Russian is what the owner types; the rest may still wait for the translation. */
function cleanText(raw, field, max, complete) {
  if (!raw || typeof raw !== "object") fail(field);
  const out = {};
  for (const lang of FLEET_LANGS) {
    const text = line(raw[lang]);
    if (text.length > (lang === "ru" ? max : max * 2)) fail(field);
    if (text) out[lang] = text;
    else if (mustHave(lang, complete)) fail(field);
  }
  return out;
}

function cleanPhoto(p) {
  const known = typeof p?.src === "string" && typeof p.thumb === "string" && [p.src, p.thumb].every((s) => UPLOADED.test(s) || SITE_PHOTO.test(s));
  const size = (n) => Number.isInteger(n) && n >= 100 && n <= 5000;
  if (!known || !size(p.w) || !size(p.h)) fail("photos");
  return { src: p.src, thumb: p.thumb, w: p.w, h: p.h, ...(PHOTO_PLACES.includes(p.place) ? { place: p.place } : {}) };
}

/** Only known fields, checked; throws an Error with `.field`. `complete`: see mustHave. */
export function cleanFleetContent(raw, { complete = false } = {}) {
  const list = (value, field, min, max) => (Array.isArray(value) && value.length >= min && value.length <= max ? value : fail(field));
  const photos = list(raw?.photos, "photos", 1, MAX_PHOTOS).map(cleanPhoto);
  if (new Set(photos.map((p) => p.src)).size !== photos.length) fail("photos");
  const places = photos.map((p) => p.place).filter(Boolean);
  if (new Set(places).size !== places.length) fail("photos");
  const out = { photos };
  for (const f of FACTS) {
    if (f === "sockets" && !raw.sockets) continue;
    out[f] = cleanText(raw[f], f, f === "headline" ? 90 : 140, complete);
  }
  out.beds = list(raw.beds, "beds", 1, MAX_BEDS).map((b) => cleanText(b, "beds", 140, complete));
  out.equip = list(raw.equip, "equip", 1, 30).map((e) => ({
    icon: EQUIP_ICONS.includes(e?.icon) ? e.icon : "other",
    title: cleanText(e?.title, "equip", 90, complete),
    ...(e?.text ? { text: cleanText(e.text, "equip", 300, complete) } : {}),
  }));
  return out;
}

/** Every text of the card, in the order it is shown. */
export const textsOf = (c) => [
  ...FACTS.map((f) => c[f]),
  ...c.beds,
  ...c.equip.flatMap((e) => [e.title, e.text]),
].filter(Boolean);

export const isTranslated = (text) => FLEET_LANGS.every((l) => text[l]);

/** The same card with every text passed through `change`. */
export function mapTexts(c, change) {
  const out = { ...c, beds: c.beds.map(change), equip: c.equip.map((e) => ({ ...e, title: change(e.title), ...(e.text ? { text: change(e.text) } : {}) })) };
  for (const f of FACTS) if (c[f]) out[f] = change(c[f]);
  return out;
}

/** Languages still missing in `text` taken from a translation of the same Russian. */
export const fillFrom = (text, known) => {
  if (!known || known.ru !== text.ru) return text;
  const out = { ...text };
  for (const l of FLEET_LANGS) if (!out[l] && known[l]) out[l] = known[l];
  return out;
};

/** Same card for a reader, whatever the order of fields in the storage. */
export const sameCard = (a, b) => {
  const flat = (c) => c && JSON.stringify([c.photos.map((p) => [p.src, p.place || ""]), FACTS.map((f) => ordered(c[f]) || null), c.beds.map(ordered), c.equip.map((e) => [e.icon, ordered(e.title), ordered(e.text) || null])]);
  return flat(a) === flat(b);
};

/** A new Russian wording drops the translations of the old one. */
export const withRussian = (text, ru) => (text && text.ru === line(ru) ? text : { ru: line(ru) });

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const ordered = (text) => text && FLEET_LANGS.map((l) => text[l] || "");

/** How many things differ from what the site shows: photos count as one. */
export function countChanges(now, site) {
  let n = same(now.photos, site.photos) ? 0 : 1;
  for (const f of FACTS) if (!same(ordered(now[f]), ordered(site[f]))) n += 1;
  if (!same(now.beds.map(ordered), site.beds.map(ordered))) n += 1;
  const card = (e) => JSON.stringify([ordered(e.title), ordered(e.text)]);
  const before = site.equip.map(card);
  const after = now.equip.map(card);
  const added = after.filter((e) => !before.includes(e)).length;
  const gone = before.filter((e) => !after.includes(e)).length;
  return n + Math.max(added, gone);
}
