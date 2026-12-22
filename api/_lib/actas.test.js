import { draws } from "./pdf-draws.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import { applyPatch, createMemoryActaStore, decodeJpeg, newActa, requireSignable, validateActaPatch } from "./actas.js";
import { CHECKLIST_KEYS, checklistKeysFor } from "../../shared/acta.js";
import { bookingForContract, createActaHandler, staffNamesFor } from "./acta-handlers.js";
import { guestActaEmail, sendActaEmails } from "./acta-email.js";
import { createMemoryContractStore } from "./contracts.js";
import { SESSION_COOKIE, newSession, sealValue } from "./auth.js";

const PNG = readFileSync(new URL("../../public/images/acta/vlc-yearling.png", import.meta.url));
const JPG = readFileSync(new URL("../../public/images/231030201158_mclouis-yearling-83-059-copy.jpg", import.meta.url));
const pngUrl = `data:image/png;base64,${PNG.toString("base64")}`;
const jpgUrl = `data:image/jpeg;base64,${JPG.toString("base64")}`;

const ENV = { ADMIN_EMAILS: "boss@example.com", MANAGER_EMAILS: "partner@example.com:alc-partner" };
const SECRET = "session-secret";
const NOW = 1_800_000_000_000;
const cookieFor = (email) =>
  `${SESSION_COOKIE}=${encodeURIComponent(sealValue(newSession({ id: "u".repeat(32), email, name: "" }, NOW - 1000), SECRET))}`;

function res() {
  const r = { code: 0, body: null, headers: {} };
  r.status = (c) => ((r.code = c), r);
  r.json = (b) => ((r.body = b), r);
  r.send = (b) => ((r.body = b), r);
  r.setHeader = (k, v) => (r.headers[k] = v);
  return r;
}

const CONTRACTS = [
  { id: "aaaaaaaaaaaa", vehicleId: "vlc-yearling", status: "signed", guestName: "Анна Smith", email: "ann@x.com", language: "ru", bookingRef: "CR-1", startDate: "2027-03-01", endDate: "2027-03-05", pickupTime: "10:00", returnTime: "10:00", version: "v6", createdAt: 1, audit: [] },
  { id: "cccccccccccc", vehicleId: "alc-partner", status: "pending", guestName: "Pat", email: "p@x.com", language: "en", startDate: "2027-04-01", endDate: "2027-04-03", pickupTime: "10:00", returnTime: "10:00", createdAt: 2, audit: [] },
  { id: "dddddddddddd", vehicleId: "vlc-yearling", status: "cancelled", guestName: "Gone", email: "g@x.com", language: "en", startDate: "2027-05-01", endDate: "2027-05-03", createdAt: 3, audit: [] },
];

function setup(managers = null) {
  const actas = createMemoryActaStore();
  const contracts = createMemoryContractStore(CONTRACTS);
  const sent = [];
  const h = createActaHandler({
    actas,
    managers,
    contracts,
    listBookings: async () => [{ id: "b1", bookingRef: "CR-1", vehicleId: "vlc-yearling", status: "confirmed", extraIds: ["cleaning_fee", "km_200", "bbq"], startDate: "2027-03-01", guestEmail: "ann@x.com" }],
    loadDiagram: async () => PNG,
    sendEmails: (c, a, pdf, contractPdf, opts) => sendActaEmails(c, a, pdf, { contractPdf, ...opts, send: async (m) => sent.push(m), env: {} }),
    adminToken: "tok",
    sessionSecret: SECRET,
    env: ENV,
    now: () => NOW,
  });
  const call = async (who, method, { query = {}, body } = {}) => {
    const r = res();
    const headers = { "content-type": "application/json", ...(who === "token" ? { "x-admin-token": "tok" } : who ? { cookie: cookieFor(who) } : {}) };
    await h({ method, query: { scope: "acta", ...query }, headers, body }, r);
    return r;
  };
  return { actas, contracts, sent, call };
}

// ── validation ──────────────────────────────────────────────────────────────

