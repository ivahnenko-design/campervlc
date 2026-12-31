/**
 * Pricing rules shared by the booking calculator (src/) and the Vercel API
 * functions (api/). Plain ESM JavaScript on purpose: api/*.js cannot import
 * TypeScript, and the season calendar must live in exactly one place.
 * Types for TypeScript callers are in ./pricing.d.ts next to this file.
 */

export const IVA_RATE = 0.21;
export function withIva(amount) {
  return Math.round(amount * (1 + IVA_RATE));
}

// ── Per-camper prices ───────────────────────────────────────────────────────
// Every camper has its own nightly rates (before IVA) and its own free
// kilometres per night. Seasons, minimum nights, extras, cleaning and
// discounts are the same for all campers. A camper missing here (or an
// unknown / empty id) is priced as the McLouis, vehicle 1.

/** Vehicle 1 (McLouis Yearling 89G, Valencia): the default for any unknown id. */
export const DEFAULT_PRICING_VEHICLE_ID = "vlc-yearling";

export const VEHICLE_PRICING = {
  // McLouis Yearling 89G, Valencia (owner, 2026-12-06: low season 90 -> 99).
  "vlc-yearling": {
    prices: { low: 99, mid: 125, high: 155, super: 185 },
    kmPerNight: 100,
    // Snow chains are not rented out any more (owner, 2026-12-31). `snowChains: true` brings back
    // the extra, the France / Andorra question and the winter rule; the texts must return with it.
    snowChains: false,
    // Earlier grids, oldest first. A booking paid before `until` keeps its
    // grid when the guest changes dates or extras later (like the prepayment
    // percent), so adding towels does not reprice nights already paid.
    // `until` = when the new grid went live: set it to the deploy moment.
    previous: [{ until: "2026-12-06T18:27:00Z", prices: { low: 90, mid: 125, high: 155, super: 185 } }],
  },
  // Knaus Boxlife 600 DQ, Alicante (owner, 2026-12-06): own grid, 200 km/night included.
  "alc-partner": {
    prices: { low: 90, mid: 120, high: 135, super: 155 },
    kmPerNight: 200,
    // Same extras as the McLouis (owner, 2026-12-21), less what its figures rule out:
    // no paid 200 km plan (200 are included).
    // No bicycle, SUP board or barbecue in Alicante (owner, 2026-12-21).
    missingExtras: ["bicycle", "sup_board", "bbq"],
  },
};

/** Prices, km and mileage plans of a camper; unknown ids get the McLouis. */
export function pricingFor(vehicleId) {
  const own = typeof vehicleId === "string" ? VEHICLE_PRICING[vehicleId] : undefined;
  return own || VEHICLE_PRICING[DEFAULT_PRICING_VEHICLE_ID];
}

/**
 * Nightly rate per season of a camper, in euros (before IVA). With
 * `pricedAtMs` (when the booking was made) a booking from before a price
 * change gets the grid it was sold with.
 */
export function pricesFor(vehicleId, pricedAtMs) {
  const p = pricingFor(vehicleId);
  if (Number.isFinite(pricedAtMs)) {
    for (const old of p.previous || []) if (pricedAtMs < Date.parse(old.until)) return old.prices;
  }
  return p.prices;
}

/** Kilometres per night included in the base price of a camper. */
export function kmPerNightFor(vehicleId) {
  return pricingFor(vehicleId).kmPerNight;
}

/** Nightly rate per season of vehicle 1 (McLouis), in euros (before IVA). */
export const PRICES = VEHICLE_PRICING[DEFAULT_PRICING_VEHICLE_ID].prices;

/**
 * Cheapest low-season night (before IVA) among the given campers, for "from
 * X €" lines. Pass the bookable campers; with none, the McLouis rate.
 */
export function lowestLowPrice(vehicleIds = []) {
  const ids = vehicleIds.length ? vehicleIds : [DEFAULT_PRICING_VEHICLE_ID];
  return Math.min(...ids.map((id) => pricesFor(id).low));
}

