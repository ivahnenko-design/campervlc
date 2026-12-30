#!/usr/bin/env node
// Writes src/data/content-meta.json: for every guide and route page the date
// it was first published and last changed (from git history, per page, not
// per file), and the pixel size of every route photo. Used by the Article
// JSON-LD (datePublished, dateModified, image) and og:image size.
//   node scripts/content-meta.mjs          write the file (run after content edits, commit it)
// Vercel builds have no git history, so the file is committed, like the sitemap.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const LANGS = ["es", "en", "de", "it", "nl", "pl", "fr", "ru", "uk"];
const GUIDE_FILES = LANGS.map((l) => `content/guides/${l}.json`);
const ROUTE_FILES = ["src/data/routes-content.ts", "src/data/route-andorra-francia.ts", "src/data/route-valencia-madrid.ts", "src/data/route-cordoba-sevilla-granada.ts", "src/data/route-toledo-avila-segovia.ts", "src/data/route-provincia-alicante.ts", "src/data/route-alicante-cabo-de-gata.ts", "src/data/route-valencia-interior.ts"];

const git = (...args) =>
  execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "ignore"] });
const show = (hash, path) => {
  try {
    return git("show", `${hash}:${path}`);
  } catch {
    return "";
  }
};
const digest = (s) => createHash("sha1").update(s).digest("hex");

/** Commits touching the paths, oldest first: [{ hash, date }]. */
function commits(paths) {
  return git("log", "--reverse", "--format=%H %cs", "--", ...paths)
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [hash, date] = line.split(" ");
      return { hash, date };
    });
}

/** First date each key appears, and the last date its content changed. */
function track(history, contentAt) {
  const out = {};
  const last = {};
  for (const { hash, date } of history) {
    for (const [key, text] of Object.entries(contentAt(hash))) {
      const d = digest(text);
      if (!out[key]) out[key] = { published: date, modified: date };
      else if (last[key] !== d) out[key].modified = date;
      last[key] = d;
    }
  }
  return out;
}

// Guides: one JSON per language; a guide changes when its entry in any language changes.
const guides = track(commits(GUIDE_FILES), (hash) => {
  const perSlug = {};
  for (const path of GUIDE_FILES) {
    const raw = show(hash, path);
    if (!raw) continue;
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      continue;
    }
    for (const [slug, guide] of Object.entries(data.guides ?? {})) {
      perSlug[slug] = (perSlug[slug] ?? "") + path + JSON.stringify(guide);
    }
  }
  return perSlug;
});

// Routes: TypeScript objects; a route is the text from its `slug:` line to the
// closing `};` of its object.
const routes = track(commits(ROUTE_FILES), (hash) => {
  const perSlug = {};
  for (const path of ROUTE_FILES) {
    const src = show(hash, path);
    for (const m of src.matchAll(/slug: "([a-z0-9-]+)",([\s\S]*?)\n\};/g)) perSlug[m[1]] = m[2];
  }
  return perSlug;
});

// Keep only pages that exist today.
const current = (file, re) => [...readFileSync(join(root, file), "utf8").matchAll(re)].map((m) => m[1]);
const guideSlugs = Object.keys(JSON.parse(readFileSync(join(root, GUIDE_FILES[0]), "utf8")).guides);
const routeSlugs = ROUTE_FILES.flatMap((f) => current(f, /slug: "([a-z0-9-]+)",/g));
const pick = (all, slugs) => Object.fromEntries(slugs.map((s) => [s, all[s]]).filter(([, v]) => v));

/** Width and height of a JPEG (SOF marker) or PNG (IHDR). */
function imageSize(file) {
  const b = readFileSync(file);
  if (b[0] === 0x89 && b[1] === 0x50) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1];
    const len = b.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5) };
    }
    i += 2 + len;
  }
  return null;
}

const images = {};
for (const f of ROUTE_FILES) {
  for (const m of readFileSync(join(root, f), "utf8").matchAll(/(?:heroImage|image): "(\/images\/[^"]+\.(?:jpe?g|png))"/g)) {
    const file = join(root, "public", m[1]);
    if (!existsSync(file)) continue;
    const size = imageSize(file);
    if (size) images[m[1]] = size;
  }
}

const out = {
  guides: pick(guides, guideSlugs),
  routes: pick(routes, routeSlugs),
  images: Object.fromEntries(Object.entries(images).sort(([a], [b]) => a.localeCompare(b))),
};
writeFileSync(join(root, "src/data/content-meta.json"), JSON.stringify(out, null, 2) + "\n");
console.log(`content-meta: ${Object.keys(out.guides).length} guides, ${Object.keys(out.routes).length} routes, ${Object.keys(out.images).length} images`);
for (const [k, v] of Object.entries({ ...out.guides, ...out.routes })) console.log(`  ${k}: ${v.published} → ${v.modified}`);
