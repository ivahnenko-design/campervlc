export interface YescapaRating {
  rating: number | null;
  reviews: number | null;
  url: string | null;
}
export const YESCAPA_RATING: Record<string, YescapaRating>;
export function yescapaRatingOf(vehicleId: string): YescapaRating | null;
export const YESCAPA_REVIEWS_LABEL: Record<string, string>;
export const YESCAPA_ON_LABEL: Record<string, string>;