export const MIN_NIGHTS = {
  low: 3,   // Baja
  mid: 3,   // Medio
  high: 4,  // Alta
  super: 5, // Super Alta
};

/** Last date the booking calendar allows a guest to select. */
export const BOOKING_MAX_DATE = new Date(2028, 0, 6); // Jan 6, 2028

/**
 * Season calendar for specific years, encoded as YYYYMMDD integers.
 * These take priority over the generic calendar below, so a year can
 * follow the real Valencia holiday calendar (Fallas, Semana Santa,
 * puentes) instead of the year-agnostic defaults.
 * Ranges are inclusive and may span a year boundary.
 */
const DATED_RANGES = [
  // ── 2026: October puente, then Christmas widened to Dec 22 – Jan 6 ──
  { from: 20261005, to: 20261007, season: "mid" },   // Oct 5 – Oct 7
  { from: 20261008, to: 20261018, season: "high" },  // puente Comunitat Valenciana + Fiesta Nacional
  { from: 20261019, to: 20261206, season: "low" },   // Oct 19 – Dec 6
  { from: 20261207, to: 20261218, season: "mid" },   // Dec 7 – Dec 18
  { from: 20261219, to: 20261221, season: "high" },  // Dec 19 – Dec 21
  { from: 20261222, to: 20270106, season: "super" }, // Dec 22 – Jan 6 (covers 2027 Jan 1–6)

  // ── 2027: aligned with Valencia official holidays and puentes ──
  { from: 20270107, to: 20270121, season: "low" },   // Jan 7 – Jan 21
  { from: 20270122, to: 20270124, season: "high" },  // puente San Vicente Martir
  { from: 20270125, to: 20270314, season: "low" },   // Jan 25 – Mar 14
  { from: 20270315, to: 20270321, season: "high" },  // Fallas
  { from: 20270322, to: 20270324, season: "low" },   // Mar 22 – Mar 24
  { from: 20270325, to: 20270405, season: "high" },  // Semana Santa
  { from: 20270406, to: 20270428, season: "mid" },   // Apr 6 – Apr 28
  { from: 20270429, to: 20270503, season: "high" },  // Apr 29 – May 3 (Rocanrola)
  { from: 20270504, to: 20270531, season: "mid" },   // May 4 – May 31
  { from: 20270601, to: 20270731, season: "high" },  // Jun 1 – Jul 31
  { from: 20270801, to: 20270831, season: "super" }, // Aug 1 – Aug 31
  { from: 20270901, to: 20270912, season: "high" },  // Sep 1 – Sep 12
  { from: 20270913, to: 20271007, season: "mid" },   // Sep 13 – Oct 7
  { from: 20271008, to: 20271018, season: "high" },  // puente Comunitat Valenciana + Fiesta Nacional
  { from: 20271019, to: 20271028, season: "low" },   // Oct 19 – Oct 28
  { from: 20271029, to: 20271101, season: "high" },  // Todos los Santos
  { from: 20271102, to: 20271202, season: "low" },   // Nov 2 – Dec 2
  { from: 20271203, to: 20271208, season: "high" },  // puente de diciembre
  { from: 20271209, to: 20271221, season: "mid" },   // Dec 9 – Dec 21
  { from: 20271222, to: 20280106, season: "super" }, // Dec 22 – Jan 6, 2028
];

/**
 * Generic year-agnostic calendar, encoded as MMDD integers.
 * Used for any year not covered by DATED_RANGES above.
 * Dec 25 – Jan 4 wraps the year boundary and is handled in getSeason.
 */
