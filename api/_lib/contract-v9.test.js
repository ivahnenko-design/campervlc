import { draws } from "./pdf-draws.js";
// Contract blank v9: every value has its cell, the PDFs build, the return report fills its page only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import { LAYOUT_V9, cardText, piecesV9, usesLayoutV9 } from "../../shared/contract-fill-v9.js";
import { CHECKLIST } from "../../shared/acta.js";
import { buildContractWithReturn, buildDraftPdf, buildSignedPdf } from "./contract-pdf.js";

const root = new URL("../../", import.meta.url);
const base = readFileSync(new URL("public/contracts/contrato-v9.pdf", root));
const png = readFileSync(new URL("public/images/acta/vlc-yearling.png", root));
const contract = {
  id: "c1", number: "20261227_PEREZ", version: "2026-12-v9", vehicleId: "vlc-yearling", email: "g@example.com",
  bookingRef: "CVLC-1", source: "web", startDate: "2026-12-27", endDate: "2026-12-30", pickupTime: "10:00", returnTime: "10:00",
  priceTotal: 640, extras: ["km_200"],
};
const data = { fullName: "Juan Pérez", docType: "passport", docNumber: "PA1", licenseCountry: "Spain", licenseExpiry: "2030-01-01", birthDate: "1985-01-01" };
const checkin = { datetime: "2026-12-27T10:05", odometerKm: 48210, fuel: 4, checklist: { freshWater: true, keys: true, greyWater: false }, marks: [{ id: "m1", x: 0.5, y: 0.5, type: "scratch", note: "puerta" }], notes: "", petsOnBoard: false, photos: [{ id: "p" }] };

test("v9 layout: every slot, box and signature area the fill code uses exists", () => {
  for (const k of ["hdNumber", "hdPlace", "hdDate", "fullName", "licenseNumber", "pickup", "price", "kmTotal", "damage1", "sigLesseeName", "a1_km", "a2_atotal"]) assert.ok(LAYOUT_V9.slots[k], k);
  for (const c of CHECKLIST) for (const p of ["a1_y_", "a1_n_", "a2_y_", "a2_n_"]) assert.ok(LAYOUT_V9.boxes[p + c.key], p + c.key);
  for (const a of ["sigLessor", "sigLessee", "a1_sigLessor", "a1_sigLessee", "a2_sigLessor", "a2_sigLessee", "a1_drawing", "a2_drawing"]) assert.ok(LAYOUT_V9.areas[a], a);
  assert.equal(LAYOUT_V9.initials.filter(Boolean).length, LAYOUT_V9.pages);
});

test("v9 pieces: header, data, mileage plan, annex ticks and damage", () => {
  const p = piecesV9({ contract, data, at: Date.parse("2026-12-27T09:00:00Z"), city: "Valencia", place: "Camí del Ribàs, 23", checkin });
  const text = (k) => p.find((x) => x.kind === "text" && x.top === LAYOUT_V9.slots[k].top && x.x === LAYOUT_V9.slots[k].x0)?.text;
  assert.equal(text("hdNumber"), "20261227_PEREZ");
  assert.equal(text("hdPlace"), "Valencia, Camí del Ribàs, 23");
  assert.equal(text("fullName"), "Juan Pérez");
  assert.equal(text("kmTotal"), "600 km");
  assert.equal(text("a1_km"), "48.210 km");
  const ticked = (k) => p.some((x) => x.kind === "tick" && x.cx === LAYOUT_V9.boxes[k].cx && x.cy === LAYOUT_V9.boxes[k].cy);
  assert.ok(ticked("src_web") && ticked("km_200") && ticked("a1_fuel4") && ticked("a1_y_keys") && ticked("a1_n_greyWater") && ticked("a1_photos_y") && ticked("a1_pets_n"));
  assert.ok(!ticked("a1_y_greyWater"));
  assert.equal(p.filter((x) => x.kind === "mark").length, 1);
  assert.equal(text("a1_dd1"), "puerta");
});

test("v9 PDFs: draft, signed and with the return report", async () => {
  const draft = await PDFDocument.load(await buildDraftPdf({ basePdfBytes: base, contract, data, acta: checkin }));
  assert.equal(draft.getPageCount(), LAYOUT_V9.pages);
  const meta = { signedAt: Date.now(), guestSignedAt: Date.now(), verified: { at: 1, by: "s", name: "S" }, basePdfHash: "h", signatureHash: "h" };
  const signed = await buildSignedPdf({ basePdfBytes: base, contract, data, signaturePng: png, owner: { name: "Ivakhnenko Sergii", signaturePng: png }, acta: checkin, meta });
  const doc = await PDFDocument.load(signed);
  assert.ok(doc.getPageCount() > LAYOUT_V9.pages); // + the data sheet
  // Clause 5.6 is part of the contract: no "he refuses" and no separate consent he never gave.
  const sheet = (cardAuthorization) => buildSignedPdf({ basePdfBytes: base, contract, data, signaturePng: png, owner: { name: "S", signaturePng: png }, acta: checkin, meta: { ...meta, cardAuthorization } });
  const inContract = await sheet("contract");
  assert.equal(await draws(inContract, "se rigen por el apdo. 5.6 del contrato aceptado"), true);
  assert.equal(await draws(inContract, "NO autoriza cargos"), false);
  assert.equal(await draws(inContract, "- Autoriza el uso de la tarjeta"), false);
  assert.equal(await draws(await sheet(false), "NO autoriza cargos"), true);
  assert.equal(await draws(await sheet(true), "- Autoriza el uso de la tarjeta"), true);
  const checkout = { ...checkin, datetime: "2026-12-30T10:00", odometerKm: 49110, fuel: 3, guestPresent: true, chargesText: "Combustible 1/4: 35 €; aguas grises: 20 €", staffName: "S", guestName: "Juan Pérez" };
  const back = await buildContractWithReturn({ signedPdfBytes: signed, contract: { ...contract, signed: { data } }, acta: checkout, checkin, staffSignature: png, guestSignature: png });
  assert.ok(back && (await PDFDocument.load(back)).getPageCount() === doc.getPageCount());
  // the guest was not there: no signature, still a whole contract
  const alone = await buildContractWithReturn({ signedPdfBytes: signed, contract: { ...contract, signed: { data } }, acta: { ...checkout, guestPresent: false }, checkin, staffSignature: png, guestSignature: null });
  assert.equal((await PDFDocument.load(alone)).getPageCount(), doc.getPageCount());
  assert.equal(await draws(alone, "Sin firma · Not signed"), true);
  assert.equal(await draws(back, "Sin firma · Not signed"), false);
  if (process.env.ACTA_PDF_OUT) (await import("node:fs")).writeFileSync(`${process.env.ACTA_PDF_OUT}/contract-alone.pdf`, alone);
});

