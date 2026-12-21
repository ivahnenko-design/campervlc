// Dates a camper is taken outside the site: a rental agreed directly by its manager, service,
// the owner's own trip. Entered in /gestor, kept apart from bookings on purpose: a block has no
// payment, so emails, refunds and review requests must never see it. One JSON file per block.
import { randomBytes } from "node:crypto";
import { del } from "@vercel/blob";
import { blobStore, list } from "./blob.js";
import { occupiedDays } from "../../shared/booking-changes.js";
import { getVehicle, vehicleOf } from "../../shared/vehicles.js";

export const BLOCKS_PREFIX = process.env.BLOCKS_BLOB_PREFIX || "campervlc-blocks/";
const BLOCK_ID = /^[0-9a-f]{16}$/;
const MAX_DAYS = 190;

export class BlockError extends Error {
  constructor(code, status = 400) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

const isDay = (v) => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};

/** Checked block from the form; both days are included. Throws BlockError. */
export function newBlock({ vehicleId, startDate, endDate, note }, { now, by = null }) {
  if (!getVehicle(vehicleId)) throw new BlockError("vehicle_invalid");
  if (!isDay(startDate) || !isDay(endDate) || endDate < startDate) throw new BlockError("dates_invalid");
  const today = new Date(now).toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
  if (endDate < today) throw new BlockError("dates_past");
  if (occupiedDays(startDate, endDate).length > MAX_DAYS) throw new BlockError("dates_too_long");
  return {
    id: randomBytes(8).toString("hex"),
    vehicleId,
    startDate,
    endDate,
    note: String(note || "").replace(/\s+/g, " ").trim().slice(0, 80),
    createdAt: now,
    by,
  };
}

/** Days of these blocks for one camper. */
export function blockedDays(blocks, vehicleId) {
  const days = new Set();
  for (const b of blocks) {
    if (vehicleOf(b) !== vehicleId) continue;
    for (const day of occupiedDays(b.startDate, b.endDate)) days.add(day);
  }
  return days;
}

export function createBlockStore({ prefix = BLOCKS_PREFIX } = {}) {
  const pathFor = (id) => `${prefix}${id}.json`;
  return {
    /** Every block. A read error is thrown: a missing block would mean a double booking. */
    async list() {
      const paths = [];
      let cursor;
      do {
        const page = await list({ prefix, cursor });
        for (const b of page.blobs) paths.push(b.pathname);
        cursor = page.hasMore ? page.cursor : undefined;
      } while (cursor);
      return (await Promise.all(paths.map((p) => blobStore.readJson(p)))).filter(Boolean).map((r) => r.data);
    },
    async get(id) {
      return BLOCK_ID.test(String(id || "")) ? (await blobStore.readJson(pathFor(id)))?.data || null : null;
    },
    async save(block) {
      await blobStore.put(pathFor(block.id), block, { allowOverwrite: false });
    },
    async remove(id) {
      const { blobs } = await list({ prefix: pathFor(id) });
      if (blobs.length) await del(blobs.map((b) => b.url));
    },
  };
}

export function createMemoryBlockStore(initial = []) {
  const rows = new Map(initial.map((b) => [b.id, b]));
  return {
    list: async () => [...rows.values()],
    get: async (id) => rows.get(id) || null,
    save: async (b) => void rows.set(b.id, b),
    remove: async (id) => void rows.delete(id),
  };
}
