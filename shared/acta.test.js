import { test } from "node:test";
import assert from "node:assert/strict";
import { VEHICLES } from "./vehicles.js";
import {
  CHECKLIST,
  CHECKLISTS,
  CHECKLIST_KNAUS,
  checklistFor,
  compareActas,
  dayRateFor,
  fuelLabel,
  kmAllowance,
  kmPlanFromExtras,
  newDamageMarks,
  rentalNights,
  suggestedCharges,
  wallMinutes,
} from "./acta.js";
import { EXTRAS, IVA_RATE } from "./pricing.js";

const rental = { startDate: "2027-03-01", endDate: "2027-03-05", returnTime: "10:00", extras: [] };
const okList = { freshWater: true, greyWater: true, cassette: true, interiorClean: true, keys: true };
const checkin = { odometerKm: 50_000, fuel: 4, checklist: okList, marks: [{ id: "a", x: 0.2, y: 0.3, type: "scratch", note: "" }] };

test("fuel label in quarters (4-mark gauge)", () => {
  assert.equal(fuelLabel(4), "4/4 (lleno)");
  assert.equal(fuelLabel(3), "3/4 (¾)");
  assert.equal(fuelLabel(2, "ru"), "2/4 (½)");
  assert.equal(fuelLabel(null), "-");
});

test("km allowance: 100/night, 200/night option, unlimited", () => {
  assert.equal(rentalNights("2027-03-01", "2027-03-05"), 4);
  assert.equal(rentalNights("bad", "2027-03-05"), 0);
  assert.equal(kmPlanFromExtras(["bbq"]), "100");
  assert.equal(kmPlanFromExtras(["km_200"]), "200");
  assert.equal(kmPlanFromExtras(["km_200", "km_unlimited"]), "unlimited");
  assert.equal(kmAllowance(4), 400);
  assert.equal(kmAllowance(4, "200"), 800);
  assert.equal(kmAllowance(4, "unlimited"), null);
});

test("a clean return suggests nothing", () => {
  const out = { odometerKm: 50_350, fuel: 4, checklist: okList, marks: [], datetime: "2027-03-05T10:10" };
  const cmp = compareActas(checkin, out, rental);
  assert.equal(cmp.kmDriven, 350);
  assert.equal(cmp.kmIncluded, 400);
  assert.equal(cmp.kmExtra, 0);
  assert.equal(cmp.fuelDiff, 0);
  assert.equal(cmp.lateMinutes, 10);
  const charges = suggestedCharges(cmp, { dayRate: 109 });
  assert.deepEqual(charges.items, []);
  assert.equal(charges.total, 0);
  assert.equal(charges.open, false);
});

test("extra km, fuel, waters and late return are priced from the tariffs", () => {
  const out = {
    odometerKm: 50_520, // 520 driven, 400 included -> 120 extra
    fuel: 1, // 3 quarters missing
    checklist: { ...okList, greyWater: false, cassette: false, freshWater: false },
    marks: [],
    datetime: "2027-03-05T12:20", // 2 h 20 late -> 1 h 20 after the grace -> 2 h
  };
  const cmp = compareActas(checkin, out, rental);
  assert.equal(cmp.kmExtra, 120);
  assert.equal(cmp.fuelDiff, -3);
  const { items, total, open } = suggestedCharges(cmp, { dayRate: 109 });
  const by = Object.fromEntries(items.map((i) => [i.key, i.amount]));
  assert.equal(by.km, 36);
  assert.equal(by.fuel, 3 * 25 + 10);
  assert.equal(by.greyWater, 20);
  assert.equal(by.cassette, 90);
  assert.equal(by.freshWater, 20);
  assert.equal(by.late, 100);
  assert.equal(total, 36 + 85 + 20 + 90 + 20 + 100);
  assert.equal(open, false);
});

test("200 km option and unlimited change the allowance", () => {
  const out = { odometerKm: 50_700, fuel: 4, checklist: okList, marks: [] };
  assert.equal(compareActas(checkin, out, { ...rental, extras: ["km_200"] }).kmExtra, 0);
  assert.equal(compareActas(checkin, out, { ...rental, extras: [] }).kmExtra, 300);
  assert.equal(compareActas(checkin, out, { ...rental, kmPlan: "unlimited" }).kmExtra, 0);
  assert.equal(compareActas(checkin, out, { ...rental, kmPlan: "unlimited" }).kmIncluded, null);
});

test("real-cost items have no amount but carry the contract maximum", () => {
  const out = { odometerKm: 50_100, fuel: 4, checklist: { ...okList, interiorClean: false, keys: false, kitchenware: false }, smell: true, marks: [] };
  const { items, open, total } = suggestedCharges(compareActas(checkin, out, rental));
  const by = Object.fromEntries(items.map((i) => [i.key, i]));
  assert.equal(by.cleaning.amount, null);
  assert.equal(by.cleaning.max, 150);
  assert.equal(by.smell.max, 300);
  assert.equal(by.keys.max, 250);
  assert.match(by.equipment.es, /Menaje de cocina/);
  assert.equal(open, true);
  assert.equal(total, 0);
});

