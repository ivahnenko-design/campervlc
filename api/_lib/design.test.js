// The look of the site: who may switch it, what guests get, and what happens when storage fails.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { SESSION_COOKIE, newSession, sealValue } from "./auth.js";
import { createMemoryContractStore } from "./contracts.js";
import { createContractHandlers } from "./contract-handlers.js";
import { createDesignReader, createMemoryDesignStore } from "./design.js";
import { DESIGNS, isDesign, keepsDefault } from "../../shared/site-design.js";
import { storageReady } from "../../shared/storage-ready.js";

const SECRET = "session-secret";
const as = (email) => ({
  cookie: `${SESSION_COOKIE}=${encodeURIComponent(sealValue(newSession({ id: "u".repeat(32), email, name: "" }, 1_000), SECRET))}`,
  "content-type": "application/json",
});
const BOSS = as("boss@example.com");
const PARTNER = as("partner@example.com");
const NOBODY = { "content-type": "application/json" };

function setup({ design = createMemoryDesignStore() } = {}) {
  const h = createContractHandlers({
    store: createMemoryContractStore([]),
    provider: { name: "own", invite: async () => {} },
    loadBasePdf: async () => new Uint8Array(),
    adminToken: "tok",
    sessionSecret: SECRET,
    env: { ADMIN_EMAILS: "boss@example.com", MANAGER_EMAILS: "partner@example.com:alc-partner" },
    secret: "otp",
    now: () => 2_000,
    design,
  });
  const call = async (headers, method, query, body) => {
    const r = { code: 0, body: null };
    r.status = (c) => ((r.code = c), r);
    r.json = r.send = (b) => ((r.body = b), r);
    r.end = () => r;
    r.setHeader = () => {};
    await h.admin({ method, headers, query, body }, r);
    return r;
  };
  return {
    design,
    view: (headers = BOSS) => call(headers, "GET", { view: "design" }),
    set: (body, headers = BOSS) => call(headers, "POST", {}, { action: "design_set", ...body }),
  };
}

test("design: only the owner sees and switches it", async () => {
  const { view, set, design } = setup();
  assert.equal((await view(PARTNER)).code, 403);
  assert.equal((await view(NOBODY)).code, 401);
  assert.equal((await set({ design: "dia", etag: null }, PARTNER)).code, 403);
  assert.equal((await set({ design: "dia", etag: null }, NOBODY)).code, 401);
  assert.equal((await design.read()).etag, null);
});

test("design: nothing saved = the site as it was; every look can be put on and taken off", async () => {
  const { view, set, design } = setup();
  let r = await view();
  assert.deepEqual(r.body, { design: "actual", changedAt: null, etag: null });
  for (const next of [...DESIGNS.slice(1), "actual"]) {
    r = await set({ design: next, etag: r.body.etag });
    assert.equal(r.code, 200);
    assert.equal(r.body.design, next);
    assert.equal(await createDesignReader({ store: design })(), next);
  }
  assert.equal(r.body.changedAt, new Date(2_000).toISOString());
});

test("design: an unknown look and an old window are refused, nothing is saved", async () => {
  const { view, set } = setup();
  for (const bad of ["rosa", "", null, undefined, ["dia"], "__proto__"]) {
    const r = await set({ design: bad, etag: null });
    assert.equal(r.code, 400);
    assert.equal(r.body.code, "bad_design");
  }
  await set({ design: "noche", etag: null });
  const late = await set({ design: "dia", etag: null });
  assert.equal(late.code, 409);
  assert.equal(late.body.code, "changed");
  assert.equal((await view()).body.design, "noche");
});

test("design: guests keep the last known look when storage fails or is slow, a minute at most between reads", async () => {
  let at = 0;
  let reads = 0;
  let answer = async () => ({ record: { design: "dia" }, etag: "1" });
  const read = createDesignReader({
    store: { read: () => ((reads += 1), answer()) },
    waitMs: 20,
    now: () => at,
  });
  assert.equal(await read(), "dia");
  answer = async () => ({ record: { design: "carretera" }, etag: "2" });
  at = 59_000;
  assert.equal(await read(), "dia");
  at = 61_000;
  assert.equal(await read(), "carretera");
  answer = async () => {
    throw new Error("down");
  };
  at = 130_000;
  assert.equal(await read(), "carretera");
  assert.equal(await read(), "carretera");
  assert.equal(reads, 3); // left alone after the failure
  answer = () => new Promise(() => {});
  at = 146_000;
  assert.equal(await read(), "carretera");
  assert.equal(reads, 4);
});

test("design: a cold start without storage and a spoiled record show the site as it was", async () => {
  const down = createDesignReader({
    store: { read: async () => Promise.reject(new Error("down")) },
  });
  assert.equal(await down(), "actual");
  const spoiled = createDesignReader({
    store: { read: async () => ({ record: { design: "<script>" }, etag: "1" }) },
  });
  assert.equal(await spoiled(), "actual");
});

test("design: the admin, the manager's page and the contract never change their look", () => {
  for (const path of ["/admin/contratos", "/gestor", "/sign/abc"])
    assert.equal(keepsDefault(path), true, path);
  for (const path of ["/", "/rutas", "/guias/sign", "/manage-booking", "/signature"])
    assert.equal(keepsDefault(path), false, path);
  assert.equal(isDesign("dia"), true);
  assert.equal(isDesign("toString"), false);
});

// 28.12.2026: the owner switched the look on, guests kept seeing the old one. The pages
// waited for a token that Vercel does not have, so they never opened the storage.
test("storage: pages open it on Vercel, where only the store id is set", () => {
  assert.equal(storageReady({ BLOB_STORE_ID: "store_x" }), true);
  assert.equal(storageReady({ BLOB_READ_WRITE_TOKEN: "t" }), true);
  assert.equal(storageReady({}), false);
  const lib = new URL("../../src/lib/", import.meta.url);
  const own = readdirSync(lib).filter((f) =>
    /BLOB_(READ_WRITE_TOKEN|STORE_ID)/.test(readFileSync(new URL(f, lib), "utf8")),
  );
  assert.deepEqual(own, [], "ask storageReady() instead");
});
