// SEO guides (content/guides/<lang>.json): one JSON per language, same structure.
import es from "../../content/guides/es.json";
import en from "../../content/guides/en.json";
import de from "../../content/guides/de.json";
import it from "../../content/guides/it.json";
import nl from "../../content/guides/nl.json";
import pl from "../../content/guides/pl.json";
import fr from "../../content/guides/fr.json";
import ru from "../../content/guides/ru.json";
import uk from "../../content/guides/uk.json";
import type { GuidePhoto } from "@/data/guide-photos";
import type { LanguageCode } from "@/i18n/language";

export interface GuideSection {
  h2: string;
  paragraphs: string[];
  list?: string[];
  /** Photo code from src/data/guide-photos.ts, shown after the section text. */
  image?: string | GuidePhoto;
  /** Internal links shown after the section text: site path (e.g. "/rutas/andalucia") and anchor text. */
  links?: { href: string; text: string }[];
}
export interface Guide {
  metaTitle: string;
  metaDescription: string;
  h1: string;
  /** Photo code from src/data/guide-photos.ts, shown under the title and used as og:image. */
  heroImage?: string | GuidePhoto;
  intro: string;
  updated: string;
  sections: GuideSection[];
  faq: { q: string; a: string }[];
  cta: { text: string; button: string };
}
export interface GuidesUi {
  label: string;
  allGuides: string;
  updated: string;
  faqTitle: string;
  moreGuides: string;
  routes: string;
  breadcrumbHome: string;
  book: string;
  indexTitle: string;
  indexDescription: string;
  calTitle: string;
  calLow: string;
  calMid: string;
  calHigh: string;
  calPeak: string;
  calPerNight: string;
  calMin: string;
  calDiscounts: string;
  calLink: string;
}
interface GuidesFile {
  ui: GuidesUi;
  guides: Record<string, Guide>;
}

const FILES: Record<LanguageCode, GuidesFile> = {
  es: es as GuidesFile,
  en: en as GuidesFile,
  de: de as GuidesFile,
  it: it as GuidesFile,
  nl: nl as GuidesFile,
  pl: pl as GuidesFile,
  fr: fr as GuidesFile,
  ru: ru as GuidesFile,
  uk: uk as GuidesFile,
};

export const GUIDE_SLUGS = Object.keys(es.guides);
/** ISO date of the last content review, for Article.dateModified. */
export const GUIDES_DATE_MODIFIED = "2026-10-08";
/** Guides reviewed after GUIDES_DATE_MODIFIED. */
const GUIDE_DATE_MODIFIED: Record<string, string> = {
  "paises-autocaravana-alquiler": "2026-11-19",
  "areas-autocaravanas-valencia": "2026-12-04",
  "vaciar-aguas-autocaravana-valencia": "2026-12-04",
  "pernoctar-autocaravana-normas": "2026-12-04",
  "alquiler-autocaravanas-alicante": "2026-12-25",
  "areas-autocaravanas-alicante": "2026-12-25",
  "alquiler-autocaravana-espana": "2026-12-15",
  "autocaravana-5-plazas-valencia": "2026-12-15",
  "3-dias-autocaravana-valencia": "2026-12-27",
  "3-dias-autocaravana-alicante": "2026-12-27",
};

export function guideDateModified(slug: string): string {
  return GUIDE_DATE_MODIFIED[slug] ?? GUIDES_DATE_MODIFIED;
}

export function guidesUi(lang: LanguageCode): GuidesUi {
  return (FILES[lang] ?? FILES.es).ui;
}

export function getGuide(lang: LanguageCode, slug: string): Guide | undefined {
  return (FILES[lang] ?? FILES.es).guides[slug] ?? FILES.es.guides[slug];
}
