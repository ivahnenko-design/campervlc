// The Knaus (alc-partner) blank: its own PDF, page images, translations and fill layout;
// McLouis contracts keep their blanks exactly as before.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import {
  LAYOUT_V10_KNAUS,
  LAYOUT_V9,
  layoutOf,
  piecesV9,
  translationPdfPath,
  usesLayoutV9,
} from "../../shared/contract-fill-v9.js";
import { CHECKLIST, CHECKLIST_KNAUS, compareActas, kmPlanFromExtras } from "../../shared/acta.js";
import { kmTotalText } from "../../shared/contract-blanks.js";
import { getVehicle } from "../../shared/vehicles.js";
import { contractPdfPathOf, contractPreviewOf } from "./contracts.js";
import { buildContractWithReturn, buildDraftPdf, buildSignedPdf } from "./contract-pdf.js";

const root = new URL("../../", import.meta.url);
const pub = (p) => new URL(`public${p}`, root);
const png = readFileSync(new URL("public/images/acta/vlc-yearling.png", root));
const knaus = {
  id: "k1", number: "2026-07", numberDate: "2026-12-20", version: "2026-12-v10", vehicleId: "alc-partner", email: "g@example.com",
  bookingRef: "CVLC-9", source: "web", startDate: "2027-01-10", endDate: "2027-01-13", pickupTime: "10:00", returnTime: "10:00",
  priceTotal: 500, extras: [],
};
const mclouis = { ...knaus, id: "m1", vehicleId: "vlc-yearling" };
const data = { fullName: "Juan Pérez", docType: "passport", docNumber: "PA1" };
const checkin = { datetime: "2027-01-10T10:05", odometerKm: 1000, fuel: 4, checklist: { kitchenware: true, gas: false, bedding: true }, marks: [], notes: "", photos: [] };
const at = Date.parse("2027-01-10T09:00:00Z");

const ticksOn = (pieces, L) => (k) => pieces.some((x) => x.kind === "tick" && L.boxes[k] && x.page === L.boxes[k].page && x.cx === L.boxes[k].cx && x.cy === L.boxes[k].cy);
const textOn = (pieces, L) => (k) => pieces.find((x) => x.kind === "text" && x.page === L.slots[k].page && x.top === L.slots[k].top && x.x === L.slots[k].x0)?.text;

test("Knaus booking -> Knaus blank, page images and translations; McLouis unchanged", () => {
  assert.equal(contractPdfPathOf(knaus), "/contracts/contrato-v10-knaus.pdf");
  assert.equal(contractPreviewOf(knaus).base, "/contracts/v10-knaus/page-");
  assert.equal(contractPreviewOf(knaus).pages, LAYOUT_V10_KNAUS.pages);
  assert.equal(translationPdfPath(knaus.version, "ru", "alc-partner"), "/contracts/v10-knaus/traduccion-ru.pdf");
  assert.equal(getVehicle("alc-partner").contractPdfPath, "/contracts/contrato-v10-knaus.pdf");
  assert.ok(usesLayoutV9(knaus.version));
  // McLouis: the blank of its version, as before.
  assert.equal(contractPdfPathOf(mclouis), "/contracts/contrato-v10.pdf");
  assert.equal(contractPdfPathOf({ ...mclouis, version: "2026-12-v9" }), "/contracts/contrato-v9.pdf");
  assert.equal(contractPdfPathOf({ ...mclouis, version: "2026-11-v8" }), "/contracts/contrato-v8.pdf");
  assert.equal(contractPreviewOf(mclouis).base, "/contracts/v10/page-");
  assert.equal(translationPdfPath(mclouis.version, "ru", "vlc-yearling"), "/contracts/v10/traduccion-ru.pdf");
  assert.equal(layoutOf(mclouis), LAYOUT_V9);
  // The signing page passes the public view (vehicle.id, no vehicleId).
  assert.equal(layoutOf({ version: knaus.version, vehicle: { id: "alc-partner" } }), LAYOUT_V10_KNAUS);
  for (const p of [contractPdfPathOf(knaus), `${contractPreviewOf(knaus).base}01.webp`, `${contractPreviewOf(knaus).base}${String(LAYOUT_V10_KNAUS.pages).padStart(2, "0")}.webp`])
    assert.ok(existsSync(pub(p)), p);
  for (const lang of ["ru", "uk", "de", "it", "nl", "pl", "fr"]) assert.ok(existsSync(pub(translationPdfPath(knaus.version, lang, "alc-partner"))), lang);
});