const RANGES = [
  // BAJA
  { from: 112,  to: 315,  season: "low" },   // Jan 12 – Mar 15
  { from: 323,  to: 329,  season: "low" },   // Mar 23 – Mar 29
  { from: 1019, to: 1206, season: "low" },   // Oct 19 – Dec 6
  // MEDIO
  { from: 413,  to: 426,  season: "mid" },   // Apr 13 – Apr 26
  { from: 504,  to: 531,  season: "mid" },   // May 4  – May 31
  { from: 914,  to: 1004, season: "mid" },   // Sep 14 – Oct 4
  { from: 1207, to: 1218, season: "mid" },   // Dec 7  – Dec 18
  // ALTA
  { from: 316,  to: 322,  season: "high" },  // Mar 16 – Mar 22
  { from: 330,  to: 412,  season: "high" },  // Mar 30 – Apr 12
  { from: 427,  to: 503,  season: "high" },  // Apr 27 – May 3
  { from: 601,  to: 731,  season: "high" },  // Jun 1  – Jul 31
  { from: 901,  to: 913,  season: "high" },  // Sep 1  – Sep 13
  { from: 1219, to: 1224, season: "high" },  // Dec 19 – Dec 24
  // SUPER ALTA
  { from: 801,  to: 831,  season: "super" }, // Aug 1  – Aug 31
  { from: 1225, to: 1231, season: "super" }, // Dec 25 – Dec 31 (wraps to Jan 4)
];

function toYMD(date) {
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
}

function toMMDD(date) {
  return (date.getMonth() + 1) * 100 + date.getDate();
}

function isValidDate(date) {
  return date instanceof Date && !Number.isNaN(date.getTime());
}

/**
 * Resolves the season for a date. Any date not covered by an explicit
 * range falls back to "low" (Baja), so pricing never returns 0.
 */
export function getSeason(date) {
  if (!isValidDate(date)) return "low";

  const ymd = toYMD(date);
  for (const r of DATED_RANGES) {
    if (ymd >= r.from && ymd <= r.to) return r.season;
  }

  const mmdd = toMMDD(date);
  if (mmdd <= 104) return "super"; // Jan 1–4: tail of the Dec 25 – Jan 4 period
  for (const r of RANGES) {
    if (mmdd >= r.from && mmdd <= r.to) return r.season;
  }
  return "low";
}

export function getPriceForDate(date, vehicleId, pricedAtMs) {
  return pricesFor(vehicleId, pricedAtMs)[getSeason(date)];
}

/**
 * Days with a shorter minimum stay than their season asks for (YYYYMMDD,
 * inclusive, by pickup day). Only the minimum changes: the price stays.
 */
const SHORTER_STAYS = [
  { from: 20261228, to: 20270106, nights: 3 }, // New Year 2026/27 (owner, 2026-12-28)
];

export function getMinNights(date) {
  const season = MIN_NIGHTS[getSeason(date)];
  if (!isValidDate(date)) return season;
  const ymd = toYMD(date);
  const shorter = SHORTER_STAYS.find((r) => ymd >= r.from && ymd <= r.to);
  return shorter ? Math.min(shorter.nights, season) : season;
}

export function getMinNightsForRange(start) {
  return getMinNights(start);
}

// ── Dates ───────────────────────────────────────────────────────────────────
// date-fns is deliberately not used here so the API functions carry no extra
// dependency. All dates are local-time calendar dates (midnight is irrelevant).

/** Parses "yyyy-MM-dd" into a local Date, or null when malformed/invalid. */
export function parseIsoDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  // new Date(2026, 1, 31) silently rolls over to March — reject those.
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  return date;
}

function addDays(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** Whole calendar days from `start` to `end`, DST-safe. */
export function differenceInCalendarDays(end, start) {
  const a = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate());
  const b = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  return Math.round((a - b) / 86_400_000);
}

// ── Pickup / return times ───────────────────────────────────────────────────

export const DEFAULT_PICKUP_TIME = "10:00";
export const DEFAULT_RETURN_TIME = "10:00";

/** "09:00" … "20:00" in 30-minute steps — the only values the UI and API accept. */
export const TIME_OPTIONS = (() => {
  const out = [];
  for (let minutes = 9 * 60; minutes <= 20 * 60; minutes += 30) {
    const h = String(Math.floor(minutes / 60)).padStart(2, "0");
    const m = String(minutes % 60).padStart(2, "0");
    out.push(`${h}:${m}`);
  }
  return out;
})();

