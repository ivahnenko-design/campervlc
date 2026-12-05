#!/usr/bin/env node
// Responsive copies of the photos the site shows: WebP and AVIF at 480 / 960 / 1600 px
// (never wider than the original), written next to the original JPG/PNG as
// `name-960.webp`, `name-960.avif`. The originals stay: they remain the <img> fallback
// and the og:image / JSON-LD URL.
//
// Which photos: every "/images/…jpg|png" path that appears in src/, content/ or shared/
// (contract images and the og-only image are skipped). Idempotent: a copy is rebuilt
// only when it is missing or older than its original.
//
//   node scripts/images.mjs           build what is missing + write src/data/image-variants.json
//   node scripts/images.mjs --check   exit 1 if a referenced photo has no copies yet
//   node scripts/images.mjs --force   rebuild every copy
//
// src/components/Img.tsx reads image-variants.json; a photo missing from it is shown as a
// plain <img>, so a new photo works before this script runs, just without the small copies.
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC = join(root, "public");
const MANIFEST = join(root, "src/data/image-variants.json");
const WIDTHS = [480, 960, 1600];
const WEBP = { quality: 72, effort: 5 };
const AVIF = { quality: 48, effort: 4 };
// Signed contracts render this one into PDFs; the og image is only ever fetched as JPG;
// the home map snapshot (images/map/) ships its own AVIF/WebP at the exact size.
const SKIP = [/^\/images\/acta\//, /^\/images\/og-home\.jpg$/, /^\/images\/map\//];

const args = new Set(process.argv.slice(2));
const CHECK = args.has("--check");
const FORCE = args.has("--force");

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (/\.(tsx?|jsx?|mjs|json|md)$/.test(name) && !p.endsWith("image-variants.json")) out.push(p);
  }
  return out;
}

const refs = new Set();
for (const dir of ["src", "content", "shared"]) {
  for (const file of walk(join(root, dir))) {
    for (const m of readFileSync(file, "utf8").matchAll(/\/images\/[A-Za-z0-9_\-/.]+?\.(?:jpe?g|png)\b/g)) {
      if (!SKIP.some((re) => re.test(m[0]))) refs.add(m[0]);
    }
  }
}

const variantPath = (src, w, ext) => src.replace(/\.(jpe?g|png)$/i, `-${w}.${ext}`);
const fresh = (out, srcMtime) => !FORCE && existsSync(out) && statSync(out).mtimeMs >= srcMtime;

const manifest = {};
const missing = [];
let built = 0;
let sharp;

for (const src of [...refs].sort()) {
  const file = join(PUBLIC, src);
  if (!existsSync(file)) continue; // commented-out example paths, future photos
  const mtime = statSync(file).mtimeMs;
  sharp ??= CHECK ? null : (await import("sharp")).default;
  let width, height;
  if (CHECK) {
    const prev = JSON.parse(existsSync(MANIFEST) ? readFileSync(MANIFEST, "utf8") : "{}")[src];
    if (!prev) {
      missing.push(src);
      continue;
    }
    ({ w: width, h: height } = prev);
  } else {
    const meta = await sharp(file).metadata();
    // EXIF-rotated phone photos: report the size as displayed.
    const turned = (meta.orientation ?? 1) >= 5;
    width = turned ? meta.height : meta.width;
    height = turned ? meta.width : meta.height;
  }
  const widths = WIDTHS.filter((w) => w < width);
  if (width <= WIDTHS.at(-1)) widths.push(width);
  for (const w of widths) {
    for (const [ext, opts] of [["webp", WEBP], ["avif", AVIF]]) {
      const out = join(PUBLIC, variantPath(src, w, ext));
      if (fresh(out, mtime)) continue;
      if (CHECK) {
        missing.push(variantPath(src, w, ext));
        continue;
      }
      await sharp(file).rotate().resize({ width: w, withoutEnlargement: true })[ext](opts).toFile(out);
      built++;
    }
  }
  manifest[src] = { w: width, h: height, widths };
}

if (CHECK) {
  if (missing.length) {
    console.error(`images: ${missing.length} responsive copies missing, run: node scripts/images.mjs`);
    for (const m of missing.slice(0, 20)) console.error(`  ${m}`);
    process.exit(1);
  }
  console.log(`images: ${refs.size} photos referenced, all copies present`);
} else {
  writeFileSync(MANIFEST, JSON.stringify(manifest, null, 0).replace(/},"/g, '},\n"') + "\n");
  console.log(`images: ${Object.keys(manifest).length} photos, ${built} copies written, manifest ${MANIFEST.replace(root + "/", "")}`);
}

