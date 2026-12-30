// Rating of each camper on its Yescapa listing, shown in the booking block.
// The ONE place to update it: copy the numbers by hand from the listing.
// null = unknown, then that part is not shown (never invent a number).
//
// vlc-yearling: 4.9 is the figure the site already shows in the hero badge
// ("4,9 en Yescapa", src/i18n/translations/*.json, checked 2026-10-08). Listing checked
// 2026-12-22: 4,91 de 5, 11 opiniones.

/** @type {Record<string, { rating: number | null, reviews: number | null, url: string | null }>} */
export const YESCAPA_RATING = {
  "vlc-yearling": { rating: 4.9, reviews: 11, url: "https://www.yescapa.es/campers/76347" },
};

/** Entry for the camper, or null when there is no rating to show. */
export function yescapaRatingOf(vehicleId) {
  const r = YESCAPA_RATING[vehicleId];
  return r && typeof r.rating === "number" && r.rating > 0 ? r : null;
}

/** "{n}" = number of reviews. */
export const YESCAPA_REVIEWS_LABEL = {
  es: "{n} opiniones",
  en: "{n} reviews",
  de: "{n} Bewertungen",
  it: "{n} recensioni",
  nl: "{n} reviews",
  pl: "Opinie: {n}",
  fr: "{n} avis",
  ru: "отзывов: {n}",
  uk: "відгуків: {n}",
};

/** "{rating}" on Yescapa. */
export const YESCAPA_ON_LABEL = {
  es: "{rating} en Yescapa",
  en: "{rating} on Yescapa",
  de: "{rating} auf Yescapa",
  it: "{rating} su Yescapa",
  nl: "{rating} op Yescapa",
  pl: "{rating} na Yescapa",
  fr: "{rating} sur Yescapa",
  ru: "{rating} на Yescapa",
  uk: "{rating} на Yescapa",
};
