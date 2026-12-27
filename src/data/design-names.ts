// The looks of the site in the owner's words («Дизайн» in the admin).
import type { SiteDesign } from "../../shared/site-design.js";

export const DESIGN_NAMES: Record<SiteDesign, { name: string; note: string }> = {
  actual: {
    name: "Прежний",
    note: "Сайт, каким он был: темный, с картой всех маршрутов на первом экране.",
  },
  noche: { name: "Вечерний", note: "Темный фон, большие заголовки, автодом на весь первый экран." },
  dia: { name: "Дневной", note: "Белый и голубой фон, крупное фото, круглые углы." },
  carretera: {
    name: "Дорожный",
    note: "Светлый фон и синий дорожный щит: на первом экране маршруты с ценой.",
  },
};