export function isValidTimeOption(value) {
  return typeof value === "string" && TIME_OPTIONS.includes(value);
}

function timeToMinutes(value) {
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
}

/**
 * Hours the return time runs past the pickup time (0 when the camper comes
 * back at or before the pickup hour). May be fractional, e.g. 4.5.
 */
export function excessHours(pickupTime, returnTime) {
  const diff = timeToMinutes(returnTime) - timeToMinutes(pickupTime);
  return diff > 0 ? diff / 60 : 0;
}

/** Share of one night's rate charged for a late return. */
export function lateReturnSurchargePct(hours) {
  if (hours <= 0) return 0;
  if (hours <= 6) return 50;
  return 100;
}

// ── Extras, promo codes, prepayment ─────────────────────────────────────────

export const EXTRAS = [
  // Mandatory paid
  { id: "cleaning_fee",          price: 50, mandatory: true  },
  // Optional extras
  { id: "bicycle",               price: 90                   },
  { id: "sup_board",             price: 90                   },
  { id: "bedding",               price: 20                   },
  { id: "towels",                price: 15                   },
  { id: "bbq",                   price: 15                   },
  { id: "festival",              price: 150                  },
  { id: "extra_driver",          price: 50                   },
  { id: "pet",                   price: 50                   },
  // Michelin Easy Grip Evolution 13, per trip. Required in winter for France
  // and Andorra: see requiredExtraIds.
  { id: "snow_chains",           price: 40                   },
  { id: "km_200",                price: 20, perNight: true   },
  { id: "km_unlimited",          price: 40, perNight: true   },
];

/**
 * Extras that are alternatives rather than add-ons: selecting one deselects the
 * rest of its group, and none of them is required.
 */
export const EXCLUSIVE_EXTRA_GROUPS = [
  ["km_200", "km_unlimited"],
];

/**
 * Extras a camper offers. The "200 km per night" plan only makes sense when
 * the camper includes fewer than 200 km per night (the Knaus already has 200).
 */
export function extrasFor(vehicleId) {
  const { kmPerNight: km, snowChains, missingExtras = [] } = pricingFor(vehicleId);
  return EXTRAS.filter((e) => !(e.id === "km_200" && km >= 200) && !(e.id === "snow_chains" && !snowChains) && !missingExtras.includes(e.id));
}

// Extra card hold for a trip to Portugal (electronic tolls), taken at handover
// together with the deposit; never charged online. Owner, 2026-12-13.
export const PORTUGAL_HOLD_EUR = 100;

// ── Winter trips to France and Andorra ──────────────────────────────────────
// 1 November to 31 March, the period of the French mountain winter-equipment
// rule. A rental with any day inside it counts.

export function isSnowSeason(start, end = start) {
  if (!isValidDate(start) || !isValidDate(end)) return false;
  for (let d = start; d <= end; d = addDays(d, 1)) {
    const mmdd = toMMDD(d);
    if (mmdd >= 1101 || mmdd <= 331) return true;
  }
  return false;
}

/** Whether the guest must be asked about France / Andorra for this rental. */
export function asksMountainTrip(start, end, vehicleId) {
  return isSnowSeason(start, end) && extrasFor(vehicleId).some((e) => e.id === "snow_chains");
}

/** Extras the guest can not drop: chains for a winter trip to France or Andorra. */
export function requiredExtraIds({ start, end, mountainTrip, vehicleId }) {
  return mountainTrip === true && asksMountainTrip(start, end, vehicleId) ? ["snow_chains"] : [];
}

// Promo codes live in shared/promo-codes.js, which only the server imports:
// this file is part of the public bundle. calculateQuote takes the percent a
// code is worth (resolved by the server, or by the browser through the API).

