// Russian wording shared by the e-mails to the owner and the managers.
// Guests' e-mails stay in the guest's language and do not use this file.
import { EXTRA_LABELS } from "../../shared/acta.js";

/** "2027-05-10" -> "10.05.2027"; anything else is returned as it came. */
export const ruDay = (iso) => String(iso ?? "").replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3.$2.$1");

/** "10.05.2027 10:00 → 17.05.2027 18:00", without the times when they are unknown. */
export const ruRange = ({ startDate, endDate, pickupTime, returnTime }) =>
  `${[ruDay(startDate), pickupTime].filter(Boolean).join(" ")} → ${[ruDay(endDate), returnTime].filter(Boolean).join(" ")}`;

/** 1 ночь, 3 ночи, 7 ночей. */
export function ruNights(n) {
  const form = { one: "ночь", few: "ночи" }[new Intl.PluralRules("ru").select(Number(n))] || "ночей";
  return `${n} ${form}`;
}

/** Extras by name; the cleaning fee is in every booking, so it is not listed. */
export const ruExtras = (ids) =>
  (ids || [])
    .filter((id) => id !== "cleaning_fee")
    .map((id) => EXTRA_LABELS[id]?.ru || id)
    .join(", ") || "нет";

const CLASH = { doc: "документ", licence: "водительские права", name: "имя и фамилия", phone: "телефон", email: "почта" };
/** What two bookings have in common, from the keys of the discount registry. */
export const clashNames = (clashes) =>
  [...new Set(clashes.map((c) => c.key.split(":")[0]))].map((k) => CLASH[k] || k).join(", ");
