// Offline copy of /mapa, registered by that page with scope "/mapa" (src/lib/mapa-offline.ts).
// It never touches /api or anything but GET. The page: network first. Files of the build and
// the OpenStreetMap places: cache, refreshed in the background. Map tiles: what was looked at.
const VERSION = new URL(self.location.href).searchParams.get("v") || "1";
const SHELL = `mapa-shell-${VERSION}`; // the page and the build's files; new with each build
const DATA = "mapa-data-v1";
const TILES = "mapa-tiles-v1";
const TILE_HOST = "tiles.openfreemap.org";
const TILE_LIMIT = 1500;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      try {
        for (const name of await caches.keys())
          if (name.startsWith("mapa-") && ![SHELL, DATA, TILES].includes(name))
            await caches.delete(name);
      } catch {
        // storage closed: nothing to clean
      }
      await self.clients.claim();
    })(),
  );
});

/** Which cache a request belongs to; null = not ours, leave it to the browser. */
function bucket(url) {
  if (url.protocol === "https:" && url.hostname === TILE_HOST) return TILES;
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return null;
  if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/fonts/")) return SHELL;
  if (url.pathname === "/data/osm-places-es.json") return DATA;
  return null;
}
const isPage = (url) =>
  url.origin === self.location.origin && (url.pathname === "/mapa" || url.pathname === "/mapa/");

// Every touch of the storage may throw: then the request simply goes to the network.
const lookup = async (name, key) => {
  try {
    return await (await caches.open(name)).match(key);
  } catch {
    return undefined;
  }
};
let puts = 0;
const store = async (name, key, response) => {
  // Tiles come from another origin with CORS, so their status is readable too.
  if (!response.ok || response.redirected) return;
  try {
    const cache = await caches.open(name);
    await cache.put(key, response);
    if (name === TILES && ++puts % 50 === 0) await trim(cache);
  } catch {
    // full or closed storage
  }
};
/** Oldest first: keys come in the order they were added. */
async function trim(cache) {
  const keys = await cache.keys();
  for (const key of keys.slice(0, Math.max(0, keys.length - TILE_LIMIT))) await cache.delete(key);
}

async function fetchAndStore(name, request) {
  const response = await fetch(request);
  await store(name, request, response.clone());
  return response;
}

/** The page: fresh when there is a network, the last copy when there is none. */
async function page(request) {
  const url = new URL(request.url);
  try {
    const response = await fetch(request);
    await store(SHELL, request.url, response.clone());
    return response;
  } catch (error) {
    const lang = url.searchParams.get("lang");
    const copy =
      (await lookup(SHELL, request.url)) ??
      // The filters are in the address and applied by the page itself.
      (await lookup(SHELL, `${url.origin}/mapa${lang ? `?lang=${lang}` : ""}`));
    if (copy) return copy;
    try {
      const any = await (
        await caches.open(SHELL)
      ).match(`${url.origin}/mapa`, {
        ignoreSearch: true,
      });
      if (any) return any;
    } catch {
      // no storage
    }
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (request.mode === "navigate") {
    if (isPage(url)) event.respondWith(page(request));
    return;
  }
  const name = bucket(url);
  if (!name) return;
  // The style and tile index name the current tiles: fresh when possible.
  const fresh = name === TILES && !/\.(pbf|png|jpg|webp)$/.test(url.pathname);
  event.respondWith(
    (async () => {
      if (fresh) {
        try {
          return await fetchAndStore(name, request);
        } catch (error) {
          const copy = await lookup(name, request);
          if (copy) return copy;
          throw error;
        }
      }
      const copy = await lookup(name, request);
      if (!copy) return fetchAndStore(name, request);
      // Tiles do not change under the same address.
      if (name !== TILES) event.waitUntil(fetchAndStore(name, request).catch(() => {}));
      return copy;
    })(),
  );
});

/** What the page loaded before the worker could see it. */
self.addEventListener("message", (event) => {
  if (event.data?.type !== "warm" || !Array.isArray(event.data.urls)) return;
  event.waitUntil(
    (async () => {
      for (const raw of event.data.urls) {
        try {
          const url = new URL(raw, self.location.origin);
          const name = isPage(url) ? SHELL : bucket(url);
          if (!name || (await lookup(name, url.href))) continue;
          await store(name, url.href, await fetch(url.href));
        } catch {
          // one file less offline
        }
      }
    })(),
  );
});