test("draft patch: partial, cleaned, out-of-range values refused", () => {
  assert.deepEqual(validateActaPatch({ fuel: 3 }), { fuel: 3 });
  assert.deepEqual(validateActaPatch({ odometerKm: "51234", fuel: "" }), { odometerKm: 51234, fuel: null });
  assert.throws(() => validateActaPatch({ fuel: 5 }), /0..4/);
  assert.throws(() => validateActaPatch({ odometerKm: -1 }), /Odometer/);
  assert.throws(() => validateActaPatch({ odometerKm: 1.5 }), /Odometer/);
  assert.throws(() => validateActaPatch({ datetime: "2027-03-01 25:00" }), /Date/);
  assert.equal(validateActaPatch({ datetime: "2027-03-01T09:30" }).datetime, "2027-03-01T09:30");
  const c = validateActaPatch({ checklist: { freshWater: true, greyWater: false, gas: "yes", hacker: true } }).checklist;
  assert.equal(c.freshWater, true);
  assert.equal(c.greyWater, false);
  assert.equal(c.gas, null);
  assert.equal("hacker" in c, false);
  assert.deepEqual(validateActaPatch({ extras: ["bbq", "bbq", "cleaning_fee", "nope"] }).extras, ["bbq"]);
  assert.throws(() => validateActaPatch({ kmPlan: "300" }));
  const marks = validateActaPatch({ marks: [{ id: "x1", x: 0.5, y: 0.25, type: "dent", note: " a\u0000b " }] }).marks;
  assert.deepEqual(marks, [{ id: "x1", x: 0.5, y: 0.25, type: "dent", note: "ab" }]);
  assert.throws(() => validateActaPatch({ marks: [{ x: 1.2, y: 0, type: "dent" }] }), /position/);
  assert.throws(() => validateActaPatch({ marks: [{ x: 0.2, y: 0, type: "bomb" }] }), /type/);
  assert.throws(() => validateActaPatch({ marks: Array.from({ length: 61 }, () => ({ x: 0, y: 0, type: "dent" })) }), /Too many/);
  assert.equal(validateActaPatch({ notes: "x".repeat(5000) }).notes.length, 2000);
  // server-managed fields are ignored
  assert.deepEqual(validateActaPatch({ status: "signed", photos: [1], signatures: {} }), {});
});

test("signing needs km, fuel, time and both names; check-out km not below check-in", () => {
  const a = newActa(CONTRACTS[0], "checkout", { vehicleId: "vlc-yearling", now: 1 });
  assert.equal(a.guestName, "Анна Smith");
  assert.throws(() => requireSignable(a), /Odometer/);
  const ok = applyPatch(a, { odometerKm: 100, fuel: 4, datetime: "2027-03-05T10:00", staffName: "Sergii" });
  assert.doesNotThrow(() => requireSignable(ok));
  assert.throws(() => requireSignable(ok, { checkin: { odometerKm: 200 } }), /lower/);
  assert.throws(() => requireSignable({ ...ok, staffName: "" }), /Staff/);
  assert.throws(() => applyPatch({ ...ok, status: "signed" }, { fuel: 1 }), /signed/);
});

test("photos: JPEG only, size-capped", () => {
  assert.equal(decodeJpeg(jpgUrl).length, JPG.length);
  assert.throws(() => decodeJpeg(pngUrl), /JPEG/);
  assert.throws(() => decodeJpeg(`data:image/jpeg;base64,${PNG.toString("base64")}`), /Not a JPEG/);
  assert.throws(() => decodeJpeg(jpgUrl, 1000), /too large/);
});

test("booking of a contract by reference, else by email and start date", () => {
  const bookings = [
    { bookingRef: "X", vehicleId: "vlc-yearling", status: "confirmed", guestEmail: "ann@x.com", startDate: "2027-03-01", extraIds: ["pet"] },
    { bookingRef: "CR-1", vehicleId: "vlc-yearling", status: "cancelled", extraIds: [] },
  ];
  assert.equal(bookingForContract(CONTRACTS[0], bookings).bookingRef, "X");
  assert.equal(bookingForContract(CONTRACTS[1], bookings), null);
});

