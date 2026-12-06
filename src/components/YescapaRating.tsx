// "★ 4,9 on Yescapa · N reviews" under the booking title, from shared/yescapa-rating.js.
// Nothing is shown for a camper without a rating there.
import { useTranslation } from "react-i18next";
import { Star } from "lucide-react";
import { track } from "@/lib/analytics";
import {
  YESCAPA_ON_LABEL,
  YESCAPA_REVIEWS_LABEL,
  yescapaRatingOf,
} from "../../shared/yescapa-rating.js";
import { reviewLang } from "../../shared/review-texts.js";

export function YescapaRating({
  vehicleId,
  className = "",
}: {
  vehicleId: string;
  className?: string;
}) {
  const { i18n } = useTranslation();
  const r = yescapaRatingOf(vehicleId);
  if (!r || r.rating === null) return null;
  const lang = reviewLang(i18n.language);
  const rating = r.rating.toLocaleString(lang, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  const text = [
    YESCAPA_ON_LABEL[lang].replace("{rating}", rating),
    r.reviews ? YESCAPA_REVIEWS_LABEL[lang].replace("{n}", String(r.reviews)) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const body = (
    <>
      <Star className="h-4 w-4 fill-amber-400 text-amber-400" aria-hidden />
      <span>{text}</span>
    </>
  );
  const cls = `inline-flex items-center gap-1.5 text-sm text-muted-foreground ${className}`;
  return r.url ? (
    <a
      href={r.url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => track("click_yescapa_rating", { vehicle: vehicleId })}
      className={`${cls} underline-offset-4 hover:underline`}
    >
      {body}
    </a>
  ) : (
    <p className={cls}>{body}</p>
  );
}
