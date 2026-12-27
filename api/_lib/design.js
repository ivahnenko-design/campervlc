// Which look the public site wears. The owner picks it in the admin («Дизайн»); nothing
// saved, a spoiled record or silent storage = the site as it always was.
import { DEFAULT_DESIGN, isDesign } from "../../shared/site-design.js";
import { blobStore } from "./blob.js";
import { ContractError } from "./contracts.js";

const PATH =
  process.env.DESIGN_BLOB_PATH ||
  (process.env.VERCEL_ENV === "preview"
    ? "campervlc-design-preview/site.json"
    : "campervlc-design/site.json");
const isConflict = (err) =>
  /precondition|already exists|conflict/i.test(
    `${err?.name} ${err?.code} ${err?.constructor?.name} ${err?.message}`,
  );

export function createDesignStore({ path = PATH, blob = blobStore } = {}) {
  return {
    async read() {
      const r = await blob.readJson(path);
      return { record: r?.data || {}, etag: r?.etag || null };
    },
    /** Lands only if nobody saved since that read. */
    write: (record, etag) =>
      blob.put(path, record, etag ? { ifMatch: etag } : { allowOverwrite: false }),
  };
}

export function createMemoryDesignStore() {
  let json = "{}";
  let etag = null;
  let n = 0;
  return {
    read: async () => ({ record: JSON.parse(json), etag }),
    write: async (record, seen) => {
      if ((seen || null) !== etag)
        throw Object.assign(new Error("Precondition failed"), { code: "conflict" });
      json = JSON.stringify(record);
      etag = `d${(n += 1)}`;
    },
  };
}

const designOf = (record) => (isDesign(record?.design) ? record.design : DEFAULT_DESIGN);

export async function designView(store) {
  const { record, etag } = await store.read();
  return { design: designOf(record), changedAt: record.changedAt || null, etag };
}

/** `etag` is the version the owner was looking at. */
export async function changeDesign(store, { design, etag }, { nowMs, by }) {
  if (!isDesign(design)) throw new ContractError("bad_design", "Unknown design");
  const seen = await store.read();
  if ((etag || null) !== seen.etag)
    throw new ContractError("changed", "Saved elsewhere meanwhile", 409);
  try {
    await store.write(
      { design, previous: designOf(seen.record), changedAt: new Date(nowMs).toISOString(), by },
      seen.etag,
    );
  } catch (err) {
    if (isConflict(err)) throw new ContractError("changed", "Saved elsewhere meanwhile", 409);
    throw err;
  }
  return designView(store);
}

const FRESH_MS = 60_000;
const WAIT_MS = 1200;
/** After a failure the storage is left alone for a while, or every guest would wait for it. */
const RETRY_MS = 15_000;

/** The look for every page. Kept for a minute; slow storage never holds the page. */
export function createDesignReader({
  store = createDesignStore(),
  waitMs = WAIT_MS,
  now = Date.now,
} = {}) {
  let last = DEFAULT_DESIGN;
  let at = -Infinity;
  return async function current() {
    if (now() - at < FRESH_MS) return last;
    let timer;
    try {
      const { record } = await Promise.race([
        store.read(),
        new Promise(
          (_, no) => (timer = setTimeout(() => no(new Error("storage is slow")), waitMs)),
        ),
      ]);
      last = designOf(record);
      at = now();
    } catch (err) {
      console.error("site design not read -", err.message);
      at = now() - FRESH_MS + RETRY_MS;
    } finally {
      clearTimeout(timer);
    }
    return last;
  };
}