test("guest email in the contract language, English fallback", () => {
  assert.match(guestActaEmail({ language: "ru", guestName: "Анна S" }, { kind: "checkin" }).subject, /Акт выдачи/);
  assert.match(guestActaEmail({ language: "de", guestName: "A" }, { kind: "checkout" }).subject, /Rückgabeprotokoll/);
  assert.match(guestActaEmail({ language: "pt", guestName: "A" }, { kind: "checkin" }).subject, /handover/);
  assert.match(guestActaEmail({ language: "es", guestName: "<b>x" }, { kind: "checkin" }).html, /&lt;b&gt;x/);
});

// ── access ──────────────────────────────────────────────────────────────────

test("access: no login 401, guests 401, managers only their campers", async () => {
  const { call } = setup();
  assert.equal((await call(null, "GET", { query: { contractId: "aaaaaaaaaaaa" } })).code, 401);
  assert.equal((await call("guest@example.com", "GET", { query: { contractId: "aaaaaaaaaaaa" } })).code, 401);
  assert.equal((await call("partner@example.com", "GET", { query: { contractId: "aaaaaaaaaaaa" } })).code, 403);
  assert.equal((await call("partner@example.com", "POST", { body: { action: "save", contractId: "aaaaaaaaaaaa", kind: "checkin", acta: { fuel: 1 } } })).code, 403);
  assert.equal((await call("partner@example.com", "GET", { query: { contractId: "cccccccccccc" } })).code, 200);
  assert.equal((await call("boss@example.com", "GET", { query: { contractId: "cccccccccccc" } })).code, 200);
  assert.equal((await call("token", "GET", { query: { contractId: "aaaaaaaaaaaa" } })).code, 200);
  assert.equal((await call("boss@example.com", "GET", { query: { contractId: "../etc" } })).code, 404);
  // a cookie POST that is not JSON (cross-site form) is refused
  const r = res();
  const h = createActaHandler({ actas: createMemoryActaStore(), contracts: createMemoryContractStore(CONTRACTS), adminToken: "tok", sessionSecret: SECRET, env: ENV, now: () => NOW });
  await h({ method: "POST", query: {}, headers: { cookie: cookieFor("boss@example.com"), "content-type": "application/x-www-form-urlencoded" }, body: {} }, r);
  assert.equal(r.code, 415);
});

test("summary lists only the actas of visible campers", async () => {
  const { call } = setup();
  await call("boss@example.com", "POST", { body: { action: "save", contractId: "aaaaaaaaaaaa", kind: "checkin", acta: { fuel: 4 } } });
  await call("partner@example.com", "POST", { body: { action: "save", contractId: "cccccccccccc", kind: "checkin", acta: { fuel: 4 } } });
  const boss = (await call("boss@example.com", "GET", { query: { view: "summary" } })).body.actas;
  const partner = (await call("partner@example.com", "GET", { query: { view: "summary" } })).body.actas;
  assert.equal(boss.length, 2);
  assert.deepEqual(partner.map((a) => a.contractId), ["cccccccccccc"]);
  assert.equal(partner[0].status, "draft");
});

test("a cancelled contract gets no new acta", async () => {
  const { call } = setup();
  const r = await call("boss@example.com", "POST", { body: { action: "save", contractId: "dddddddddddd", kind: "checkin", acta: { fuel: 4 } } });
  assert.equal(r.code, 409);
});

// ── the whole flow ──────────────────────────────────────────────────────────

const OK = { freshWater: true, greyWater: true, cassette: true, gas: true, interiorClean: true, tyresLights: true, documents: true, keys: true };