test("Knaus layout: every place the fill code uses, a row box for each CHECKLIST_KNAUS item, no McLouis drawing", () => {
  const L = LAYOUT_V10_KNAUS;
  for (const k of Object.keys(LAYOUT_V9.slots)) assert.ok(L.slots[k], k);
  for (const k of ["vehPlate", "pickupPlace", "a1_plate", "a2_plate"]) assert.ok(L.slots[k], k);
  for (const c of CHECKLIST_KNAUS) for (const p of ["a1_y_", "a1_n_", "a2_y_", "a2_n_"]) assert.ok(L.boxes[p + c.key], p + c.key);
  for (const a of ["sigLessor", "sigLessee", "a1_sigLessor", "a1_sigLessee", "a2_sigLessor", "a2_sigLessee"]) assert.ok(L.areas[a], a);
  assert.ok(!L.boxes.km_100 && L.boxes.km_200 && L.boxes.km_unlimited);
  assert.ok(!L.areas.a1_drawing && !L.areas.a2_drawing);
  assert.equal(L.initials.filter(Boolean).length, L.pages);
});

test("Knaus blank: Knaus header, 200 km, Alicante line, annex rows = CHECKLIST_KNAUS; no McLouis data", () => {
  const html = readFileSync(new URL("scripts/contract-v9/contrato-v10-knaus.html", root), "utf8").replace(/data:image[^"]+/g, "");
  for (const w of ["McLouis", "1022", "Ribàs", "Renault", "500 kg", "Smart TV"]) assert.ok(!html.includes(w), w);
  assert.match(html, /Knaus Boxlife 600 DQ Platinum Selection/);
  assert.match(html, /Plazas autorizadas para viajar \/ dormir: 4 \/ 4/);
  assert.match(html, /kilometraje de 200 km por noche de alquiler/);
  assert.match(html, /margen de cortesía de 60 minutos/); // same legal text as v10
  assert.match(html, /CAMPER RETREAT S\.L\./);
  // Annex I-A rows in the order of CHECKLIST_KNAUS; one gas bottle, nothing left to confirm.
  const annex = html.slice(html.indexOf("ANEXO I-A"), html.indexOf("ANEXO I-B"));
  const rows = [...annex.matchAll(/<tr><td>([^<]+)<i>/g)].map((m) => m[1]);
  assert.deepEqual(rows.slice(0, CHECKLIST_KNAUS.length), CHECKLIST_KNAUS.map((c) => c.es));
  assert.ok(rows.includes("Bombona de gas para la cocina (1)"));
  // The Knaus has no living-area air conditioning, no beach chairs (owner, 2026-12-21).
  for (const w of ["por confirmar", "aire acondicionado", "air conditioning", "Sillas de playa", "sillas de camping", "dos bombonas"]) assert.ok(!html.includes(w), w);
  // McLouis v10 blank still McLouis.
  const v10 = readFileSync(new URL("scripts/contract-v9/contrato-v10.html", root), "utf8");
  assert.match(v10, /McLouis Yearling 89 · 1022 MPG/);
  assert.match(v10, /kilometraje de 100 km por noche/);
});

test("Knaus pieces: ticks land on the Knaus rows, 200 km/night ticked and totalled", () => {
  const L = LAYOUT_V10_KNAUS;
  const p = piecesV9({ contract: knaus, data, at, city: "Alicante", checkin });
  const ticked = ticksOn(p, L);
  assert.ok(ticked("a1_y_kitchenware") && ticked("a1_n_gas") && ticked("a1_y_bedding"));
  assert.ok(ticked("km_200") && !ticked("km_unlimited"));
  assert.equal(textOn(p, L)("kmTotal"), "600 km"); // 3 nights x 200
  // Not on McLouis positions where those differ.
  const onMclouis = ticksOn(p, LAYOUT_V9);
  assert.ok(!onMclouis("km_100"));
  // Unlimited option.
  const u = piecesV9({ contract: { ...knaus, extras: ["km_unlimited"] }, data, at, city: "Alicante" });
  assert.ok(ticksOn(u, L)("km_unlimited") && !ticksOn(u, L)("km_200"));
  // Plate and address from vehicles.js; the address line is not crossed out.
  const signed = piecesV9({ contract: knaus, data, at, city: "Alicante", lessorName: "S" });
  assert.equal(textOn(signed, L)("vehPlate"), "9318 NVW");
  assert.equal(textOn(signed, L)("pickupPlace"), "Calle Bailarín José Espadero, 7A, 03015 Alicante");
  const placeCell = L.slots.pickupPlace.cell;
  assert.ok(placeCell && !signed.some((x) => x.kind === "strike" && x.page === L.slots.pickupPlace.page && x.top === placeCell[1]));
});

test("Knaus pieces: plate and address from vehicles.js once known", () => {
  const v = getVehicle("alc-partner");
  const saved = { plateDisplay: v.plateDisplay, pickupAddress: v.pickupAddress };
  try {
    v.plateDisplay = "1234 ABC";
    v.pickupAddress = "Calle Ejemplo 1, 03001 Alicante";
    const p = piecesV9({ contract: knaus, data, at, city: "Alicante", checkin });
    const t = textOn(p, LAYOUT_V10_KNAUS);
    assert.equal(t("vehPlate"), "1234 ABC");
    assert.equal(t("a1_plate"), "1234 ABC");
    assert.equal(t("pickupPlace"), "Calle Ejemplo 1, 03001 Alicante");
  } finally {
    Object.assign(v, saved);
  }
});

test("McLouis pieces unchanged: 100 km box, ticks on the McLouis rows", () => {
  const p = piecesV9({ contract: mclouis, data, at, city: "Valencia", checkin: { ...checkin, checklist: { kitchenware: true } } });
  const ticked = ticksOn(p, LAYOUT_V9);
  assert.ok(ticked("km_100") && ticked("a1_y_kitchenware"));
  assert.equal(textOn(p, LAYOUT_V9)("kmTotal"), "300 km");
  for (const c of CHECKLIST) assert.ok(LAYOUT_V9.boxes["a1_y_" + c.key]);
  assert.equal(kmTotalText(mclouis), "300 km");
  assert.equal(kmPlanFromExtras([], "vlc-yearling"), "100");
  assert.equal(kmPlanFromExtras([], "alc-partner"), "200");
});

test("Knaus handover report: 200 km per night included", () => {
  const rental = { startDate: "2027-01-10", endDate: "2027-01-13", extras: [], vehicleId: "alc-partner" };
  const cmp = compareActas({ odometerKm: 1000, fuel: 4 }, { odometerKm: 1650, fuel: 4 }, rental);
  assert.equal(cmp.kmIncluded, 600);
  assert.equal(cmp.kmExtra, 50);
  assert.equal(compareActas({ odometerKm: 1000, fuel: 4 }, { odometerKm: 1650, fuel: 4 }, { ...rental, vehicleId: "vlc-yearling" }).kmExtra, 350);
});

test("Knaus PDFs: draft, signed and with the return report on the Knaus blank", async () => {
  const base = readFileSync(pub("/contracts/contrato-v10-knaus.pdf"));
  const draft = await PDFDocument.load(await buildDraftPdf({ basePdfBytes: base, contract: knaus, data, acta: checkin }));
  assert.equal(draft.getPageCount(), LAYOUT_V10_KNAUS.pages);
  const meta = { signedAt: Date.now(), guestSignedAt: Date.now(), verified: { at: 1, by: "s", name: "S" }, basePdfHash: "h", signatureHash: "h" };
  const signed = await buildSignedPdf({ basePdfBytes: base, contract: knaus, data, signaturePng: png, owner: { name: "S", signaturePng: png }, acta: checkin, meta });
  const doc = await PDFDocument.load(signed);
  assert.ok(doc.getPageCount() > LAYOUT_V10_KNAUS.pages);
  const checkout = { ...checkin, datetime: "2027-01-13T10:00", odometerKm: 1500, fuel: 4, guestPresent: true, chargesText: "", staffName: "S", guestName: "Juan Pérez" };
  const back = await buildContractWithReturn({ signedPdfBytes: signed, contract: { ...knaus, signed: { data } }, acta: checkout, checkin, staffSignature: png, guestSignature: png });
  assert.ok(back && (await PDFDocument.load(back)).getPageCount() === doc.getPageCount());
});
