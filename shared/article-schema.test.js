import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { articleImages, articleSchema, SITE } from "./article-schema.js";

const meta = JSON.parse(readFileSync(new URL("../src/data/content-meta.json", import.meta.url), "utf8"));
const ISO = /^\d{4}-\d{2}-\d{2}$/;

test("images: hero first, then only wide photos, absolute URLs, at most 3", () => {
  const imgs = articleImages({ src: "/h.jpg", width: 1125, height: 422 }, [
    { src: "/small.jpg", width: 960, height: 640 },
    { src: "/a.jpg", width: 1400, height: 933 },
    { src: "/b.jpg", width: 1920, height: 1080 },
    { src: "/c.jpg", width: 1600, height: 900 },
    { src: "/h.jpg", width: 1125, height: 422 },
  ]);
  assert.deepEqual(
    imgs.map((i) => i.url),
    [`${SITE}/h.jpg`, `${SITE}/b.jpg`, `${SITE}/c.jpg`],
  );
  assert.equal(imgs[0].width, 1125);
});

test("article: required fields, canonical as mainEntityOfPage, breadcrumb positions", () => {
  const url = `${SITE}/rutas/costa-blanca?lang=en`;
  const s = articleSchema({
    url,
    headline: "H",
    description: "D",
    lang: "en",
    datePublished: "2026-08-11",
    dateModified: "2026-11-26",
    images: articleImages({ src: "/x.jpg", width: 1200, height: 675 }),
    breadcrumb: [
      { name: "Home", item: `${SITE}/?lang=en` },
      { name: "H", item: url },
    ],
  });
  const [article, crumbs] = s["@graph"];
  assert.equal(article["@type"], "Article");
  assert.equal(article.mainEntityOfPage["@id"], url);
  assert.equal(article.inLanguage, "en");
  assert.equal(article.publisher.logo.url, `${SITE}/logo.png`);
  assert.equal(article.image[0].url, `${SITE}/x.jpg`);
  assert.deepEqual(
    crumbs.itemListElement.map((c) => c.position),
    [1, 2],
  );
});

test("article: dateModified never before datePublished", () => {
  const s = articleSchema({
    url: SITE,
    headline: "H",
    description: "D",
    lang: "es",
    datePublished: "2026-12-02",
    dateModified: "2026-10-08",
    breadcrumb: [],
  });
  assert.equal(s["@graph"][0].dateModified, "2026-12-02");
});

test("content-meta.json: every guide and route has ISO dates in order", () => {
  const guides = Object.keys(JSON.parse(readFileSync(new URL("../content/guides/es.json", import.meta.url), "utf8")).guides);
  const routeSrc = ["../src/data/routes-content.ts", "../src/data/route-andorra-francia.ts", "../src/data/route-valencia-madrid.ts", "../src/data/route-cordoba-sevilla-granada.ts", "../src/data/route-toledo-avila-segovia.ts"]
    .map((f) => readFileSync(new URL(f, import.meta.url), "utf8"))
    .join("\n");
  const routes = [...routeSrc.matchAll(/slug: "([a-z0-9-]+)",/g)].map((m) => m[1]);
  for (const [kind, slugs] of [["guides", guides], ["routes", routes]]) {
    for (const slug of slugs) {
      const d = meta[kind][slug];
      assert.ok(d, `${kind}/${slug} missing from content-meta.json: run node scripts/content-meta.mjs`);
      assert.match(d.published, ISO);
      assert.match(d.modified, ISO);
      assert.ok(d.published <= d.modified, `${kind}/${slug}: published after modified`);
    }
  }
});