test("v9: territory defaults to Spain (7.1), card from Stripe or Yescapa", () => {
  const at = Date.parse("2026-12-27T09:00:00Z");
  const val = (p, k) => p.find((x) => x.kind === "text" && x.top === LAYOUT_V9.slots[k].top && x.x === LAYOUT_V9.slots[k].x0)?.text;
  const web = piecesV9({ contract, data, at, card: cardText({ brand: "visa", last4: "4242", holder: "Juan Perez" }) });
  assert.match(val(web, "territory"), /^España/);
  assert.equal(val(web, "card"), "VISA **** 4242 · Juan Perez");
  assert.match(val(piecesV9({ contract: { ...contract, source: "yescapa" }, data, at }), "card"), /Yescapa/);
  assert.equal(cardText(null), "");
});

test("v9: countries the guest plans to visit become the authorised territory (7.2)", async () => {
  const { validateSignData } = await import("./contracts.js");
  const at = Date.parse("2026-12-27T09:00:00Z");
  const val = (p, k) => p.find((x) => x.kind === "text" && x.top === LAYOUT_V9.slots[k].top && x.x === LAYOUT_V9.slots[k].x0)?.text;
  const t = val(piecesV9({ contract, data: { ...data, countries: "FR,PT" }, at }), "territory");
  assert.match(t, /^España \+ Portugal, Francia \(autorizado por el Arrendador/);
  const SIGN = { fullName: "A B", docNumber: "X", docExpiry: "2030-01-01", nationality: "ES", street: "s", city: "c", postalCode: "1", country: "ES", phone: "+34600000000", licenseCountry: "ES", licenseIssued: "2010-01-01", licenseBSince: "2010-01-01", licenseExpiry: "2030-01-01", birthDate: "1980-01-01", docType: "passport" };
  assert.equal(validateSignData({ ...SIGN, countries: "pt, xx ,FR" }).countries, "PT,FR");
});

test("v9: empty cells of the signed contract are crossed out, not in drafts", () => {
  const at = Date.parse("2026-12-27T09:00:00Z");
  const strikes = (o) => piecesV9({ contract, data, at, checkin, lessorName: "S", ...o }).filter((x) => x.kind === "strike");
  const signed = strikes({});
  const cell = LAYOUT_V9.slots.extraDriverName.cell;
  assert.ok(signed.some((s) => s.page === LAYOUT_V9.slots.extraDriverName.page && s.top === cell[1]));
  assert.ok(!signed.some((s) => s.top === LAYOUT_V9.slots.fullName.cell[1] && s.page === LAYOUT_V9.slots.fullName.page));
  assert.equal(strikes({ draft: true }).length, 0);
});

test("v10 = v9 blank with 60 minutes of grace in 3.4, filled in with the v9 layout", async () => {
  const v10 = readFileSync(new URL("public/contracts/contrato-v10.pdf", root));
  const c10 = { ...contract, version: "2026-12-v10" };
  const draft = await PDFDocument.load(await buildDraftPdf({ basePdfBytes: v10, contract: c10, data, acta: checkin }));
  assert.equal(draft.getPageCount(), LAYOUT_V9.pages);
  assert.ok(usesLayoutV9("2026-12-v9") && usesLayoutV9("2026-12-v10") && !usesLayoutV9("2026-11-v8"));
  // The HTML record of each blank: v9 keeps 30 minutes, v10 says 60.
  const html = (v) => readFileSync(new URL(`scripts/contract-v9/contrato-${v}.html`, root), "utf8");
  assert.match(html("v9"), /margen de cortesía de 30 minutos/);
  assert.match(html("v10"), /margen de cortesía de 60 minutos/);
  assert.match(html("v10"), /grace period of 60 minutes/);
  assert.doesNotMatch(html("v10"), /de 30 minutos sobre la hora de devolución/);
});

test("v9 annex: a Knaus report ticks its rows on the blank (same keys as the printed rows)", () => {
  const at = Date.parse("2026-12-27T09:00:00Z");
  const p = piecesV9({ contract: { ...contract, vehicleId: "alc-partner" }, data, at, checkin: { ...checkin, checklist: { kitchenware: true, gas: false } } });
  const ticked = (k) => p.some((x) => x.kind === "tick" && x.cx === LAYOUT_V9.boxes[k].cx && x.cy === LAYOUT_V9.boxes[k].cy);
  assert.ok(ticked("a1_y_kitchenware") && ticked("a1_n_gas"));
});
