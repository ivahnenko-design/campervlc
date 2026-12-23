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

test("INE code when the guest wrote the town in Cyrillic or by ear", () => {
  const cases = [
    ["Аликанте", "03012", "03014"], ["Валенсия", "46013", "46250"], ["Валенсія", "46013", "46250"],
    ["Торревьеха", "03181", "03133"], ["Бенидорм", "03501", "03031"], ["Дения", "03700", "03063"],
    ["Кальпе", "03710", "03047"], ["Эльче", "03201", "03065"], ["Хавея", "03730", "03082"],
    ["Мадрид", "28013", "28079"], ["Барселона", "08001", "08019"], ["Alikante", "03012", "03014"],
    ["Вильяхойоса", "03570", "03139"], ["Кастельон", "12001", "12040"], ["Гандия", "46701", "46131"],
  ];
  for (const [city, pc, code] of cases) assert.equal(ineFor(city, pc), code, city);
  assert.equal(ineFor("Гильена", "41210"), "41049", "Guillena, not Gilena");
  // Never a guess: another province, no postal code, an unknown town.
  assert.equal(ineFor("Аликанте", "46013"), "");
  assert.equal(ineFor("Аликанте"), "");
  assert.equal(ineFor("Киев", "03012"), "");
  assert.equal(ineFor("Пиньяр", "18568"), "", "Píñar and El Pinar sound the same");
});

test("every official town name still gives its own code or nothing", async () => {
  const { INE_MUNICIPIOS } = await import("./ine-municipios.js");
  for (const line of INE_MUNICIPIOS.split("\n")) {
    for (const part of line.slice(6).split("/")) {
      const m = part.match(/^(.*),\s*(.+)$/); // "Garganta, La" -> "La Garganta", as people write it
      const name = m ? `${m[2]} ${m[1]}` : part;
      const got = ineFor(name, `${line.slice(0, 2)}001`);
      assert.ok(got === "" || got === line.slice(0, 5), `${name} (${line.slice(0, 5)}) -> ${got}`);
    }
  }
});
