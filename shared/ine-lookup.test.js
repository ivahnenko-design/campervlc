import test from "node:test";
import assert from "node:assert/strict";
import { ineFor, ineName } from "./ine-lookup.js";

test("INE code from the guest's town and postal code", () => {
  assert.equal(ineFor("Moncada", "46116"), "46171");
  assert.equal(ineFor("Valencia", "46026"), "46250");
  assert.equal(ineFor("Alicante", "03001"), "03014");
  assert.equal(ineFor("Las Palmas de Gran Canaria", "35001"), "35016");
  assert.equal(ineFor("L'Alfàs del Pi", "03580"), "03011");
  assert.equal(ineFor("Castellón", "12001"), "12040");
  assert.equal(ineFor("Calpe", "03710"), "03047");
  assert.equal(ineFor("Villajoyosa", "03570"), "03139");
  assert.equal(ineFor("Nowhere", "46000"), "");
  assert.equal(ineFor("", "46000"), "");
  assert.equal(ineName("46171"), "Montcada/Moncada");
});
