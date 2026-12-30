// Places, reviews and "checked today" marks added by guests on /mapa. Everything is hidden until
// the owner approves it. One file per guest (users/<userId>.json) and public.json with the
// approved entries only, rebuilt after every decision and deletion. No emails are stored here.
// Storage and time are injected so tests run without Blob.
import { randomBytes } from "node:crypto";
import { blobStore, list } from "./blob.js";
import { ContractError } from "./contracts.js";

const PREFIX = process.env.PLACES_UGC_BLOB_PREFIX || "campervlc-places-ugc/";
export const DAILY_LIMIT = 10;
/** How long a rejected entry is kept (privacy policy). */
const REJECTED_MONTHS = 12;
const DAY_MS = 24 * 3_600_000;
const LANGS = ["es", "en", "de", "it", "nl", "pl", "fr", "ru", "uk"];
const KINDS = ["area", "camping", "service", "day_parking"];
const USER_ID = /^[0-9a-f]{32}$/;
/** Spain with its islands, as two boxes: the peninsula with the Balearics, Ceuta and Melilla; the Canaries. */
const BOXES = [
  { lat: [35.15, 43.9], lon: [-9.4, 4.4] },
  { lat: [27.5, 29.5], lon: [-18.3, -13.3] },
];
const TLD = "com|net|org|info|biz|es|ru|ua|de|it|nl|fr|uk|eu|io|co|me|pt|cat|app|site|online|shop|xyz|top|club|camp|travel|be|ch|at|pl|by|kz|su|рф|укр|рус";
const DOMAIN = new RegExp(`[\\p{L}\\p{N}-]{2,}\\.(${TLD})(?![\\p{L}\\p{N}])`, "giu");

const fail = (code, status = 400) => new ContractError(code, code, status);
const bad = () => fail("bad_input");
const isConflict = (e) => /precondition|conflict|already exists/i.test(`${e?.name} ${e?.code} ${e?.constructor?.name} ${e?.message}`);

/** A link, a site address or an email. "bien.De noche" (a missing space) is not one. */
function hasLink(text) {
  const t = text.normalize("NFKC");
  if (/:\/\/|www\.|[^\s@]+@[^\s@]+\.[^\s@]+/i.test(t)) return true;
  return [...t.matchAll(DOMAIN)].some(([, tld]) => tld === tld.toLowerCase() || tld === tld.toUpperCase());
}

function textOf(value, max) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") throw bad();
  const t = value.trim();
  if (t.length > max) throw bad();
  if (hasLink(t)) throw fail("links_not_allowed");
  return t;
}

/** null / absent = "unknown". */
const oneOf = (value, allowed) => {
  if (value === undefined || value === null) return null;
  if (!allowed.includes(value)) throw bad();
  return value;
};
const flag = (v) => oneOf(v, [true, false]);
const priceOf = (v) => {
  if (v === undefined || v === null) return null;
  if (typeof v !== "number" || !(v >= 0 && v <= 1000)) throw bad();
  return Math.round(v * 100) / 100;
};

const CLEAN = {
  review(b) {
    if (!Number.isInteger(b.rating) || b.rating < 1 || b.rating > 5) throw bad();
    return { rating: b.rating, text: textOf(b.text, 1000) };
  },
  check: (b) => ({
    water: flag(b.water),
    grey: flag(b.grey),
    black: flag(b.black),
    overnight: flag(b.overnight),
    fee: oneOf(b.fee, ["free", "paid"]),
    price: priceOf(b.price),
  }),
  place(b) {
    const inside = BOXES.some((x) => b.lat >= x.lat[0] && b.lat <= x.lat[1] && b.lon >= x.lon[0] && b.lon <= x.lon[1]);
    if (typeof b.lat !== "number" || typeof b.lon !== "number" || !inside || !KINDS.includes(b.kind)) throw bad();
    const name = textOf(b.name, 80);
    if (!name) throw bad();
    return {
      lat: b.lat,
      lon: b.lon,
      kind: b.kind,
      name,
      town: textOf(b.town, 60),
      water: flag(b.water),
      grey: flag(b.grey),
      black: flag(b.black),
      electricity: flag(b.electricity),
      overnight: oneOf(b.overnight, ["yes", "no"]),
      fee: oneOf(b.fee, ["free", "paid"]),
      price: priceOf(b.price),
      text: textOf(b.text, 500),
    };
  },
};

/** Only the first word of the account name is ever shown. */
function firstName(name) {
  const word = String(name || "").trim().split(/\s+/)[0].slice(0, 40);
  return hasLink(word) || word.includes("@") ? "" : word;
}

const iso = (ms) => new Date(ms).toISOString();
/** An entry as it goes out: times as ISO strings. */
const shown = (i) => ({ ...i, createdAt: iso(i.createdAt), updatedAt: iso(i.updatedAt), moderatedAt: i.moderatedAt && iso(i.moderatedAt) });

