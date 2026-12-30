import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { REVIEWS, REVIEWS_AVERAGE, REVIEWS_COUNT } from "../src/data/reviews.ts";
import { YESCAPA_RATING } from "./yescapa-rating.js";

const LANGS = ["es", "en", "de", "it", "nl", "pl", "fr", "ru", "uk"];

test("the line above the reviews matches the reviews themselves, in every language", () => {
  for (const l of LANGS) {
    const text = JSON.parse(readFileSync(new URL(`../src/i18n/translations/${l}.json`, import.meta.url), "utf8")).reviews.summary;
    const [average, count] = text.match(/\d+(?:[.,]\d+)?/g);
    assert.equal(Number(average.replace(",", ".")), REVIEWS_AVERAGE, l);
    assert.equal(Number(count), REVIEWS_COUNT, l);
  }
});

test("Yescapa count in the booking block matches the Yescapa reviews on the page", () => {
  assert.equal(REVIEWS.filter((r) => r.source === "Yescapa").length, YESCAPA_RATING["vlc-yearling"].reviews);
});

test("newest review first, none twice", () => {
  const dates = REVIEWS.map((r) => r.date);
  assert.deepEqual(dates, [...dates].sort().reverse());
  assert.equal(new Set(REVIEWS.map((r) => r.name)).size, REVIEWS.length);
});