test("check-in: draft prefilled from the booking, photo, sign -> PDF + 2 emails, then locked", async () => {
  const { call, sent, actas } = setup();
  const g = await call("boss@example.com", "GET", { query: { contractId: "aaaaaaaaaaaa" } });
  assert.equal(g.code, 200);
  assert.equal(g.body.checkin, null);
  assert.deepEqual(g.body.prefill.extras, ["km_200", "bbq"]);
  assert.equal(g.body.vehicle.diagram.path, "/images/acta/vlc-yearling.png");

  const s = await call("boss@example.com", "POST", {
    body: { action: "save", contractId: "aaaaaaaaaaaa", kind: "checkin", acta: { odometerKm: 50000, fuel: 4, datetime: "2027-03-01T10:05", checklist: OK, marks: [{ id: "a", x: 0.3, y: 0.6, type: "scratch", note: "puerta" }] } },
  });
  assert.equal(s.code, 200);
  assert.equal(s.body.acta.kmPlan, "200");
  assert.ok(!JSON.stringify(s.body).includes("boss@example.com")); // no staff e-mails in answers

  const p = await call("boss@example.com", "POST", { body: { action: "photo", contractId: "aaaaaaaaaaaa", kind: "checkin", data: jpgUrl, thumb: jpgUrl, takenAt: NOW - 60_000 } });
  assert.equal(p.code, 200);
  assert.equal(p.body.count, 1);
  const ph = await call("boss@example.com", "GET", { query: { contractId: "aaaaaaaaaaaa", kind: "checkin", photo: p.body.photo.id } });
  assert.equal(ph.headers["Content-Type"], "image/jpeg");
  assert.equal(ph.body.length, JPG.length);
  assert.equal((await call("partner@example.com", "GET", { query: { contractId: "aaaaaaaaaaaa", kind: "checkin", photo: p.body.photo.id } })).code, 403);

  // both signatures are required
  const half = await call("boss@example.com", "POST", { body: { action: "sign", contractId: "aaaaaaaaaaaa", kind: "checkin", staffSignature: pngUrl } });
  assert.equal(half.code, 400);
  const noName = await call("boss@example.com", "POST", { body: { action: "sign", contractId: "aaaaaaaaaaaa", kind: "checkin", staffSignature: pngUrl, guestSignature: pngUrl } });
  assert.equal(noName.body.code, "staff_name_required");

  const signed = await call("boss@example.com", "POST", {
    body: { action: "sign", contractId: "aaaaaaaaaaaa", kind: "checkin", acta: { staffName: "Sergii" }, staffSignature: pngUrl, guestSignature: pngUrl },
  });
  assert.equal(signed.code, 200, JSON.stringify(signed.body));
  assert.equal(signed.body.acta.status, "signed");
  assert.equal(signed.body.emailed, true);
  // names for the employee list: the owner first, then whoever signed before; no repeats
  const again = await call("boss@example.com", "GET", { query: { contractId: "aaaaaaaaaaaa" } });
  assert.deepEqual(again.body.staffNames, ["Ivakhnenko Sergii", "Sergii"]);
  assert.equal(again.body.staffDefault, "Ivakhnenko Sergii");
  assert.equal(signed.body.acta.signatures.guest.name, "Анна Smith");
  assert.equal(sent.length, 2);
  assert.equal(sent[0].to, "ann@x.com");
  assert.match(sent[0].subject, /Акт выдачи/);
  assert.equal(sent[1].to, "camper.retreat.alicante@gmail.com");
  assert.equal(sent[0].attachments[0].filename, "acta-entrega-aaaaaaaaaaaa.pdf");

  const pdf = await call("boss@example.com", "GET", { query: { contractId: "aaaaaaaaaaaa", kind: "checkin", pdf: "1" } });
  assert.equal(pdf.headers["Content-Type"], "application/pdf");
  const doc = await PDFDocument.load(pdf.body);
  assert.ok(doc.getPageCount() >= 2); // report + photo page
  assert.match(doc.getTitle(), /ACTA DE ENTREGA/);
  if (process.env.ACTA_PDF_OUT) writeFileSync(`${process.env.ACTA_PDF_OUT}/checkin.pdf`, pdf.body);

  // no more changes
  assert.equal((await call("boss@example.com", "POST", { body: { action: "save", contractId: "aaaaaaaaaaaa", kind: "checkin", acta: { fuel: 1 } } })).code, 409);
  assert.equal((await call("boss@example.com", "POST", { body: { action: "photo", contractId: "aaaaaaaaaaaa", kind: "checkin", data: jpgUrl, thumb: jpgUrl } })).code, 409);
  assert.equal((await call("boss@example.com", "POST", { body: { action: "sign", contractId: "aaaaaaaaaaaa", kind: "checkin", staffSignature: pngUrl, guestSignature: pngUrl } })).code, 409);
  const stored = (await actas.get("aaaaaaaaaaaa", "checkin")).acta;
  assert.ok(stored.audit.some((a) => a.ev === "emailed"));

  // check-out: compared with the check-in in the PDF
  await call("boss@example.com", "POST", {
    body: {
      action: "save",
      contractId: "aaaaaaaaaaaa",
      kind: "checkout",
      acta: { odometerKm: 51200, fuel: 2, datetime: "2027-03-05T12:30", checklist: { ...OK, cassette: false }, marks: [{ id: "b", x: 0.7, y: 0.2, type: "dent", note: "parachoques" }], petsOnBoard: true, staffName: "Sergii" },
    },
  });
  const low = await call("boss@example.com", "POST", { body: { action: "sign", contractId: "aaaaaaaaaaaa", kind: "checkout", acta: { odometerKm: 49000 }, staffSignature: pngUrl, guestSignature: pngUrl } });
  assert.equal(low.body.code, "odometer_lower");
  const out = await call("boss@example.com", "POST", { body: { action: "sign", contractId: "aaaaaaaaaaaa", kind: "checkout", acta: { odometerKm: 51200 }, staffSignature: pngUrl, guestSignature: pngUrl } });
  assert.equal(out.code, 200, JSON.stringify(out.body));
  const outPdf = await call("boss@example.com", "GET", { query: { contractId: "aaaaaaaaaaaa", kind: "checkout", pdf: "1" } });
  assert.match((await PDFDocument.load(outPdf.body)).getTitle(), /DEVOLUCI/);
  if (process.env.ACTA_PDF_OUT) writeFileSync(`${process.env.ACTA_PDF_OUT}/checkout.pdf`, outPdf.body);
  assert.match(sent[2].subject, /Акт возврата/);
});

