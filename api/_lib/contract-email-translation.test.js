import { test } from "node:test";
import { translationPdfPath } from "../../shared/contract-fill-v9.js";
import assert from "node:assert/strict";
import { sendSignedEmails } from "./contract-email.js";

function capture() {
  const sent = [];
  globalThis.fetch = async (url, init) => {
    sent.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ id: "x" }), { status: 200 });
  };
  return sent;
}
const base = {
  id: "c1",
  number: "N1",
  email: "g@x.com",
  guestName: "G",
  startDate: "2026-12-10",
  endDate: "2026-12-12",
  vehicleId: "vlc-yearling",
};

test("signed email: ru guest gets the informative translation, owner does not", async () => {
  process.env.RESEND_API_KEY = "k";
  const sent = capture();
  await sendSignedEmails({ ...base, language: "ru" }, new Uint8Array([1]), {
    loadTranslation: async () => new Uint8Array([2]),
  });
  const guest = sent.find((m) => [].concat(m.to).includes("g@x.com"));
  assert.deepEqual(
    guest.attachments.map((a) => a.filename),
    ["contrato-alquiler-N1.pdf", "traduccion-informativa-ru.pdf"],
  );
  assert.match(guest.html, /информационный перевод/);
  for (const m of sent.filter((m) => m !== guest)) assert.equal(m.attachments.length, 1);
});

test("signed email: es/en guests and a failed fetch get only the contract", async () => {
  process.env.RESEND_API_KEY = "k";
  for (const [language, loader] of [
    ["es", undefined],
    ["en", undefined],
    [
      "de",
      async () => {
        throw new Error("down");
      },
    ],
  ]) {
    const sent = capture();
    await sendSignedEmails(
      { ...base, language },
      new Uint8Array([1]),
      loader ? { loadTranslation: loader } : {},
    );
    const guest = sent.find((m) => [].concat(m.to).includes("g@x.com"));
    assert.equal(guest.attachments.length, 1, language);
  }
});

test("signed email: the translation of the contract's own version (v10: 60-minute grace)", async () => {
  process.env.RESEND_API_KEY = "k";
  const asked = [];
  capture();
  await sendSignedEmails({ ...base, language: "ru", version: "2026-12-v10" }, new Uint8Array([1]), {
    loadTranslation: async (lang, version, vehicleId) => (asked.push([lang, version, vehicleId]), new Uint8Array([2])),
  });
  assert.deepEqual(asked, [["ru", "2026-12-v10", base.vehicleId || "vlc-yearling"]]);
  assert.equal(translationPdfPath("2026-12-v10", "ru"), "/contracts/v10/traduccion-ru.pdf");
  assert.equal(translationPdfPath("2026-12-v9", "ru"), "/contracts/v9/traduccion-ru.pdf");
  assert.equal(translationPdfPath("2026-11-v8", "ru"), "/contracts/v8/traduccion-ru.pdf");
  assert.equal(translationPdfPath(undefined, "de"), "/contracts/v8/traduccion-de.pdf");
});

test("every translation file a contract can point to exists (v8, v9, v10 x ru/uk/de/it/nl; v10 also pl/fr)", async () => {
  const { existsSync } = await import("node:fs");
  const root = new URL("../../public", import.meta.url).pathname;
  for (const version of ["2026-11-v8", "2026-12-v9", "2026-12-v10"])
    for (const lang of ["ru", "uk", "de", "it", "nl", ...(version === "2026-12-v10" ? ["pl", "fr"] : [])]) assert.ok(existsSync(root + translationPdfPath(version, lang)), `${version} ${lang}`);
});