/** public.json from the files of all guests. */
export function buildPublic(docs, nowMs) {
  const approved = docs
    .flatMap((d) => d.items)
    .filter((i) => i.status === "approved")
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const places = approved
    .filter((i) => i.kind === "place")
    // In the public file the place's own name is `placeName`, the guest's is `author`.
    .map(({ data: { name, ...data }, ...i }) => ({ id: i.placeId, ...data, placeName: name, lang: i.lang, author: i.name, date: iso(i.updatedAt) }));
  const guestIds = new Set(places.map((p) => p.id));
  const reviews = {};
  const checks = {};
  for (const i of approved) {
    // A guest place that is gone takes its reviews and checks with it.
    if (i.kind === "place" || (i.placeId.startsWith("g-") && !guestIds.has(i.placeId))) continue;
    if (i.kind === "review") (reviews[i.placeId] ||= []).push({ id: i.id, name: i.name, ...i.data, lang: i.lang, date: iso(i.updatedAt) });
    else checks[i.placeId] ||= { date: iso(i.updatedAt), name: i.name, ...i.data }; // the latest one
  }
  return { updatedAt: iso(nowMs), places, reviews, checks };
}

export function createPlacesUgc({ store, knownIds = new Set(), now = () => Date.now() }) {
  const emptyDoc = (userId) => ({ userId, sent: [], items: [] });
  const readDoc = async (userId) => (await store.getUser(userId))?.data || emptyDoc(userId);
  const checkUser = (userId) => {
    if (typeof userId !== "string" || !USER_ID.test(userId)) throw bad();
  };

  /** Read, change, write; a parallel write of the same guest file means: read again. */
  async function mutate(userId, change) {
    checkUser(userId);
    for (let attempt = 0; ; attempt += 1) {
      const found = await store.getUser(userId);
      const doc = found?.data || emptyDoc(userId);
      const result = change(doc);
      try {
        await store.saveUser(userId, doc, found?.etag);
        return { doc, result };
      } catch (err) {
        if (!isConflict(err) || attempt >= 4) throw err;
      }
    }
  }

  /** `saved`: the file just written, which a listing may not show yet. */
  async function rebuild(saved) {
    for (let attempt = 0; ; attempt += 1) {
      // The ETag is taken first: a rebuild that read older files can not land over a newer one.
      const current = await store.getPublic();
      const ids = new Set(await store.listUserIds());
      if (saved) ids.add(saved.userId);
      const docs = await Promise.all([...ids].map((id) => (id === saved?.userId ? saved : readDoc(id))));
      try {
        await store.savePublic(buildPublic(docs, now()), current?.etag);
        return;
      } catch (err) {
        if (!isConflict(err) || attempt >= 4) throw err;
      }
    }
  }

  const publicView = async () => (await store.getPublic())?.data || { updatedAt: null, places: [], reviews: {}, checks: {} };

  async function placeExists(placeId) {
    if (knownIds.has(placeId) || /^osm-[nwr]\d{1,20}$/.test(placeId)) return true;
    return placeId.startsWith("g-") && (await publicView()).places.some((p) => p.id === placeId);
  }

  const api = {
    publicView,

    /** Daily run: rejected entries go 12 months after the decision. Rejected ones are never public. */
    async purgeRejected() {
      const limit = new Date(now());
      limit.setUTCMonth(limit.getUTCMonth() - REJECTED_MONTHS);
      const expired = (i) => i.status === "rejected" && i.moderatedAt < limit.getTime();
      let purged = 0;
      let failed = 0;
      for (const userId of await store.listUserIds()) {
        // One broken guest file must not stop the others.
        try {
          if (!(await readDoc(userId)).items.some(expired)) continue;
          const { result } = await mutate(userId, (d) => {
            const before = d.items.length;
            d.items = d.items.filter((i) => !expired(i));
            return before - d.items.length;
          });
          purged += result;
        } catch (err) {
          failed += 1;
          console.error("places-ugc purge failed for one guest:", err?.message);
        }
      }
      return { purged, failed };
    },

    async mine(userId) {
      checkUser(userId);
      return [...(await readDoc(userId)).items].sort((a, b) => b.updatedAt - a.updatedAt).map(shown);
    },

    /** @param session { userId, name } @param kind "review" | "check" | "place" */
    async submit(session, kind, body) {
      if (!body || typeof body !== "object" || !LANGS.includes(body.lang)) throw bad();
      const data = CLEAN[kind](body);
      // A new id on every replacement: the owner can not approve a text they have not seen.
      const id = randomBytes(8).toString("hex");
      const placeId = kind === "place" ? `g-${id}` : body.placeId;
      if (kind !== "place" && (typeof placeId !== "string" || !(await placeExists(placeId)))) throw bad();
      let replaced = false;
      const { doc, result } = await mutate(session.userId, (d) => {
        const t = now();
        d.sent = d.sent.filter((s) => t - s < DAY_MS);
        if (d.sent.length >= DAILY_LIMIT) throw fail("too_many", 429);
        d.sent.push(t);
        const same = (i) => kind !== "place" && i.kind === kind && i.placeId === placeId;
        replaced = d.items.some((i) => same(i) && i.status === "approved");
        const item = { id, kind, placeId, status: "pending", createdAt: t, updatedAt: t, moderatedAt: null, lang: body.lang, name: firstName(session.name), data };
        d.items = [...d.items.filter((i) => !same(i)), item];
        return item;
      });
      if (replaced) await rebuild(doc);
      return shown(result);
    },

    /** The guest (or the owner) takes one entry away. Repeating it repairs a failed rebuild. */
    async remove(userId, id) {
      if (typeof id !== "string") throw bad();
      const { doc, result } = await mutate(userId, (d) => {
        const found = d.items.find((i) => i.id === id);
        d.items = d.items.filter((i) => i.id !== id);
        return found;
      });
      if (!result || result.status === "approved") await rebuild(doc);
    },

    /** All entries of a guest. The times of sending stay, so the daily limit is not reset. */
    async removeAll(userId) {
      const { doc } = await mutate(userId, (d) => void (d.items = []));
      await rebuild(doc);
    },

    /** For the admin: what waits (oldest first) and the 50 latest decisions. */
    async queue() {
      const docs = await Promise.all((await store.listUserIds()).map(readDoc));
      const rows = docs.flatMap((d) => d.items.map((i) => ({ userId: d.userId, ...i })));
      return {
        pending: rows.filter((r) => r.status === "pending").sort((a, b) => a.updatedAt - b.updatedAt).map(shown),
        decided: rows
          .filter((r) => r.status !== "pending")
          .sort((a, b) => b.moderatedAt - a.moderatedAt)
          .slice(0, 50)
          .map(shown),
      };
    },

    async decide(userId, id, decision) {
      if (typeof id !== "string" || !["approve", "reject", "delete"].includes(decision)) throw bad();
      const { doc, result } = await mutate(userId, (d) => {
        const item = d.items.find((i) => i.id === id);
        if (!item) throw fail("not_found", 404);
        if (decision === "delete") d.items = d.items.filter((i) => i !== item);
        else Object.assign(item, { status: decision === "approve" ? "approved" : "rejected", moderatedAt: now() });
        return decision === "delete" ? null : item;
      });
      await rebuild(doc);
      return result && { userId, ...shown(result) };
    },
  };

  // Anything that is not a refusal of ours is the storage failing.
  return Object.fromEntries(
    Object.entries(api).map(([name, fn]) => [
      name,
      async (...args) => {
        try {
          return await fn(...args);
        } catch (err) {
          if (err instanceof ContractError) throw err;
          console.error(`places-ugc ${name} failed:`, err?.message);
          throw fail("storage_unavailable", 503);
        }
      },
    ]),
  );
}

