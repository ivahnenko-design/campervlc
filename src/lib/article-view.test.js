import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ROUTE_PAGES } from "../data/routes-content.ts";
import { cleanArticle, sameArticle, textsOfArticle } from "../../shared/article-content.js";
import { isTranslated } from "../../shared/fleet-content.js";
import { articleFromGuide, articleFromRoute, guideFromArticle, routeFromArticle, updatedOn } from "./article-view.ts";

const LANGS = ["es", "en", "de", "it", "nl", "ru", "uk"];
const FILES = Object.fromEntries(LANGS.map((l) => [l, JSON.parse(readFileSync(new URL(`../../content/guides/${l}.json`, import.meta.url), "utf8")).guides]));
const guide = (slug) => Object.fromEntries(LANGS.map((l) => [l, FILES[l][slug]]));
const plain = (x) => JSON.parse(JSON.stringify(x));

test("every guide survives the way to the admin and back, in every language", () => {
  for (const slug of Object.keys(FILES.es)) {
    const a = cleanArticle(plain(articleFromGuide(guide(slug))), { complete: true });
    for (const l of LANGS) {
      const { updated: _was, ...was } = FILES[l][slug];
      const { updated: _now, ...now } = guideFromArticle(a, l, "2026-12-14T10:00:00Z");
      assert.deepEqual(now, was, `${slug} ${l}`);
    }
  }
});

test("every route survives the way to the admin and back", () => {
  for (const r of ROUTE_PAGES) {
    const a = cleanArticle(plain(articleFromRoute(r)), { complete: true });
    assert.deepEqual(plain(routeFromArticle(a, r)), plain(r), r.slug);
    assert.ok(textsOfArticle(a).every((x) => isTranslated(x.text)));
  }
});

test("a route with a new photo and one day less: no old credit, no old caption, slots by place", () => {
  const r = ROUTE_PAGES.find((x) => x.heroImageCredit && x.days.some((d) => d.altText));
  const a = articleFromRoute(r);
  const src = `/api/contract?scope=photo&id=${"a".repeat(64)}-1600.jpg`;
  const next = cleanArticle({ ...a, photo: { src, w: 1600, h: 900 }, blocks: a.blocks.slice(1).map((b, i) => (i ? b : { ...b, photo: { src, w: 1200, h: 800 }, alt: undefined })) });
  const now = routeFromArticle(next, r);
  assert.equal(now.heroImage, src);
  assert.equal(now.heroImageCredit, undefined);
  assert.deepEqual(now.heroImageSize, { width: 1600, height: 900 });
  assert.equal(now.days.length, r.days.length - 1);
  assert.deepEqual([now.days[0].image, now.days[0].imageSize, now.days[0].altText, now.days[0].imageCredit], [src, { width: 1200, height: 800 }, undefined, undefined]);
  assert.equal(now.days[0].title.es, r.days[1].title.es);
  assert.equal(now.slug, r.slug);
  // Photos taken away, questions and "check before" too.
  const bare = routeFromArticle(cleanArticle({ ...a, photo: null, faq: [], check: undefined }), r);
  assert.deepEqual([bare.heroImage, bare.faq, bare.checkBefore], [undefined, undefined, undefined]);
});

test("the date of the last change is written as the guides write it", () => {
  assert.deepEqual(LANGS.map((l) => updatedOn("2026-12-31T23:30:00Z", l)), ["enero de 2027", "January 2027", "Januar 2027", "gennaio 2027", "januari 2027", "январь 2027", "січень 2027"]);
});

test("a language without translation shows the Russian in the preview", () => {
  const a = articleFromGuide(guide(Object.keys(FILES.es)[0]));
  assert.equal(guideFromArticle({ ...a, title: { ru: "Новое" } }, "de", "2026-12-14T10:00:00Z").h1, "Новое");
  assert.equal(sameArticle(a, { ...a, title: { ru: "Новое" } }), false);
});
