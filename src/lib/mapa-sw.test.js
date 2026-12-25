import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

// public/sw-mapa.js runs here against a cache kept in memory: put moves a key to the end,
// keys() lists oldest first, as the Cache API does.
function worker(version = "a") {
  const stores = new Map();
  const handlers = {};
  const open = async (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const map = stores.get(name);
    const url = (k) => (typeof k === "string" ? k : k.url);
    return {
      match: async (k) => map.get(url(k))?.clone(),
      put: async (k, r) => void (map.delete(url(k)), map.set(url(k), r)),
      delete: async (k) => map.delete(url(k)),
      keys: async () => [...map.keys()].map((u) => ({ url: u })),
    };
  };
  const env = { offline: false };
  vm.runInNewContext(readFileSync(new URL("../../public/sw-mapa.js", import.meta.url), "utf8"), {
    URL,
    Response,
    caches: { open, keys: async () => [...stores.keys()], delete: async (n) => stores.delete(n) },
    fetch: async (request) => {
      if (env.offline) throw new TypeError("offline");
      return new Response(typeof request === "string" ? request : request.url);
    },
    self: {
      location: new URL(`https://x.test/sw-mapa.js?v=${version}`),
      addEventListener: (type, fn) => (handlers[type] = fn),
      skipWaiting() {},
      clients: { claim: async () => {} },
    },
  });
  const run = async (type, event) => {
    const waits = [];
    let answer;
    handlers[type]({ ...event, waitUntil: (p) => waits.push(p), respondWith: (p) => (answer = p) });
    const response = await answer;
    await Promise.all(waits);
    return response;
  };
  const get = (url, mode = "cors") => run("fetch", { request: { url, mode, method: "GET" } });
  const keys = (name) => [...(stores.get(name)?.keys() ?? [])];
  return { env, stores, run, get, keys, open };
}
const tile = (i) => `https://tiles.openfreemap.org/t/${i}.pbf`;

test("at most 600 tiles, the oldest go first; a restarted worker trims what it finds", async () => {
  const w = worker();
  const cache = await w.open("mapa-tiles-v1");
  for (let i = 0; i < 700; i++) await cache.put(tile(i), new Response("t"));
  await w.run("activate", {});
  assert.equal(w.keys("mapa-tiles-v1").length, 600);
  assert.equal(w.keys("mapa-tiles-v1")[0], tile(100));
  for (let i = 700; i < 761; i++) await w.get(tile(i));
  assert.ok(w.keys("mapa-tiles-v1").length <= 620);
  assert.ok(!w.keys("mapa-tiles-v1").includes(tile(100)));
});

test("the page is kept once per language, whatever the filters", async () => {
  const w = worker();
  for (const q of ["", "?f=water", "?q=denia&o=1", "?place=x"]) await w.get(`https://x.test/mapa${q}`, "navigate");
  await w.get("https://x.test/mapa?lang=ru&f=grey", "navigate");
  assert.deepEqual(w.keys("mapa-shell-a"), ["https://x.test/mapa", "https://x.test/mapa?lang=ru"]);
  w.env.offline = true;
  const copy = await w.get("https://x.test/mapa?f=black&lang=ru", "navigate");
  assert.match(await copy.text(), /lang=ru/);
});

test("the build's files are limited; the page itself is never pushed out", async () => {
  const w = worker();
  await w.get("https://x.test/mapa", "navigate");
  for (let i = 0; i < 300; i++) await w.get(`https://x.test/assets/${i}.js`);
  const keys = w.keys("mapa-shell-a");
  assert.ok(keys.length <= 140, `${keys.length}`);
  assert.ok(keys.includes("https://x.test/mapa"));
  assert.ok(keys.includes("https://x.test/assets/299.js"));
  assert.ok(!keys.includes("https://x.test/assets/0.js"));
});