/**
 * Percent off the first booking of a logged-in guest. Not given to new bookings
 * since 2026-12-28 (owner); a booking made with it keeps it when its dates or
 * extras change. Never combined with a promo code.
 */
export const MEMBER_DISCOUNT_PCT = 5;
// Stripe refuses charges under 0.50 EUR; prices here are whole euros.
export const MIN_CHARGE_EUR = 1;
// Discount for paying 100% upfront. Three periods (owner's decisions):
// 5% until PREPAYMENT_DISCOUNT_ENDED_AT, nothing until
// PREPAYMENT_DISCOUNT_RESTARTED_AT, PREPAYMENT_DISCOUNT_PCT (2%) since then.
// A booking keeps the percent in force when it was made, also when its dates
// or extras change later.
export const PREPAYMENT_DISCOUNT_PCT = 2;
export const LEGACY_PREPAYMENT_DISCOUNT_PCT = 5;
export const PREPAYMENT_DISCOUNT_ENDED_AT = "2026-11-17T00:00:00Z";
export const PREPAYMENT_DISCOUNT_RESTARTED_AT = "2026-11-30T19:00:00Z";
/** Prepayment discount percent a booking made at createdAtMs is entitled to. */
export const prepaymentPctFor = (createdAtMs) => {
  if (!Number.isFinite(createdAtMs)) return 0;
  if (createdAtMs < Date.parse(PREPAYMENT_DISCOUNT_ENDED_AT)) return LEGACY_PREPAYMENT_DISCOUNT_PCT;
  if (createdAtMs < Date.parse(PREPAYMENT_DISCOUNT_RESTARTED_AT)) return 0;
  return PREPAYMENT_DISCOUNT_PCT;
};
export const DEPOSIT_SHARE = 0.5;

/**
 * Drops unknown ids and resolves exclusive groups by keeping the last member
 * of each group (the broader mileage plan wins when both arrive).
 */
export function normalizeExtraIds(extraIds, vehicleId) {
  const known = new Set(extrasFor(vehicleId).map((e) => e.id));
  let ids = Array.isArray(extraIds) ? extraIds.filter((id) => known.has(id)) : [];
  ids = Array.from(new Set(ids));
  for (const group of EXCLUSIVE_EXTRA_GROUPS) {
    const present = group.filter((id) => ids.includes(id));
    if (present.length > 1) {
      const keep = present[present.length - 1];
      ids = ids.filter((id) => !group.includes(id) || id === keep);
    }
  }
  return ids;
}

export function longStayDiscountPct(nights) {
  if (nights >= 14) return 10;
  if (nights >= 7) return 5;
  return 0;
}

// ── Price calculation ───────────────────────────────────────────────────────

/**
 * Nights × nightly rate plus the late-return surcharge, then the long-stay
 * discount on that subtotal. The surcharge uses the RETURN date's season.
 */
export function calculatePrice(
  start,
  end,
  pickupTime = DEFAULT_PICKUP_TIME,
  returnTime = DEFAULT_RETURN_TIME,
  vehicleId = DEFAULT_PRICING_VEHICLE_ID,
  pricedAtMs = undefined,
) {
  const nights = Math.max(0, differenceInCalendarDays(end, start));
  let nightsSubtotal = 0;
  for (let i = 0; i < nights; i++) {
    nightsSubtotal += getPriceForDate(addDays(start, i), vehicleId, pricedAtMs);
  }

  const hours = nights > 0 ? excessHours(pickupTime, returnTime) : 0;
  const surchargePct = lateReturnSurchargePct(hours);
  const surcharge = Math.round(getPriceForDate(end, vehicleId, pricedAtMs) * (surchargePct / 100));

  const subtotal = nightsSubtotal + surcharge;
  const discountPct = longStayDiscountPct(nights);
  const discountAmount = Math.round(subtotal * (discountPct / 100));
  const total = subtotal - discountAmount;
  return {
    nights,
    nightsSubtotal,
    excessHours: hours,
    surchargePct,
    surcharge,
    subtotal,
    discountPct,
    discountAmount,
    total,
    totalWithIva: withIva(total),
    perNightAvg: nights > 0 ? Math.round(total / nights) : 0,
  };
}