test("photo deletion and the photo limit on drafts", async () => {
  const { call } = setup();
  const p = await call("token", "POST", { body: { action: "photo", contractId: "aaaaaaaaaaaa", kind: "checkout", data: jpgUrl, thumb: jpgUrl } });
  assert.equal(p.code, 200);
  const d = await call("token", "POST", { body: { action: "photo_delete", contractId: "aaaaaaaaaaaa", kind: "checkout", photoId: p.body.photo.id } });
  assert.equal(d.body.acta.photos.length, 0);
  const bad = await call("token", "POST", { body: { action: "photo", contractId: "aaaaaaaaaaaa", kind: "checkout", data: pngUrl, thumb: jpgUrl } });
  assert.equal(bad.code, 400);
});

test("each camper's report gets its own checklist (McLouis unchanged, Knaus draft)", () => {
  const vlc = newActa(CONTRACTS[0], "checkin", { vehicleId: "vlc-yearling", now: 1 });
  const alc = newActa(CONTRACTS[1], "checkin", { vehicleId: "alc-partner", now: 1 });
  assert.deepEqual(Object.keys(vlc.checklist), [...CHECKLIST_KEYS]);
  assert.deepEqual(Object.keys(alc.checklist), checklistKeysFor("alc-partner"));
  // A save keeps only the rows of the report's camper.
  const knausOnly = { ...Object.fromEntries(checklistKeysFor("alc-partner").map((k) => [k, true])), hacker: true };
  const saved = validateActaPatch({ checklist: knausOnly }, { vehicleId: "alc-partner" }).checklist;
  assert.deepEqual(Object.keys(saved), checklistKeysFor("alc-partner"));
  assert.equal("hacker" in saved, false);
});