test("pets without the option: 50 EUR + IVA = 60.50 (the calculator price); with the option: nothing", () => {
  const out = { odometerKm: 50_100, fuel: 4, checklist: okList, marks: [], petsOnBoard: true };
  const pet = suggestedCharges(compareActas(checkin, out, rental)).items[0];
  assert.equal(pet?.key, "pet");
  assert.equal(pet.amount, 60.5);
  const petExtra = EXTRAS.find((e) => e.id === "pet");
  assert.equal(pet.amount, Math.round(petExtra.price * (1 + IVA_RATE) * 100) / 100);
  assert.deepEqual(suggestedCharges(compareActas(checkin, out, { ...rental, extras: ["pet"] })).items, []);
});

test("new damage = check-out marks not repeating a check-in mark", () => {
  const marks = [
    { id: "b", x: 0.21, y: 0.31, type: "scratch", note: "same one" },
    { id: "c", x: 0.21, y: 0.31, type: "dent", note: "other type" },
    { id: "d", x: 0.7, y: 0.8, type: "scratch", note: "elsewhere" },
  ];
  assert.deepEqual(newDamageMarks(checkin.marks, marks).map((m) => m.id), ["c", "d"]);
  const cmp = compareActas(checkin, { odometerKm: 50_001, fuel: 4, checklist: okList, marks }, rental);
  const dmg = suggestedCharges(cmp).items.find((i) => i.key === "damage");
  assert.equal(dmg.amount, null);
  assert.match(dmg.es, /Daños nuevos: 2/);
});

test("excess: 900 EUR per damage item, as in 11.1, with no overall cap and nothing added to the total", () => {
  const mark = (i) => ({ id: `n${i}`, x: 0.1 * i, y: 0.9, type: "dent", note: "" });
  for (const n of [1, 2, 3]) {
    const marks = Array.from({ length: n }, (_, i) => mark(i + 1));
    const { items, total, open } = suggestedCharges(compareActas(checkin, { odometerKm: 50_001, fuel: 4, checklist: okList, marks }, rental));
    const dmg = items.find((i) => i.key === "damage");
    assert.equal(dmg.each, 900);
    assert.equal(dmg.max, undefined, "a cap here would limit two excesses to 900 EUR");
    assert.equal(dmg.amount, null);
    assert.equal(total, 0);
    assert.equal(open, true);
    assert.match(dmg.es, new RegExp(`^Daños nuevos: ${n}\\. Franquicia de 900 € por cada parte de siniestro`));
    assert.match(dmg.ru, /900 € за каждое отдельное повреждение/);
    assert.doesNotMatch(dmg.es + dmg.ru, /máx|до 900/);
    assert.match(dmg.es, /paralización \(apdo\. 11\.7\)/);
    assert.match(dmg.ru, /простой \(п\. 11\.7\)/);
  }
});

test("the total names what it leaves out: damage, real cost, both or nothing", () => {
  const marks = [{ id: "n", x: 0.5, y: 0.9, type: "dent", note: "" }];
  const plus = (patch) =>
    suggestedCharges(compareActas(checkin, { odometerKm: 50_001, fuel: 4, checklist: okList, marks: [], ...patch }, rental)).plus;
  const dirty = { ...okList, interiorClean: false };
  assert.deepEqual(plus({}), { es: "", ru: "" });
  assert.deepEqual(plus({ marks }), { es: " + daños según peritación", ru: " + повреждения после экспертизы" });
  assert.deepEqual(plus({ checklist: dirty }), { es: " + importes a coste real", ru: " + суммы по факту" });
  assert.deepEqual(plus({ marks, checklist: dirty }), {
    es: " + daños según peritación + importes a coste real",
    ru: " + повреждения после экспертизы + суммы по факту",
  });
});