/**
 * The whole quote the summary panel shows and the amount Stripe charges.
 * Order of operations: nights + surcharge → long-stay discount → extras and
 * cleaning → promo code → prepayment discount → IVA → deposit split.
 */
export function calculateQuote({
  start,
  end,
  pickupTime = DEFAULT_PICKUP_TIME,
  returnTime = DEFAULT_RETURN_TIME,
  extraIds = [],
  promoCode = null,
  promoPct = 0,
  prepaymentOption = "deposit",
  member = false,
  prepaymentDiscountPct = PREPAYMENT_DISCOUNT_PCT,
  vehicleId = DEFAULT_PRICING_VEHICLE_ID,
  pricedAtMs = undefined,
  mountainTrip = null,
}) {
  const price = calculatePrice(start, end, pickupTime, returnTime, vehicleId, pricedAtMs);
  const nights = price.nights;
  const required = requiredExtraIds({ start, end, mountainTrip, vehicleId });
  const cleanExtraIds = normalizeExtraIds([...(Array.isArray(extraIds) ? extraIds : []), ...required], vehicleId);
  const selected = new Set(cleanExtraIds);

  const extrasTotal = EXTRAS.filter((e) => selected.has(e.id) && !e.mandatory).reduce(
    (s, e) => s + (e.perNight ? e.price * nights : e.price),
    0,
  );
  const mandatoryTotal = EXTRAS.filter((e) => e.mandatory).reduce((s, e) => s + e.price, 0);

  const preDiscountTotal = price.total + extrasTotal + mandatoryTotal;

  const code = typeof promoCode === "string" ? promoCode.trim().toUpperCase() : "";
  const pctIn = Number(promoPct);
  const codePct = code && Number.isFinite(pctIn) && pctIn > 0 ? Math.min(pctIn, 100) : 0;
  const memberPct = member ? MEMBER_DISCOUNT_PCT : 0;
  // One discount per booking. A valid promo code always takes the place of the
  // member discount (even a smaller one); the member discount only applies without a code.
  const promoDiscountPct = codePct > 0 ? codePct : memberPct;
  const memberDiscountApplied = codePct === 0 && memberPct > 0;
  const appliedPromoCode = codePct > 0 ? code : null;
  // Never discount below the Stripe minimum charge (before IVA, so the
  // amount with IVA is always at least MIN_CHARGE_EUR).
  const promoDiscountAmount = Math.min(
    Math.round(preDiscountTotal * (promoDiscountPct / 100)),
    Math.max(0, preDiscountTotal - MIN_CHARGE_EUR),
  );
  const afterPromoTotal = preDiscountTotal - promoDiscountAmount;

  const isFullPayment = prepaymentOption === "full";
  const prepaymentDiscountAmount = isFullPayment
    ? Math.round(afterPromoTotal * (prepaymentDiscountPct / 100))
    : 0;

  const finalTotal = afterPromoTotal - prepaymentDiscountAmount;
  const finalTotalWithIva = withIva(finalTotal);
  const depositAmount = isFullPayment ? finalTotalWithIva : Math.round(finalTotalWithIva * DEPOSIT_SHARE);
  const remainingAmount = finalTotalWithIva - depositAmount;

  return {
    ...price,
    cleanExtraIds,
    extrasTotal,
    mandatoryTotal,
    preDiscountTotal,
    appliedPromoCode,
    memberDiscountApplied,
    promoDiscountPct,
    promoDiscountAmount,
    afterPromoTotal,
    prepaymentOption: isFullPayment ? "full" : "deposit",
    prepaymentDiscountAmount,
    finalTotal,
    finalTotalWithIva,
    depositAmount,
    remainingAmount,
    kmPerNight: kmPerNightFor(vehicleId),
  };
}
