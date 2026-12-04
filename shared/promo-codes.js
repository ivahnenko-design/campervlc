// Promo codes. SERVER ONLY: never import this file from src/ — anything src/
// imports ends up in the public JS bundle, and a code readable there is a code
// anyone can use. The browser checks a code through /api/contract?scope=promo.

// The owner's test code (99 % off, for live checks of payment and ad tracking) is NOT written here:
// this repository is public. It comes from the Vercel environment variable OWNER_TEST_PROMO and
// stops working at OWNER_TEST_EXPIRES (default below). Not set = no test code.
const OWNER_TEST = (typeof process !== "undefined" && process.env && process.env.OWNER_TEST_PROMO || "").trim().toUpperCase();
const OWNER_TEST_EXPIRES = (typeof process !== "undefined" && process.env && process.env.OWNER_TEST_EXPIRES) || "2026-12-31T23:00:00Z";

export const PROMO_CODES = { CAMPER10: 10, ...(OWNER_TEST ? { [OWNER_TEST]: 99 } : {}) };

// Codes that stop working at a fixed moment (UTC).
export const PROMO_EXPIRES_AT = OWNER_TEST ? { [OWNER_TEST]: OWNER_TEST_EXPIRES } : {};

export const normPromoCode = (code) => (typeof code === "string" ? code.trim().toUpperCase().slice(0, 32) : "");

/** Percent off for a promo code at a moment in time, 0 when unknown or expired. */
export function promoPctAt(code, atMs = Date.now()) {
  const c = normPromoCode(code);
  if (!c || !Object.hasOwn(PROMO_CODES, c)) return 0;
  const expires = PROMO_EXPIRES_AT[c];
  if (expires && atMs >= Date.parse(expires)) return 0;
  return PROMO_CODES[c];
}