test("late return: grace, hourly rate and the 3-days-per-day cap", () => {
  assert.equal(wallMinutes("2027-03-05T10:00") + 60, wallMinutes("2027-03-05T11:00"));
  assert.equal(wallMinutes("nope"), null);
  const late = (datetime, dayRate) =>
    suggestedCharges(compareActas(checkin, { odometerKm: 50_001, fuel: 4, checklist: okList, marks: [], datetime }, rental), { dayRate }).items.find((i) => i.key === "late");
  assert.equal(late("2027-03-05T10:15", 100), undefined); // within the grace
  assert.equal(late("2027-03-05T11:00", 100), undefined); // 1 hour of courtesy (3.4)
  assert.equal(late("2027-03-05T11:01", 100).amount, 50); // 61 min = 1 started hour after the grace
  assert.match(late("2027-03-05T11:01", 100).es, /1 h × 50 € pasados los 60 min de cortesía/);
  assert.equal(late("2027-03-05T12:00", 100).amount, 50); // 120 min: still 1 hour
  assert.equal(late("2027-03-05T12:01", 100).amount, 100); // 121 min: 2 hours
  assert.equal(late("2027-03-05T13:00", 1000).amount, 100); // 180 min: 2 hours
  assert.equal(late("2027-03-05T13:01", 1000).amount, 150); // 181 min: 3 hours
  assert.equal(late("2027-03-05T20:00", 200).amount, 450); // 10 h late = 9 h after the grace, under the cap of 3 x 200
  assert.equal(late("2027-03-06T09:00", 100).amount, 300); // 23 h but capped at 3 days of 100
  assert.equal(late("2027-03-04T18:00", 100), undefined); // early
});

test("no check-in: no km, fuel compared with a full tank", () => {
  const cmp = compareActas(null, { odometerKm: 60_000, fuel: 2, checklist: {}, marks: [] }, rental);
  assert.equal(cmp.kmDriven, null);
  assert.equal(cmp.kmExtra, 0);
  assert.equal(cmp.fuelDiff, -2);
  assert.equal(suggestedCharges(cmp).items[0].amount, 60);
});

test("day rate on the return date includes IVA", () => {
  assert.equal(dayRateFor("2027-08-10"), Math.round(185 * 1.21));
  assert.equal(dayRateFor("x"), null);
});

test("checklist per camper: McLouis list unchanged, Knaus its own, unknown id = vehicle 1", () => {
  assert.equal(checklistFor("vlc-yearling"), CHECKLIST);
  assert.deepEqual(CHECKLIST.map((c) => c.key), ["freshWater", "greyWater", "cassette", "gas", "interiorClean", "tyresLights", "documents", "keys", "campingTable", "beachChairs", "kitchenware", "bedding", "bookedExtras", "cableHose"]);
  assert.equal(CHECKLIST.find((c) => c.key === "beachChairs").es, "3 sillas de playa · sombrilla");
  assert.equal(checklistFor("nope"), CHECKLIST);
  assert.equal(checklistFor(undefined), CHECKLIST);
  for (const v of VEHICLES) assert.ok(CHECKLISTS[v.id], `checklist for ${v.id}`);
  const knaus = checklistFor("alc-partner");
  assert.equal(knaus, CHECKLIST_KNAUS);
  assert.notEqual(knaus, CHECKLIST);
  assert.match(knaus.find((c) => c.key === "freshWater").es, /102 l/);
  assert.match(knaus.find((c) => c.key === "kitchenware").es, /4 personas/);
  assert.match(knaus.find((c) => c.key === "gas").es, /cocina \(1\)/);
  assert.ok(!knaus.some((c) => c.key === "beachChairs" || /por confirmar/.test(c.es)));
  assert.equal(new Set(knaus.map((c) => c.key)).size, knaus.length);
  for (const c of knaus) assert.ok(["estado", "equipo"].includes(c.group) && c.es && c.ru, c.key);
});

test("check-out of the Knaus: failed rows and charges use the Knaus labels", () => {
  const out = { odometerKm: 50_001, fuel: 4, checklist: { ...okList, kitchenware: false }, marks: [] };
  const cmp = compareActas(checkin, out, { ...rental, vehicleId: "alc-partner" });
  assert.equal(cmp.vehicleId, "alc-partner");
  assert.deepEqual(cmp.failedItems, ["kitchenware"]);
  const eq = suggestedCharges(cmp).items.find((i) => i.key === "equipment");
  assert.match(eq.es, /Menaje de cocina para 4 personas/);
  // The report's own vehicleId counts when the rental does not say.
  assert.equal(compareActas(checkin, { ...out, vehicleId: "alc-partner" }, rental).vehicleId, "alc-partner");
  assert.equal(compareActas(checkin, out, rental).vehicleId, "vlc-yearling");
});

test("per-camper km: the Knaus includes 200 km/night, the McLouis 100 (shared/pricing.js)", () => {
  const out = { odometerKm: 50_900, fuel: 4, checklist: okList, marks: [] };
  // 4 nights: McLouis 400 km included -> 500 extra; Knaus 800 km -> 100 extra.
  assert.equal(compareActas(checkin, out, rental).kmIncluded, 400);
  assert.equal(compareActas(checkin, out, rental).kmExtra, 500);
  const knaus = compareActas(checkin, out, { ...rental, vehicleId: "alc-partner" });
  assert.equal(knaus.kmIncluded, 800);
  assert.equal(knaus.kmExtra, 100);
  // The 200 km plan never lowers the Knaus allowance.
  assert.equal(kmAllowance(4, "200", "alc-partner"), 800);
  assert.equal(kmAllowance(4, "100", "alc-partner"), 800);
});
