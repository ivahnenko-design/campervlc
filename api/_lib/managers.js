// Managers added by the owner in the admin ("Доступ к админке"), next to those in the
// MANAGER_EMAILS variable. One JSON file: { managers: [{ email, name, vehicleIds, at, by }] }.
// The role is looked up on every request, so removing somebody takes effect at once.
import { blobStore } from "./blob.js";
import { getVehicle } from "../../shared/vehicles.js";
import { isEmail, normEmail, sessionFromRequest } from "./auth.js";
import { adminAccess, resolveStaff, staffConfig } from "./staff.js";

const PATH = process.env.STAFF_BLOB_PATH || "campervlc-staff/managers.json";
const MAX = 30;

export class ManagerError extends Error {
  constructor(code, status = 400) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

const isConflict = (err) => /precondition|already exists|conflict/i.test(`${err?.name} ${err?.code} ${err?.message}`);

export function createManagerStore({ path = PATH, blob = blobStore } = {}) {
  return {
    async read() {
      const r = await blob.readJson(path);
      return { managers: r?.data?.managers || [], etag: r?.etag };
    },
    /** Only if nobody changed the list meanwhile. */
    async write(managers, etag) {
      try {
        await blob.put(path, { managers }, etag ? { ifMatch: etag } : { allowOverwrite: false });
      } catch (err) {
        throw isConflict(err) ? new ManagerError("changed", 409) : err;
      }
    },
  };
}

export function createMemoryManagerStore(initial = []) {
  let managers = initial;
  let v = 1;
  return {
    read: async () => ({ managers, etag: String(v) }),
    write: async (next, etag) => {
      if (etag !== String(v)) throw new ManagerError("changed", 409);
      managers = next;
      v += 1;
    },
  };
}

/** Adds a manager or replaces the entry with the same e-mail. Returns the new list. */
export async function saveManager(store, body, { env, now, by = null }) {
  const email = normEmail(body?.email);
  const name = String(body?.name || "").replace(/\s+/g, " ").trim().slice(0, 120);
  const vehicleIds = [...new Set(Array.isArray(body?.vehicleIds) ? body.vehicleIds : [])];
  if (!isEmail(email)) throw new ManagerError("email_invalid");
  if (name.length < 2) throw new ManagerError("name_invalid");
  if (!vehicleIds.length || !vehicleIds.every((id) => typeof id === "string" && getVehicle(id))) throw new ManagerError("vehicle_invalid");
  if (staffConfig(env).admins.includes(email)) throw new ManagerError("is_owner", 409);
  const { managers, etag } = await store.read();
  const next = [...managers.filter((m) => m.email !== email), { email, name, vehicleIds, at: now, by }];
  if (next.length > MAX) throw new ManagerError("too_many");
  await store.write(next, etag);
  return next;
}

/** Removes a manager; a second press is not an error. Returns the new list. */
export async function removeManager(store, email) {
  const { managers, etag } = await store.read();
  const next = managers.filter((m) => m.email !== normEmail(email));
  if (next.length !== managers.length) await store.write(next, etag);
  return next;
}

/** resolveStaff plus the managers added in the admin. Throws when the list can not be read and it matters. */
export async function resolveStaffLive(email, env, store) {
  const base = resolveStaff(email, env);
  if (!store || base?.role === "owner" || !normEmail(email)) return base;
  let managers;
  try {
    ({ managers } = await store.read());
  } catch (err) {
    console.error("staff list not readable:", err.message);
    if (base) return base;
    throw err;
  }
  const own = managers.find((m) => m.email === normEmail(email));
  const vehicleIds = [...new Set([...(base?.vehicleIds || []), ...(own?.vehicleIds || [])])].filter((id) => getVehicle(id));
  return vehicleIds.length ? { role: "manager", all: false, email: normEmail(email), name: own?.name || "", vehicleIds } : null;
}

/** adminAccess plus the managers added in the admin. */
export async function staffAccess(req, { store, ...opts }) {
  const base = adminAccess(req, opts);
  if (!store || base?.role === "owner") return base;
  const session = opts.sessionSecret ? sessionFromRequest(req, opts.sessionSecret, opts.now) : null;
  const staff = session ? await resolveStaffLive(session.email, opts.env, store) : null;
  return staff ? { ...staff, via: "session" } : null;
}