export function createUgcStore({ prefix = PREFIX, blob = blobStore, listBlobs = list } = {}) {
  const users = `${prefix}users/`;
  const save = (path, data, etag) => blob.put(path, data, etag ? { ifMatch: etag } : { allowOverwrite: false });
  return {
    getUser: (userId) => blob.readJson(`${users}${userId}.json`),
    saveUser: (userId, doc, etag) => save(`${users}${userId}.json`, doc, etag),
    async listUserIds() {
      const ids = [];
      let cursor;
      do {
        const page = await listBlobs({ prefix: users, cursor });
        ids.push(...page.blobs.map((b) => b.pathname.slice(users.length, -".json".length)));
        cursor = page.hasMore ? page.cursor : undefined;
      } while (cursor);
      return ids;
    },
    getPublic: () => blob.readJson(`${prefix}public.json`),
    savePublic: (doc, etag) => save(`${prefix}public.json`, doc, etag),
  };
}

/** In-memory version for tests, with the same ETag rules. */
export function createMemoryUgcStore() {
  const rows = new Map();
  let n = 0;
  const read = (name) => (rows.has(name) ? { data: JSON.parse(rows.get(name).json), etag: rows.get(name).etag } : null);
  const write = (name, data, etag) => {
    if ((rows.get(name)?.etag || null) !== (etag || null)) throw Object.assign(new Error("Precondition failed"), { code: "conflict" });
    rows.set(name, { json: JSON.stringify(data), etag: `u${(n += 1)}` });
  };
  return {
    getUser: async (id) => read(id),
    saveUser: async (id, doc, etag) => write(id, doc, etag),
    listUserIds: async () => [...rows.keys()].filter((k) => k !== "public"),
    getPublic: async () => read("public"),
    savePublic: async (doc, etag) => write("public", doc, etag),
    sentCount: (id) => read(id)?.data.sent.length || 0,
  };
}
