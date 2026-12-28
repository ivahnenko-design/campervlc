import { test } from "node:test";
import assert from "node:assert/strict";
import { isoDay, pickDay } from "./date-choice.ts";

const day = (n) => new Date(2027, 2, n);
const show = (r) => [r.start && isoDay(r.start), r.end && isoDay(r.end)];
const free = new Set();
const never = () => false;
const none = { start: null, end: null };

test("first day is the pick-up, second one the return", () => {
  const first = pickDay(none, day(9), free, never);
  assert.deepEqual(show(first), ["2027-03-09", null]);
  assert.deepEqual(show(pickDay(first, day(16), free, never)), ["2027-03-09", "2027-03-16"]);
});

test("a chosen trip or an earlier day starts again", () => {
  assert.deepEqual(show(pickDay({ start: day(9), end: day(16) }, day(20), free, never)), ["2027-03-20", null]);
  assert.deepEqual(show(pickDay({ start: day(9), end: null }, day(5), free, never)), ["2027-03-05", null]);
});

test("a taken day cannot be chosen or driven over", () => {
  const booked = new Set(["2027-03-12"]);
  const range = { start: day(9), end: null };
  assert.equal(pickDay(range, day(12), booked, never), range);
  assert.deepEqual(show(pickDay(range, day(16), booked, never)), ["2027-03-16", null]);
  assert.deepEqual(show(pickDay(range, day(11), booked, never)), ["2027-03-09", "2027-03-11"]);
});

test("too close a day cannot be the pick-up, but can be the return", () => {
  const soon = (d) => d < day(10);
  assert.equal(pickDay(none, day(9), free, soon), none);
  assert.deepEqual(show(pickDay({ start: day(8), end: null }, day(9), free, soon)), ["2027-03-08", "2027-03-09"]);
});
