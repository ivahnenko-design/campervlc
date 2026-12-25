// Offline copy of /mapa, registered by that page with scope "/mapa" (src/lib/mapa-offline.ts).
// It never touches /api or anything but GET. The page: network first. Files of the build and
// the OpenStreetMap places: cache, refreshed in the background. Map tiles: what was looked at.
const VERSION = new URL(self.location.href).searchParams.get("v") || "1";
const SHELL = `mapa-shell-${VERSION}`; // the page and the build's files; new with each build
const DATA = "mapa-data-v1";
const TILES = "mapa-tiles-v1";
const TILE_HOST = "tiles.openfreemap.org";
// The oldest entries beyond these go. One visit needs about 55 files of the build.
const LIMITS = { [TILES]: 600, [SHELL]: 120 };
const TRIM_EVERY = 20;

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
      await trim(SHELL);
      await trim(TILES);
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
const puts = {};
const store = async (name, key, response) => {
  // Tiles come from another origin with CORS, so their status is readable too.
  if (!response.ok || response.redirected) return;
  try {
    const cache = await caches.open(name);
    await cache.put(key, response);
    // The first write of this worker's life too: the browser stops and restarts workers,
    // so a count in memory alone might never reach the next trim.
    puts[name] = (puts[name] ?? 0) + 1;
    if (puts[name] % TRIM_EVERY === 1) await trim(name);
  } catch {
    // full or closed storage
  }
};
/** Oldest first: keys come in the order they were written. The page itself always stays. */
async function trim(name) {
  if (!LIMITS[name]) return;
  try {
    const cache = await caches.open(name);
    const keys = await cache.keys();
    const spare = keys.filter((key) => !isPage(new URL(key.url)));
    for (const key of spare.slice(0, Math.max(0, keys.length - LIMITS[name])))
      await cache.delete(key);
  } catch {
    // storage closed
  }
}

async function fetchAndStore(name, request) {
  const response = await fetch(request);
  await store(name, request, response.clone());
  return response;
}

/** One copy of the page per language: the filters are in the address, the page applies them. */
function pageKey(url) {
  const lang = url.searchParams.get("lang");
  return `${url.origin}/mapa${lang ? `?lang=${encodeURIComponent(lang)}` : ""}`;
}

/** The page: fresh when there is a network, the last copy when there is none. */
async function page(request) {
  const url = new URL(request.url);
  try {
    const response = await fetch(request);
    await store(SHELL, pageKey(url), response.clone());
    return response;
  } catch (error) {
    const copy = await lookup(SHELL, pageKey(url));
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
          const key = isPage(url) ? pageKey(url) : url.href;
          if (!name || (await lookup(name, key))) continue;
          await store(name, key, await fetch(url.href));
        } catch {
          // one file less offline
        }
      }
    })(),
  );
});
