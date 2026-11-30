// Vercel Blob wrapper that works with both public and private stores. A store's
// access mode is fixed when it is created and the SDK rejects the wrong one
// ("Cannot use public access on a private store"), so we start with the mode
// from BLOB_ACCESS (default: private) and flip once if the store says otherwise.
import * as sdk from "@vercel/blob";

const other = (a) => (a === "private" ? "public" : "private");
const isAccessMismatch = (e) => /access on an? (private|public) store|store is configured with/i.test(e?.message || "");

/** W/"abc" -> "abc" (the form put({ ifMatch }) compares). */
export const strongEtag = (etag) => (typeof etag === "string" ? etag.replace(/^W\//, "") : etag);

export function createBlobAccess(blob, initial = "private") {
  let access = initial === "public" ? "public" : "private";

  async function withAccess(fn) {
    try {
      return await fn(access);
    } catch (err) {
      if (!isAccessMismatch(err)) throw err;
      access = other(access);
      return fn(access);
    }
  }

  return {
    get access() {
      return access;
    },
    // Overwrites by default; with `ifMatch` the write only lands if the ETag still
    // matches, with `allowOverwrite: false` only if the blob does not exist yet.
    put(pathname, data, options = {}) {
      const opts = { contentType: "application/json", addRandomSuffix: false, ...options };
      if (!opts.ifMatch && opts.allowOverwrite === undefined) opts.allowOverwrite = true;
      return withAccess((a) =>
        blob.put(pathname, typeof data === "string" ? data : JSON.stringify(data), { ...opts, access: a }),
      );
    },
    // Binary body (PDF) as-is, no JSON encoding.
    putRaw(pathname, body, options = {}) {
      return withAccess((a) =>
        blob.put(pathname, body, { addRandomSuffix: false, allowOverwrite: true, ...options, access: a }),
      );
    },
    /** Buffer of the blob, or null when it is missing. */
    async readBuffer(pathname) {
      const res = await withAccess((a) => blob.get(pathname, { access: a, useCache: false }));
      if (!res || res.statusCode !== 200) return null;
      return Buffer.from(await new Response(res.stream).arrayBuffer());
    },
    /** { data, etag } parsed from JSON, or null when the blob is missing. */
    async readJson(pathname) {
      // Public store: get() ignores useCache and the CDN may serve the previous version for up
      // to a minute after an overwrite, so an ETag-guarded save right after a write fails.
      // head() is fresh metadata; the content is fetched with a unique query (no cached copy).
      if (access === "public" && typeof blob.head === "function") {
        let h;
        try {
          h = await blob.head(pathname);
        } catch (err) {
          if (/not.?found/i.test(`${err?.name} ${err?.message}`)) return null;
          throw err;
        }
        const res = await fetch(`${h.url}${h.url.includes("?") ? "&" : "?"}fresh=${Date.now()}`, { cache: "no-store" });
        if (res.status === 404) return null;
        if (!res.ok) throw new Error(`Blob read failed: ${res.status}`);
        return { data: JSON.parse(await res.text()), etag: strongEtag(h.etag) };
      }
      const res = await withAccess((a) => blob.get(pathname, { access: a, useCache: false }));
      if (!res || res.statusCode !== 200) return null;
      const text = await new Response(res.stream).text();
      // Reads may come back with a weak ETag (W/"…", compressed transfer) while put({ ifMatch })
      // compares the strong one: without stripping, every ETag-guarded save failed with
      // "Precondition failed" (found 2026-11-30 in a live pickup test).
      return { data: JSON.parse(text), etag: strongEtag(res.blob.etag) };
    },
  };
}

export const blobStore = createBlobAccess(sdk, process.env.BLOB_ACCESS || "private");
export const { list, head } = sdk;

/** Deletes every blob under each prefix; returns how many were removed. */
export async function removeByPrefix(prefixes) {
  let n = 0;
  for (const prefix of prefixes) {
    let cursor;
    do {
      const page = await sdk.list({ prefix, cursor });
      const urls = page.blobs.map((b) => b.url);
      if (urls.length) await sdk.del(urls);
      n += urls.length;
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
  }
  return n;
}