test("employee names: a manager gets their own last name and only names from their camper", () => {
  const row = (staffName, email, at, vehicleId = "alc-partner", status = "signed") => ({ vehicleId, status, staffName, signatures: { staff: { email, at } } });
  const rows = [
    row("Old Name", "m@example.com", 1),
    row("New Name", "m@example.com", 3),
    row("Helper", "h@example.com", 5),
    row("Valencia Only", "v@example.com", 9, "vlc-yearling"),
    row("Draft", "m@example.com", 10, "alc-partner", "draft"),
  ];
  const manager = { role: "manager", all: false, email: "m@example.com", vehicleIds: ["alc-partner"] };
  assert.deepEqual(staffNamesFor(manager, rows, "Boss"), { staffNames: ["Boss", "Helper", "New Name", "Old Name"], staffDefault: "New Name" });
  assert.equal(staffNamesFor({ ...manager, email: "new@example.com" }, rows, "Boss").staffDefault, "");
});

test("a report opens even when the list of names fails to load", async () => {
  const { call, actas } = setup();
  actas.list = async () => {
    throw new Error("storage down");
  };
  const r = await call("boss@example.com", "GET", { query: { contractId: "aaaaaaaaaaaa" } });
  assert.equal(r.code, 200);
  assert.deepEqual(r.body.staffNames, ["Ivakhnenko Sergii"]);
});

test("a manager added in the admin opens the reports of their camper; names of its team only", async () => {
  const managers = {
    read: async () => ({
      managers: [
        { email: "new@example.com", name: "Ana Ruiz", vehicleIds: ["alc-partner"] },
        { email: "val@example.com", name: "Valencia Person", vehicleIds: ["vlc-yearling"] },
      ],
    }),
  };
  const { call } = setup(managers);
  const own = await call("new@example.com", "GET", { query: { contractId: "cccccccccccc" } });
  assert.equal(own.code, 200);
  assert.deepEqual([own.body.staffNames, own.body.staffDefault], [["Ivakhnenko Sergii", "Ana Ruiz"], "Ana Ruiz"]);
  assert.equal((await call("new@example.com", "GET", { query: { contractId: "aaaaaaaaaaaa" } })).code, 403);
  managers.read = async () => {
    throw new Error("down");
  };
  assert.equal((await call("new@example.com", "GET", { query: { contractId: "cccccccccccc" } })).code, 500);
  assert.equal((await call("boss@example.com", "GET", { query: { contractId: "cccccccccccc" } })).code, 200);
});

const RETURN = { odometerKm: 1500, fuel: 4, datetime: "2027-04-03T10:00", checklist: OK, staffName: "Typed Name" };
const back = (over = {}, acta = {}) => ({ body: { action: "sign", contractId: "cccccccccccc", kind: "checkout", acta: { ...RETURN, ...acta }, staffSignature: pngUrl, withoutGuest: true, emailGuest: false, ...over } });

/** A setup where the drafts are already saved, as the screen does before signing. */
async function drafted(managers = null) {
  const x = setup(managers);
  for (const [contractId, kind] of [["cccccccccccc", "checkout"], ["aaaaaaaaaaaa", "checkin"]])
    await x.call("boss@example.com", "POST", { body: { action: "save", contractId, kind, acta: { fuel: 4 } } });
  return x;
}

