#!/usr/bin/env node
// Guards content/guides/*.json: every translation must have the Spanish
// master's exact structure (keys, list lengths) and the same figures, and use
// plain quotes only.
//   node scripts/check-guides.mjs          all languages present
//   node scripts/check-guides.mjs en de    only these
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const ALL = ["es", "en", "de", "it", "nl", "pl", "fr", "ru", "uk"];
const wanted = process.argv.slice(2);
const langs = (wanted.length ? wanted : ALL).filter((l) => l !== "es");
const CURLY = new RegExp("[" + String.fromCharCode(0x2018) + "-" + String.fromCharCode(0x201f) + String.fromCharCode(0x2bc) + "]");

const load = (l) => JSON.parse(readFileSync(join(root, "content/guides", `${l}.json`), "utf8"));

// Shape of a value: object keys / array lengths / string leaf.
function shape(v) {
  if (Array.isArray(v)) return v.map(shape);
  if (v && typeof v === "object") return Object.fromEntries(Object.keys(v).sort().map((k) => [k, shape(v[k])]));
  return typeof v;
}
function strings(v, out = []) {
  if (typeof v === "string") out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => strings(x, out));
  else if (v && typeof v === "object") Object.values(v).forEach((x) => strings(x, out));
  return out;
}
// Digits only, thousands separators ignored: "1.308 €", "1,308 €" and "1308 €" match.
const figures = (v) =>
  strings(v)
    .join(" ")
    .match(/\d+(?:[.,  ]\d{3})*(?:[.,]\d+)?/g)
    ?.map((n) => n.replace(/[.,  ]/g, ""))
    .sort() ?? [];

let failed = false;
const fail = (m) => { failed = true; console.error("  FAIL " + m); };

const master = load("es");
const masterShape = JSON.stringify(shape(master));
const masterFigs = figures(master.guides);
console.log("es (master)");
if (CURLY.test(JSON.stringify(master))) fail("curly quote in master");

for (const l of langs) {
  console.log(l);
  if (!existsSync(join(root, "content/guides", `${l}.json`))) { console.log("  (no file yet)"); continue; }
  let t;
  try { t = load(l); } catch (e) { fail("invalid JSON: " + e.message); continue; }
  if (CURLY.test(JSON.stringify(t))) fail("curly quote found");
  if (JSON.stringify(shape(t)) !== masterShape) fail("structure differs from the Spanish master (keys or list lengths)");
  const f = figures(t.guides);
  const rest = [...f];
  const missing = masterFigs.filter((x) => { const i = rest.indexOf(x); if (i < 0) return true; rest.splice(i, 1); return false; });
  if (missing.length) fail("figures missing: " + missing.join(", "));
  if (rest.length) fail("figures not in the source: " + rest.join(", "));
  for (const s of strings(t)) if (!s.trim()) fail("empty string");
}
// Worked price examples in the guides, recomputed with today's prices. When
// prices change and a guide still shows the old total, the build stops here:
// update that figure in all 7 languages (the check above keeps them in step).
// Dates are the ones the example describes; "pay" is the payment option the
// text states (deposit = 50 % at booking, full = 100 % with the extra discount).
// "times": how many places of the guide show that total (list + FAQ), so a
// figure updated in one place and forgotten in another also stops the build.
// Changing an example's dates in the text means changing them here too.
const PRICE_EXAMPLES = [
  { slug: "alquilar-autocaravana-valencia", start: "2027-02-01", end: "2027-02-08", pay: "full", times: 2 },
  { slug: "alquilar-autocaravana-valencia", start: "2027-07-05", end: "2027-07-12", pay: "full" },
  { slug: "alquilar-autocaravana-valencia", start: "2027-07-05", end: "2027-07-12", pay: "deposit", alsoDeposit: true },
  { slug: "alquilar-autocaravana-valencia", start: "2027-08-02", end: "2027-08-07", pay: "deposit", alsoDeposit: true },
  { slug: "alquilar-autocaravana-valencia", start: "2027-05-04", end: "2027-05-18", pay: "full", extras: ["km_200"] },
  { slug: "alquiler-autocaravana-espana", start: "2027-02-01", end: "2027-02-08", pay: "deposit", times: 3 },
  { slug: "alquiler-autocaravana-espana", start: "2027-02-01", end: "2027-02-08", pay: "deposit", extras: ["bedding", "towels"] },
  { slug: "alquiler-autocaravana-espana", start: "2027-02-01", end: "2027-02-08", pay: "deposit", extras: ["bedding", "towels", "pet"] },
  { slug: "alquiler-autocaravana-espana", start: "2027-02-01", end: "2027-02-04", pay: "deposit" },
  { slug: "alquiler-autocaravana-espana", start: "2027-02-01", end: "2027-02-04", pay: "full" },
  { slug: "alquiler-autocaravana-espana", start: "2027-07-05", end: "2027-07-12", pay: "deposit", times: 2 },
  { slug: "alquiler-autocaravana-espana", start: "2027-02-01", end: "2027-02-15", pay: "deposit" },
  { slug: "alquiler-autocaravana-espana", start: "2027-02-01", end: "2027-03-03", pay: "deposit", times: 2 },
  { slug: "3-dias-autocaravana-valencia", start: "2027-02-01", end: "2027-02-04", pay: "deposit", times: 2 },
  { slug: "3-dias-autocaravana-valencia", start: "2027-02-01", end: "2027-02-04", pay: "full", times: 2 },
  { slug: "3-dias-autocaravana-alicante", start: "2027-02-01", end: "2027-02-04", pay: "deposit", vehicle: "alc-partner", times: 2 },
  { slug: "3-dias-autocaravana-alicante", start: "2027-02-01", end: "2027-02-04", pay: "full", vehicle: "alc-partner", times: 2 },
];
const { calculateQuote } = await import(new URL("../shared/pricing.js", import.meta.url).href);
console.log("price examples (es)");
for (const ex of PRICE_EXAMPLES) {
  const guide = master.guides[ex.slug];
  if (!guide) { fail(`price example: no guide "${ex.slug}"`); continue; }
  const q = calculateQuote({
    start: new Date(ex.start + "T00:00:00"),
    end: new Date(ex.end + "T00:00:00"),
    prepaymentOption: ex.pay,
    extraIds: ex.extras ?? [],
    vehicleId: ex.vehicle,
  });
  const have = figures(guide);
  const want = [q.finalTotalWithIva, ...(ex.alsoDeposit ? [q.depositAmount] : [])].map(String);
  const need = ex.times ?? 1;
  want.forEach((w, i) => {
    const found = have.filter((x) => x === w).length;
    const n = i === 0 ? need : 1;
    if (found < n)
      fail(`price example ${ex.slug} ${ex.start}..${ex.end} (${ex.pay}${ex.extras ? " + " + ex.extras.join(",") : ""}): today's price is ${w} €, found ${found} of ${n} times in the Spanish text; update the example in all 7 languages`);
  });
}

console.log(failed ? "\nguides check FAILED" : "\nguides check OK");
process.exit(failed ? 1 : 0);
