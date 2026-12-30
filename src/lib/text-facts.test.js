// Texts that quote prices, nights or distances must agree with the site's own rules.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { calculateQuote, getMinNights, parseIsoDate, differenceInCalendarDays, PORTUGAL_HOLD_EUR, withIva } from "../../shared/pricing.js";

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const LANGS = ["es", "en", "de", "it", "nl", "pl", "fr", "ru", "uk"];
const routes = read("src/data/routes-content.ts");
const cards = read("src/data/route-cards.ts");
const guides = Object.fromEntries(LANGS.map((l) => [l, JSON.parse(read(`content/guides/${l}.json`)).guides]));
/** Source text of one route, from its slug to the next one. */
const article = (slug) => {
  const from = routes.indexOf(`slug: "${slug}"`);
  assert.ok(from > 0, slug);
  const next = routes.indexOf('\n  slug: "', from + 10);
  return routes.slice(from, next > 0 ? next : undefined);
};
const number = (s) => +s.replace(/[.,\s]/g, "");

test("festival price: the stay can be booked, and article, description and home card agree", () => {
  const [start, end] = [...cards.slice(cards.indexOf("FESTIVAL_FROM = ")).matchAll(/parseIsoDate\("([\d-]+)"\)/g)].slice(0, 2).map((m) => parseIsoDate(m[1]));
  const nights = differenceInCalendarDays(end, start);
  assert.ok(nights >= getMinNights(start), `${nights} nights, minimum ${getMinNights(start)}`);
  const total = calculateQuote({ start, end, extraIds: ["festival"] }).finalTotalWithIva;
  const [net, gross] = [Math.round(total / 1.21), Math.round(total)];
  const text = article("festivales-2027");
  assert.equal(text.match(new RegExp(`(${net} €|€${net})`, "g"))?.length, 18, `net ${net} in 9 descriptions and 9 texts`);
  assert.equal(text.match(new RegExp(`(${gross} €|€${gross})`, "g"))?.length, 9, `with IVA ${gross}`);
  assert.match(cards, new RegExp(`FESTIVAL_NIGHTS = ${nights};`));
  const notes = [...read("src/components/home/home-text.ts").matchAll(/festivalNote: "(\d)/g)].map((m) => +m[1]);
  assert.deepEqual(notes, LANGS.map(() => nights), "home page note");
  for (const l of LANGS) assert.match(JSON.stringify(JSON.parse(read(`src/i18n/translations/${l}.json`))).match(/"festNote":"([^"]+)"/)[1], new RegExp(`· ${nights} `), l);
  // The price on the card is with IVA, fee and cleaning: the note under it must say the same words.
  const home = [...read("src/components/home/home-text.ts").matchAll(/festivalNote: "([^"]+)"/g)].map((m) => m[1]);
  for (const l of LANGS) assert.ok(home.some((n) => JSON.parse(read(`src/i18n/translations/${l}.json`)).hero.festNote.endsWith(`· ${n}`)), `${l}: what the festival price includes`);
});

test("Portugal: the hold on the card is named wherever the toll fee is", () => {
  const hold = new RegExp(`${PORTUGAL_HOLD_EUR} €|€ ?${PORTUGAL_HOLD_EUR}(?!\\d)`);
  const fee = /(?<!\d)50 €|€ ?50(?!\d)/;
  for (const l of LANGS) {
    const toll = ["paises-autocaravana-alquiler", "alquiler-autocaravana-espana"].flatMap((slug) => [...guides[l][slug].sections.flatMap((s) => s.paragraphs), ...guides[l][slug].faq.map((f) => f.a)])
      .filter((t) => /Portug|Portog|Португал|Via Verde/.test(t) && fee.test(t));
    assert.equal(toll.length, 3, l);
    for (const t of toll) assert.match(t, hold, l);
  }
  for (const slug of ["portugal-norte", "portugal-sur"]) {
    const tips = article(slug).split("\n").filter((x) => /EasyToll/.test(x) && fee.test(x));
    assert.equal(tips.length, 9, slug);
    for (const t of tips) assert.match(t, hold, slug);
  }
});

test("Basque Country: days, total, home card and map say the same distance", () => {
  const text = article("pais-vasco");
  const days = [...text.matchAll(/es: "Días? [^"]*\((\d+) km\)"/g)].reduce((a, m) => a + +m[1], 0);
  const card = +cards.match(/"pais-vasco": (\d+)/)[1];
  const map = JSON.parse(read("src/data/route-maps/pais-vasco.json"));
  const totals = [...text.matchAll(/(?:unos|around|about|rund|circa|ongeveer|około|environ|около|близько) (1[.,\u00a0]?\d00)(?! ?€)/g)].map((m) => number(m[1]));
  assert.equal(totals.length, 18, "total in the intro and in the budget tip, 9 languages");
  for (const n of [...totals, days, map.km]) assert.ok(Math.abs(n - card) <= card * 0.04, `${n} against ${card}`);
  const at = Object.fromEntries(map.stops.map((s) => [s.n, s.p]));
  for (const [name, lon, lat] of [["Teruel", -1.107, 40.344], ["Soria", -2.466, 41.764]])
    assert.ok(Math.hypot(at[name][0] - lon, at[name][1] - lat) < 0.05, `${name} is off the town: ${at[name]}`);
});

test("Spanish: no bare search phrases in the running text", () => {
  const bad = /(ruta|alquiler) autocaravana (?!s)|delta del ebro autocaravana|autocaravana costa dorada|camper festival|por andalucía/;
  assert.deepEqual(routes.split("\n").filter((l) => /^\s*es: /.test(l) && bad.test(l)).map((l) => l.trim().slice(0, 80)), []);
});

test("guides with the list of places on top do not send the reader down to it", () => {
  const below = /lista de abajo|list below|Liste unten|elenco qui sotto|lijst hieronder|list[aęy] poniżej|poniższ\w+ li[śs]\w+|liste ci-dessous|списке ниже|Список ниже|списку нижче|Список нижче/;
  for (const l of LANGS) for (const slug of ["areas-autocaravanas-valencia", "vaciar-aguas-autocaravana-valencia"]) {
    const { sections, faq } = guides[l][slug];
    assert.doesNotMatch(JSON.stringify({ sections, faq }), below, `${l} ${slug}`);
  }
});

// Days, total and card of these three did not agree with each other or with the map; the mileage advice is counted from the total.
test("Cantabria and Portugal: days, total, card, map and mileage cost say the same distance", () => {
  const n0 = (s) => +s.replace(/\./g, "").replace(",", ".");
  for (const [slug, nights] of [["costa-cantabrica", 7], ["portugal-norte", 10], ["portugal-sur", 7]]) {
    const text = article(slug);
    const card = +cards.match(new RegExp(`"${slug}": (\\d+)`))[1];
    const map = JSON.parse(read(`src/data/route-maps/${slug}.json`)).km;
    const days = [...text.matchAll(/es: "Días? [^"]*\((?:unos )?(\d+) km/g)].reduce((a, m) => a + +m[1], 0);
    for (const n of [days, map]) assert.ok(Math.abs(n - card) <= card * 0.03, `${slug}: ${n} against ${card}`);
    const totals = [...text.matchAll(/(?:~|unos |around |about |rund |circa |ongeveer |około |environ |около |близько )(\d[.,\u00a0]?\d{3})(?! ?€)/g)].map((m) => number(m[1]));
    assert.equal(totals.length, 18, `${slug}: total named twice in 9 languages`);
    for (const n of totals) assert.equal(n, card, slug);
    const missing = card - 200 * nights;
    const pack = withIva(20 * nights);
    const [es] = text.match(/es: "[^"]*plan de 200 km por noche[^"]*"/);
    assert.ok(es.includes(`los ${missing} km que faltan`) || es.includes(`unos ${missing} km que faltan`), `${slug}: ${missing} km over the plan`);
    const sums = [...es.matchAll(/([\d.]+(?:,\d+)?) €/g)].map((m) => Math.round(n0(m[1])));
    assert.ok(sums.includes(Math.round(pack + missing * 0.3)), `${slug}: ${pack + missing * 0.3} € with the 200 km plan, text has ${sums}`);
    assert.ok(sums.includes(Math.round(withIva(40 * nights))), `${slug}: unlimited`);
  }
});

test("Valencia to Barcelona: days, total, fuel line, card and map say the same distance", () => {
  const text = article("valencia-barcelona");
  const card = +cards.match(/"valencia-barcelona": (\d+)/)[1];
  const map = JSON.parse(read("src/data/route-maps/valencia-barcelona.json")).km;
  const days = [...text.matchAll(/es: "Días? [^"]*\((\d+) km/g)].reduce((a, m) => a + +m[1], 0);
  for (const n of [days, map]) assert.ok(Math.abs(n - card) <= card * 0.03, `${n} against ${card}`);
  assert.equal(text.match(new RegExp(`(?<![\\d.,])${card} (km|км)`, "g"))?.length, 18, "total and fuel line in 9 languages");
  assert.equal(text.match(/(?<!\d)95 ?(€|EUR|Euro|euro)(?=[^.]{0,8}750)/g)?.length, 9, "same fuel cost in 9 languages");
});

test("route card prices the same number of nights as the mileage advice of the article", () => {
  for (const [slug] of [["valencia-barcelona"], ["pais-vasco"], ["costa-cantabrica"], ["portugal-norte"], ["portugal-sur"]]) {
    const card = +cards.slice(cards.indexOf(`slug: "${slug}"`)).match(/nights: (\d+)/)[1];
    const advice = article(slug).match(/es: "[^"]*(?:con|en|\() ?(\d+) noches[^"]*tarifa incluye|es: "[^"]*tarifa incluye[^"]*?en (\d+) noches|es: "[^"]*\((\d+) noches\) la tarifa/i);
    assert.ok(advice, slug);
    assert.equal(card, +(advice[1] ?? advice[2] ?? advice[3]), slug);
  }
});

test("no outdoor shower is promised: the McLouis has none (owner, 29.12.2026)", () => {
  const all = [routes, cards, read("shared/vehicles.js"), JSON.stringify(guides), ...LANGS.map((l) => read(`src/i18n/translations/${l}.json`))].join("\n");
  assert.deepEqual(all.match(/ducha exterior|outdoor shower|außendusche|doccia esterna|buitendouche|prysznic zewnętrzny|douche extérieure|наружный душ|зовнішній душ/gi), null);
});

test("Polish and French: no interface text is left in Spanish", () => {
  const flat = (d, p = "") => Object.entries(d).flatMap(([k, v]) => (typeof v === "string" ? [[p + k, v]] : flat(v, `${p}${k}.`)));
  const [es, de] = ["es", "de"].map((l) => Object.fromEntries(flat(JSON.parse(read(`src/i18n/translations/${l}.json`)))));
  const same = ["Flota", "Disponible", "Confort", "Total", "Email"]; // the same word in both languages
  for (const l of ["pl", "fr"])
    assert.deepEqual(flat(JSON.parse(read(`src/i18n/translations/${l}.json`))).filter(([k, v]) => es[k] === v && de[k] !== v && /[a-z]{3}/i.test(v) && !same.includes(v)), [], l);
});
