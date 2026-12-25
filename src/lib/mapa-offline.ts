// Registers public/sw-mapa.js (scope /mapa only) and tells it what this page has already
// loaded: on a first visit, and after coming here from another page of the site, those
// requests went past the worker. Without service workers or storage nothing happens.

// What the map asked for. Its own worker downloads tiles, so the page cannot see them in the
// performance timeline and the service worker may not see them either.
const wanted = new Set<string>();
let flush: (() => void) | null = null;
let timer = 0;

/** Keep this address for offline use: sent a few seconds later, after the map has it. */
export function remember(url: string) {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator) || wanted.size > 3000) return;
  wanted.add(url);
  window.clearTimeout(timer);
  timer = window.setTimeout(() => flush?.(), 3000);
}

/**
 * The map's web worker lies outside the scope "/mapa". Started from a blob it belongs to the
 * page's service worker and works offline; a page without one gets the ordinary address.
 */
export function mapWorkerUrl(url: string): string {
  const full = new URL(url, window.location.href).href;
  remember(full);
  if (!navigator.serviceWorker?.controller) return url;
  const code = `import ${JSON.stringify(full)};`;
  return URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
}

/**
 * For a rollback of the offline mode: call this on /mapa instead of keepOffline(), so that
 * visitors who already have the service worker lose it and its caches. Unused until then.
 */
export async function unregisterMapaOffline(): Promise<void> {
  try {
    for (const reg of (await navigator.serviceWorker?.getRegistrations()) ?? [])
      if (new URL(reg.scope).pathname === "/mapa") await reg.unregister();
    for (const name of await caches.keys()) if (name.startsWith("mapa-")) await caches.delete(name);
  } catch {
    // no service workers or closed storage: there is nothing to remove
  }
}

export function keepOffline(lang: string): () => void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return () => {};
  let dead = false;
  let observer: PerformanceObserver | undefined;
  void (async () => {
    try {
      // A new build gives this file a new name, so the worker's page cache starts afresh.
      const version = new URL(import.meta.url).pathname.split("/").pop() ?? "";
      const reg = await navigator.serviceWorker.register(
        `/sw-mapa.js?v=${encodeURIComponent(version)}`,
        { scope: "/mapa" },
      );
      const worker = reg.installing ?? reg.waiting ?? reg.active;
      if (!worker) return;
      await new Promise<void>((done) => {
        const check = () => worker.state === "activated" && done();
        worker.addEventListener("statechange", check);
        check();
      });
      if (dead) return;
      const send = (urls: string[]) => worker.postMessage({ type: "warm", urls });
      send([lang === "es" ? "/mapa" : `/mapa?lang=${lang}`]);
      flush = () => {
        send([...wanted]);
        wanted.clear();
      };
      flush();
      observer = new PerformanceObserver((list) => send(list.getEntries().map((e) => e.name)));
      observer.observe({ type: "resource", buffered: true });
    } catch {
      // Private mode, blocked storage, an old browser: the page stays an ordinary page.
    }
  })();
  return () => {
    dead = true;
    flush = null;
    observer?.disconnect();
  };
}
