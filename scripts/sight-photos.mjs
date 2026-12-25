// Photos of the sights on /mapa: free-licence files from Wikimedia Commons, resized (not
// cropped) to public/images/sights/<id>.webp, with author, licence and the file's page in
// src/data/sight-photos.json. Input: a folder with ok.json (id, author, lic, page) and orig/<id>.img
//   node scripts/sight-photos.mjs <folder>
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const root = new URL("..", import.meta.url).pathname;
const dir = process.argv[2];
const out = join(root, "public/images/sights");
mkdirSync(out, { recursive: true });
const photos = {};
let bytes = 0;
for (const r of JSON.parse(readFileSync(join(dir, "ok.json"), "utf8"))) {
  const file = join(dir, "orig", `${r.id}.img`);
  if (!existsSync(file)) continue;
  const info = await sharp(file)
    .rotate()
    .resize({ width: 720, height: 720, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 70, effort: 5 })
    .toFile(join(out, `${r.id}.webp`));
  bytes += info.size;
  photos[r.id] = { w: info.width, h: info.height, by: r.author || "Wikimedia Commons", lic: r.lic, page: r.page };
}
writeFileSync(join(root, "src/data/sight-photos.json"), JSON.stringify(photos, null, 1) + "\n");
console.log(`${Object.keys(photos).length} photos, ${Math.round(bytes / 1024)} KB`);