test("return without the guest: signed by us, nothing goes to the guest until asked", async () => {
  const { call, sent, actas } = await drafted();
  // a lost guest signature is not "without the guest"
  assert.equal((await call("partner@example.com", "POST", back({ withoutGuest: undefined }))).code, 400);
  const out = await call("partner@example.com", "POST", back());
  assert.equal(out.code, 200, JSON.stringify(out.body));
  assert.equal(out.body.acta.signatures.guest, null);
  assert.equal(out.body.acta.guestPresent, false);
  assert.equal(out.body.acta.guestEmailed, false);
  assert.equal(out.body.emailed, true);
  assert.deepEqual(sent.map((m) => m.to === "p@x.com"), [false]);
  assert.match(sent[0].html, /Подписи гостя нет/);
  assert.match(sent[0].html, /Гостю копию не отправляли/);
  const list = await call("boss@example.com", "GET", { query: { view: "summary" } });
  const row = list.body.actas.find((x) => x.kind === "checkout");
  assert.deepEqual([row.status, row.signedAt], ["signed", NOW]);
  const pdf = await call("partner@example.com", "GET", { query: { contractId: "cccccccccccc", kind: "checkout", pdf: "1" } });
  assert.match((await PDFDocument.load(pdf.body)).getTitle(), /DEVOLUCI/);
  if (process.env.ACTA_PDF_OUT) writeFileSync(`${process.env.ACTA_PDF_OUT}/checkout-alone.pdf`, pdf.body);
  assert.equal(await draws(pdf.body, "Sin firma"), true);
  assert.equal(await draws(pdf.body, "Acta sin firma del Arrendatario."), true);
  assert.equal(await draws(pdf.body, "El Arrendatario acepta"), false);

  // later, by the button
  await call("partner@example.com", "POST", { body: { action: "email", contractId: "cccccccccccc", kind: "checkout" } });
  assert.equal(sent.filter((m) => m.to === "p@x.com").length, 1);
  const seen = await call("partner@example.com", "GET", { query: { contractId: "cccccccccccc" } });
  assert.equal(seen.body.checkout.guestEmailed, true);
  assert.ok((await actas.get("cccccccccccc", "checkout")).acta.audit.some((a) => a.ev === "emailed_owner"));
});

test("return: the guest signs, or was there and did not sign; the pickup report always needs the guest", async () => {
  const a = await drafted();
  const both = await a.call("partner@example.com", "POST", back({ withoutGuest: undefined, guestSignature: pngUrl, emailGuest: true }, { guestPresent: false }));
  assert.equal(both.body.acta.guestPresent, true);
  const signedPdf = await a.call("partner@example.com", "GET", { query: { contractId: "cccccccccccc", kind: "checkout", pdf: "1" } });
  assert.equal(await draws(signedPdf.body, "El Arrendatario acepta"), true);
  assert.equal(a.sent.length, 2);
  // an admin tab opened before the choice existed: the guest still gets the copy
  const old = await drafted();
  await old.call("partner@example.com", "POST", back({ withoutGuest: undefined, guestSignature: pngUrl, emailGuest: undefined }));
  assert.equal(old.sent.filter((m) => m.to === "p@x.com").length, 1);
  const b = await drafted();
  assert.equal((await b.call("partner@example.com", "POST", back({}, { guestPresent: true }))).body.acta.guestPresent, true);
  const c = await drafted();
  const pickup = await c.call("boss@example.com", "POST", { body: { ...back().body, contractId: "aaaaaaaaaaaa", kind: "checkin" } });
  assert.equal(pickup.code, 400);
  assert.equal((await c.actas.get("aaaaaaaaaaaa", "checkin")).acta.status, "draft");
});

test("saved signature: everyone uses only their own, with their own name", async () => {
  const added = { read: async () => ({ managers: [{ email: "added@example.com", name: "Ana Ruiz", vehicleIds: ["alc-partner"] }] }) };
  const { call, contracts } = await drafted(added);
  const stored = back({ staffSignature: undefined, useStored: true });
  const opened = async (who) => (await call(who, "GET", { query: { contractId: "cccccccccccc" } })).body.storedSigner;
  await contracts.putOwnerSignature(PNG);
  await contracts.putStaffSignature("partner@example.com", PNG);
  assert.equal(await opened("boss@example.com"), "Ivakhnenko Sergii");
  assert.equal(await opened("partner@example.com"), ""); // no name known: typed
  assert.equal(await opened("added@example.com"), null);
  // the owner's and the colleague's signatures are not theirs to use
  assert.equal((await call("added@example.com", "POST", stored)).body.code, "signature_required");
  await contracts.putStaffSignature("Added@Example.com", PNG);
  const out = await call("added@example.com", "POST", stored);
  assert.equal(out.code, 200, JSON.stringify(out.body));
  assert.equal(out.body.acta.staffName, "Ana Ruiz");
});
