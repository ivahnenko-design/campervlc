import { test } from "node:test";
import assert from "node:assert/strict";
import { flattenShadows, looksLikeDocument } from "./doc-photo.js";

const words = (text, confidence = 80) => text.split(" ").map((t) => ({ text: t, confidence }));

test("a document has words, a table of categories or dates; a mug has not", () => {
  assert.ok(looksLikeDocument(words("REINO ESPAÑA DNI APELLIDOS NOMBRE")));
  assert.ok(looksLikeDocument(words("AM | A1 | B1", 45)), "back of a licence");
  assert.ok(looksLikeDocument(words("28.04.1999 27.12.2029", 45)));
  assert.ok(!looksLikeDocument([]));
  assert.ok(!looksLikeDocument(undefined));
  assert.ok(!looksLikeDocument(words("smeg A B 12")), "a brand on a fridge");
  assert.ok(!looksLikeDocument(words("wood grain read like words", 30)), "noise is not words");
  assert.ok(!looksLikeDocument(words("BE BE BE", 80)), "one code repeated");
});

test("shadow over half of the photo goes away, the letter stays dark", () => {
  const w = 120, h = 60;
  const grey = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) grey[y * w + x] = x < 60 ? 200 : 60;
  const letter = (cx) => { for (let y = 28; y < 32; y++) for (let x = cx; x < cx + 3; x++) grey[y * w + x] *= 0.4; };
  letter(20); letter(100);
  const out = flattenShadows(grey, w, h);
  const at = (x, y) => out[y * w + x];
  assert.ok(Math.abs(at(10, 10) - at(110, 10)) < 10, "the same paper in light and in shadow");
  for (const x of [21, 101]) assert.ok(at(x, 30) < 60, `letter at ${x}`);
});
