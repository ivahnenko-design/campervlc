// Server side of the vehicle registry (shared/vehicles.js): owner addresses and
// Yescapa feeds come from environment variables, never from the shared file.
import { DEFAULT_VEHICLE_ID, OWNER_EMAIL_ENV, getVehicle } from "../../shared/vehicles.js";

/**
 * iCal export URL of the camper's Yescapa listing, or null when the variable
 * named in the registry is not set. Vehicle 1 also accepts the older YESCAPA_ICAL_URL.
 * The link holds a secret token and this repository is public: never put it in code.
 */
export function yescapaFeedUrl(vehicleId = DEFAULT_VEHICLE_ID, env = process.env) {
  const v = getVehicle(vehicleId);
  if (!v) return null;
  const own = v.yescapaIcalEnv ? env[v.yescapaIcalEnv] : null;
  if (own) return own;
  if (v.id === DEFAULT_VEHICLE_ID) return env.YESCAPA_ICS_URL || env.YESCAPA_ICAL_URL || null;
  return null;
}

/**
 * Who gets a camper's owner emails (bookings, cancellations, changes, signed
 * contracts, Yescapa imports, unsigned-pickup reminders): that camper's owner,
 * and for a partner's camper the company owner too (owner, 22.12.2026).
 * Vehicle 1 belongs to the company owner, so it keeps exactly its
 * current recipient: `company`, the address the caller used before there were
 * several campers (OWNER_EMAIL for bookings, CONTRACT_OWNER_EMAIL for contracts).
 * When a partner's address is not configured, the company owner gets the email
 * instead so nothing is lost.
 * @returns {string[]}
 */
export function ownerRecipients(vehicleId, company, env = process.env) {
  const v = getVehicle(vehicleId) || getVehicle(DEFAULT_VEHICLE_ID);
  if (v.ownerKey !== "owner") {
    const envName = OWNER_EMAIL_ENV[v.ownerKey];
    const addr = envName ? String(env[envName] || "").trim() : "";
    if (addr) {
      const copy = String(company || "").trim();
      return copy && copy.toLowerCase() !== addr.toLowerCase() ? [addr, copy] : [addr];
    }
    console.warn(`vehicles: no owner email for ${v.id} (${envName || v.ownerKey} not set), sending to the company owner instead`);
  }
  return company ? [String(company).trim()] : [];
}

/** Resend `to` for one camper's owner emails: one address, or partner + company. */
export function ownerTo(vehicleId, company, env = process.env) {
  const all = ownerRecipients(vehicleId, company, env);
  return all.length > 1 ? all : all[0] || company;
}
