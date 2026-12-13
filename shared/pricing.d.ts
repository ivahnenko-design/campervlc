// Hand-written types for ./pricing.js (plain ESM shared with api/).
// Keep in sync with the exports there.

export const IVA_RATE: number;
export function withIva(amount: number): number;

export type Season = "low" | "mid" | "high" | "super";
/** Nightly rates of vehicle 1 (McLouis). Prefer pricesFor(vehicleId). */
export const PRICES: Record<Season, number>;
export const DEFAULT_PRICING_VEHICLE_ID: string;
export interface VehiclePricing {
  prices: Record<Season, number>;
  kmPerNight: number;
  snowChains?: boolean;
  previous?: { until: string; prices: Record<Season, number> }[];
}
export const VEHICLE_PRICING: Record<string, VehiclePricing>;
export function pricingFor(vehicleId?: string | null): VehiclePricing;
export function pricesFor(vehicleId?: string | null, pricedAtMs?: number): Record<Season, number>;
export function kmPerNightFor(vehicleId?: string | null): number;
export function lowestLowPrice(vehicleIds?: readonly string[]): number;
export const MIN_NIGHTS: Record<Season, number>;
export const BOOKING_MAX_DATE: Date;

export function getSeason(date: Date): Season;
export function getPriceForDate(date: Date, vehicleId?: string | null, pricedAtMs?: number): number;
export function getMinNights(date: Date): number;
export function getMinNightsForRange(start: Date): number;

export function parseIsoDate(value: unknown): Date | null;
export function differenceInCalendarDays(end: Date, start: Date): number;

export const DEFAULT_PICKUP_TIME: string;
export const DEFAULT_RETURN_TIME: string;
export const TIME_OPTIONS: readonly string[];
export function isValidTimeOption(value: unknown): value is string;
export function excessHours(pickupTime: string, returnTime: string): number;
export function lateReturnSurchargePct(hours: number): 0 | 50 | 100;

export type ExtraId =
  | "cleaning_fee"
  | "bicycle"
  | "bedding"
  | "towels"
  | "bbq"
  | "festival"
  | "extra_driver"
  | "km_200"
  | "km_unlimited"
  | "sup_board"
  | "pet"
  | "snow_chains";

export interface ExtraItem {
  id: ExtraId;
  price: number;
  mandatory?: boolean;
  perNight?: boolean;
}

export const EXTRAS: readonly ExtraItem[];
export const EXCLUSIVE_EXTRA_GROUPS: readonly (readonly ExtraId[])[];
export const MIN_CHARGE_EUR: number;
export const MEMBER_DISCOUNT_PCT: number;
export const PREPAYMENT_DISCOUNT_PCT: number;
export const LEGACY_PREPAYMENT_DISCOUNT_PCT: number;
export const PREPAYMENT_DISCOUNT_ENDED_AT: string;
export const PREPAYMENT_DISCOUNT_RESTARTED_AT: string;
export function prepaymentPctFor(createdAtMs: number): number;
export const DEPOSIT_SHARE: number;
export function extrasFor(vehicleId?: string | null): ExtraItem[];
export function normalizeExtraIds(extraIds: unknown, vehicleId?: string | null): ExtraId[];
export function longStayDiscountPct(nights: number): number;

export const PORTUGAL_HOLD_EUR: number;
export function isSnowSeason(start: Date, end?: Date): boolean;
export function asksMountainTrip(start: Date, end: Date, vehicleId?: string | null): boolean;
export function requiredExtraIds(input: { start: Date; end: Date; mountainTrip?: boolean | null; vehicleId?: string | null }): ExtraId[];

export interface PriceBreakdown {
  nights: number;
  nightsSubtotal: number;
  excessHours: number;
  surchargePct: 0 | 50 | 100;
  surcharge: number;
  subtotal: number;
  discountPct: number;
  discountAmount: number;
  total: number;
  totalWithIva: number;
  perNightAvg: number;
}

export function calculatePrice(
  start: Date,
  end: Date,
  pickupTime?: string,
  returnTime?: string,
  vehicleId?: string | null,
  pricedAtMs?: number,
): PriceBreakdown;

export type PrepaymentOption = "deposit" | "full";

export interface QuoteInput {
  start: Date;
  end: Date;
  pickupTime?: string;
  returnTime?: string;
  extraIds?: readonly string[];
  promoCode?: string | null;
  prepaymentOption?: PrepaymentOption | string;
  /** Percent a valid promo code is worth (0 = none); resolved by the server. */
  promoPct?: number;
  member?: boolean;
  prepaymentDiscountPct?: number;
  /** Camper id (shared/vehicles.js); unknown or missing = McLouis prices. */
  vehicleId?: string | null;
  /** When the booking was made (ms): a booking from before a price change keeps its grid. */
  pricedAtMs?: number;
  /** Guest goes to France or Andorra: adds the required chains in winter. */
  mountainTrip?: boolean | null;
}

export interface Quote extends PriceBreakdown {
  cleanExtraIds: ExtraId[];
  extrasTotal: number;
  mandatoryTotal: number;
  preDiscountTotal: number;
  appliedPromoCode: string | null;
  memberDiscountApplied: boolean;
  promoDiscountPct: number;
  promoDiscountAmount: number;
  afterPromoTotal: number;
  prepaymentOption: PrepaymentOption;
  prepaymentDiscountAmount: number;
  finalTotal: number;
  finalTotalWithIva: number;
  depositAmount: number;
  remainingAmount: number;
  /** Free kilometres per night of the camper quoted. */
  kmPerNight: number;
}

export function calculateQuote(input: QuoteInput): Quote;
