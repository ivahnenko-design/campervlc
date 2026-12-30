// Page texts (guides, routes, rental conditions, home meta) are read on the server only.
// Each page's loader asks for its own page in its own language; the server render gets
// it directly, a client-side navigation fetches just that page over the server-function
// endpoint. So the browser never downloads all guides / routes / conditions in all 7
// languages, which used to be preloaded on every page.
//
// The head (title, description, canonical, hreflang, JSON-LD) of these pages is built
// here too, from the same data, and handed to head() through the loader data.
import { DEFAULT_DESIGN, isDesign } from "../../shared/site-design.js";
import { createServerFn } from "@tanstack/react-start";
import {
  DEFAULT_LANGUAGE,
  LANGUAGE_CODES,
  LANGUAGE_QUERY_PARAM,
  normalizeLanguage,
  type LanguageCode,
} from "@/i18n/language";
import { GUIDE_SLUGS, getGuide, guideDateModified, guidesUi, type Guide, type GuidesUi } from "@/data/guides";
import { guidePhoto } from "@/data/guide-photos";
import {
  ROUTE_PAGES,
  ROUTE_BYLINE,
  ROUTE_DATE_MODIFIED,
  getRouteBySlug,
  type Lang,
  type RouteContent,
} from "@/data/routes-content";
import { CONDITIONS_META, CONDITIONS_PATH, conditionsText } from "@/data/conditions";
import { FAQ_ITEMS } from "@/data/faq";
import contentMeta from "@/data/content-meta.json";
import { SITE, articleImages, articleSchema } from "../../shared/article-schema.js";

import es from "@/i18n/translations/es.json";
import en from "@/i18n/translations/en.json";
import de from "@/i18n/translations/de.json";
import it from "@/i18n/translations/it.json";
import nl from "@/i18n/translations/nl.json";
import pl from "@/i18n/translations/pl.json";
import fr from "@/i18n/translations/fr.json";
import ru from "@/i18n/translations/ru.json";
import uk from "@/i18n/translations/uk.json";
import { stripLinks } from "@/lib/linked-text";
import {
  articleFromGuide,
  articleFromRoute,
  bylineOn,
  dayOf,
  guideFromArticle,
  routeFromArticle,
} from "@/lib/article-view";
import { publishedArticle, publishedHeads } from "@/lib/articles.server";
import type { Article } from "../../shared/article-content.js";

/** What a route's head() returns, built on the server. */
export interface PageHead {
  meta: Record<string, string>[];
  links: Record<string, string>[];
  scripts?: { type: string; children: string }[];
}

type LangInput = { lang?: string };
type SlugInput = { slug?: string; lang?: string };

const langOf = (v: unknown): LanguageCode =>
  normalizeLanguage(typeof v === "string" ? v : null) ?? DEFAULT_LANGUAGE;
const validateLang = (input: LangInput | undefined) => ({ lang: langOf(input?.lang) });
const validateSlug = (input: SlugInput | undefined) => ({
  slug: typeof input?.slug === "string" ? input.slug : "",
  lang: langOf(input?.lang),
});

const withLang = (path: string, lang: LanguageCode) =>
  lang === DEFAULT_LANGUAGE ? `${SITE}${path}` : `${SITE}${path}?${LANGUAGE_QUERY_PARAM}=${lang}`;

const alternates = (urlFor: (l: LanguageCode) => string) => [
  { rel: "alternate", hrefLang: "x-default", href: urlFor(DEFAULT_LANGUAGE) },
  ...LANGUAGE_CODES.map((l) => ({ rel: "alternate", hrefLang: l, href: urlFor(l) })),
];

// ─── Home ────────────────────────────────────────────────────────────────────

const T = { es, en, de, it, nl, pl, fr, ru, uk } as const;

/**
 * Font of the hero title (the home page's LCP element), preloaded so the title
 * paints in it without waiting for the stylesheet: Archivo for Latin scripts,
 * Roboto Condensed for the Cyrillic title (Archivo has no Cyrillic). src/fonts.css.
 */
const FONT_FILE = {
  dia: { latin: "/fonts/onest-v11-latin.woff2", cyrillic: "/fonts/onest-v11-cyrillic.woff2" },
  carretera: { latin: "/fonts/overpass-v19-latin.woff2", cyrillic: "/fonts/overpass-v19-cyrillic.woff2" },
};
const HERO_FONT: Record<LanguageCode, string> = {
  es: "/fonts/archivo-v25-latin-900.woff2",
  en: "/fonts/archivo-v25-latin-900.woff2",
  de: "/fonts/archivo-v25-latin-900.woff2",
  it: "/fonts/archivo-v25-latin-900.woff2",
  nl: "/fonts/archivo-v25-latin-900.woff2",
  pl: "/fonts/archivo-v25-latin-900.woff2",
  fr: "/fonts/archivo-v25-latin-900.woff2",
  ru: "/fonts/roboto-condensed-v31-cyrillic-900.woff2",
  uk: "/fonts/roboto-condensed-v31-cyrillic-900.woff2",
};

export const fetchHomeHead = createServerFn({ method: "GET" })
  .validator((data: { lang: LanguageCode; design?: string }) => ({
    ...validateLang(data),
    design: isDesign(data.design) ? data.design : DEFAULT_DESIGN,
  }))
  .handler(({ data: { lang, design } }): { lang: LanguageCode; head: PageHead } => {
    const { title, description } = T[lang].meta;
    const font =
      design === "dia" || design === "carretera"
        ? FONT_FILE[design][lang === "ru" || lang === "uk" ? "cyrillic" : "latin"]
        : HERO_FONT[lang];
    const url = lang === DEFAULT_LANGUAGE ? `${SITE}/` : `${SITE}/?${LANGUAGE_QUERY_PARAM}=${lang}`;
    const faq = T[lang].faq as Record<string, string>;
    // FAQPage data in the page's language: the same questions the FAQ section shows.
    const faqSchema = {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: FAQ_ITEMS.map((n) => ({
        "@type": "Question",
        name: faq[`q${n}`],
        acceptedAnswer: { "@type": "Answer", text: faq[`a${n}`] },
      })),
    };
    return {
      lang,
      head: {
        meta: [
          { title },
          { name: "description", content: description },
          { property: "og:title", content: title },
          { property: "og:description", content: description },
          { property: "og:url", content: url },
          { name: "twitter:title", content: title },
          { name: "twitter:description", content: description },
        ],
        scripts: [{ type: "application/ld+json", children: JSON.stringify(faqSchema) }],
        links: [
          { rel: "preload", as: "font", type: "font/woff2", href: font, crossOrigin: "anonymous" },
          { rel: "canonical", href: url },
          ...alternates((l) => (l === DEFAULT_LANGUAGE ? `${SITE}/` : `${SITE}/?${LANGUAGE_QUERY_PARAM}=${l}`)),
        ],
      },
    };
  });

// ─── Rental conditions ───────────────────────────────────────────────────────

export const fetchConditionsPage = createServerFn({ method: "GET" })
  .validator(validateLang)
  .handler(({ data: { lang } }): { lang: LanguageCode; markdown: string; head: PageHead } => {
    const meta = CONDITIONS_META[lang];
    const url = withLang(CONDITIONS_PATH, lang);
    return {
      lang,
      markdown: conditionsText(lang),
      head: {
        meta: [
          { title: meta.title },
          { name: "description", content: meta.description },
          { property: "og:title", content: meta.title },
          { property: "og:description", content: meta.description },
          { property: "og:type", content: "website" },
          { property: "og:url", content: url },
          { property: "og:site_name", content: "Camper Retreat VLC" },
          { property: "og:image", content: `${SITE}/images/og-home.jpg` },
          { name: "twitter:card", content: "summary" },
          { name: "twitter:title", content: meta.title },
          { name: "twitter:description", content: meta.description },
        ],
        links: [{ rel: "canonical", href: url }, ...alternates((l) => withLang(CONDITIONS_PATH, l))],
      },
    };
  });

// ─── Guides ──────────────────────────────────────────────────────────────────

// Publication / last-change dates per page (git): scripts/content-meta.mjs.
const META = contentMeta as {
  guides: Record<string, { published: string; modified: string } | undefined>;
  routes: Record<string, { published: string; modified: string } | undefined>;
  images: Record<string, { width: number; height: number } | undefined>;
};

/** Photo of an article in the lists of the new designs. */
export interface ArticleImage {
  src: string;
  credit?: string;
  creditUrl?: string;
}

export interface GuideLink {
  slug: string;
  h1: string;
  metaDescription: string;
  image?: ArticleImage;
}

export interface GuidePageData {
  lang: LanguageCode;
  slug: string;
  guide: Guide;
  ui: GuidesUi;
  /** The other guides, for "more guides". */
  others: GuideLink[];
  head: PageHead;
}

async function guideLinks(lang: LanguageCode): Promise<GuideLink[]> {
  const published = await publishedHeads();
  return GUIDE_SLUGS.map((slug) => {
    const now = published(slug, lang);
    const g = getGuide(lang, slug)!;
    const photo = guidePhoto(g.heroImage);
    return {
      image: photo && { src: photo.src, credit: photo.credit, creditUrl: photo.creditUrl },
      slug,
      h1: now?.title ?? g.h1,
      metaDescription: now?.metaDescription ?? g.metaDescription,
    };
  });
}

function guideHead(
  slug: string,
  lang: LanguageCode,
  guide: Guide,
  ui: GuidesUi,
  /** When the owner published it in the admin. */
  changedAt?: string,
): PageHead {
  const url = withLang(`/guias/${slug}`, lang);
  const hero = guidePhoto(guide.heroImage);
  const ogImage = hero ? `${SITE}${hero.src}` : `${SITE}/images/og-home.jpg`;
  const dates = META.guides[slug];
  return {
    meta: [
      { title: guide.metaTitle },
      { name: "description", content: guide.metaDescription },
      { property: "og:title", content: guide.metaTitle },
      { property: "og:description", content: guide.metaDescription },
      { property: "og:type", content: "article" },
      { property: "og:url", content: url },
      { property: "og:image", content: ogImage },
      ...(hero
        ? [
            { property: "og:image:width", content: String(hero.width) },
            { property: "og:image:height", content: String(hero.height) },
          ]
        : []),
      { property: "og:site_name", content: "Camper Retreat VLC" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: guide.metaTitle },
      { name: "twitter:description", content: guide.metaDescription },
      { name: "twitter:image", content: ogImage },
    ],
    links: [{ rel: "canonical", href: url }, ...alternates((l) => withLang(`/guias/${slug}`, l))],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify(
          articleSchema({
            url,
            headline: guide.h1,
            description: guide.metaDescription,
            lang,
            datePublished: dates?.published,
            dateModified: (changedAt && dayOf(changedAt)) ?? dates?.modified ?? guideDateModified(slug),
            images: articleImages(
              hero ?? { src: "/images/og-home.jpg" },
              guide.sections.flatMap((s) => {
                const p = guidePhoto(s.image);
                return p ? [p] : [];
              }),
            ),
            breadcrumb: [
              { name: ui.breadcrumbHome, item: lang === DEFAULT_LANGUAGE ? `${SITE}/` : `${SITE}/?${LANGUAGE_QUERY_PARAM}=${lang}` },
              { name: ui.label, item: withLang("/guias", lang) },
              { name: guide.h1, item: url },
            ],
            extra: [
              {
                "@type": "FAQPage",
                mainEntity: guide.faq.map((f) => ({
                  "@type": "Question",
                  name: f.q,
                  acceptedAnswer: { "@type": "Answer", text: stripLinks(f.a) },
                })),
              },
            ],
          }),
        ),
      },
    ],
  };
}

/** One guide in one language; null when the slug does not exist. */
export const fetchGuidePage = createServerFn({ method: "GET" })
  .validator(validateSlug)
  .handler(async ({ data: { slug, lang } }): Promise<GuidePageData | null> => {
    if (!GUIDE_SLUGS.includes(slug)) return null;
    // Edited in the admin ("Статьи"), or the text of the code.
    const [edited, links] = await Promise.all([publishedArticle(slug), guideLinks(lang)]);
    const guide = edited
      ? guideFromArticle(edited.content, lang, edited.at)
      : getGuide(lang, slug)!;
    const ui = guidesUi(lang);
    return {
      lang,
      slug,
      guide,
      ui,
      others: links.filter((g) => g.slug !== slug),
      head: guideHead(slug, lang, guide, ui, edited?.at),
    };
  });

/** Titles and descriptions of every guide in one language, for /guias. */
export const fetchGuideList = createServerFn({ method: "GET" })
  .validator(validateLang)
  .handler(async ({ data: { lang } }): Promise<{ lang: LanguageCode; guides: GuideLink[] }> => ({
    lang,
    guides: await guideLinks(lang),
  }));

// ─── Routes ──────────────────────────────────────────────────────────────────

const LANG_KEYS = new Set<string>(LANGUAGE_CODES);

/** A { es, en, … } text record: every key is a language and Spanish is there. */
function isLangRecord(v: unknown): v is Record<string, string> {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const keys = Object.keys(v);
  return keys.length > 0 && typeof (v as Record<string, unknown>).es === "string" && keys.every((k) => LANG_KEYS.has(k));
}

/**
 * The same object with every { es, en, … } text reduced to the page's language
 * ({ ru: "…" }, Spanish when that language is missing), so the page reads it with
 * the usual `field[lang]` and only one language travels to the browser.
 */
function localize<T>(value: T, lang: LanguageCode): T {
  if (Array.isArray(value)) return value.map((v) => localize(v, lang)) as T;
  if (isLangRecord(value)) return { [lang]: value[lang] ?? value.es } as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, localize(v, lang)])) as T;
  }
  return value;
}

export interface RouteLink {
  slug: string;
  title: string;
  metaDescription: string;
  image?: ArticleImage;
}

export interface RoutePageData {
  lang: Lang;
  /** Texts reduced to `lang` (see localize). */
  route: RouteContent;
  byline: string;
  breadcrumbHome: string;
  others: RouteLink[];
  head: PageHead;
}

async function routeLinks(lang: Lang): Promise<RouteLink[]> {
  const published = await publishedHeads();
  return ROUTE_PAGES.map((r) => {
    const now = published(r.slug, lang);
    return {
      image: r.heroImage
        ? { src: r.heroImage, credit: r.heroImageCredit, creditUrl: r.heroImageCreditUrl }
        : undefined,
      slug: r.slug,
      title: now?.title ?? r.heroTitle[lang] ?? r.heroTitle.es,
      metaDescription:
        now?.metaDescription ?? r.metaDescription[lang] ?? r.metaDescription.es,
    };
  });
}

function routeHead(route: RouteContent, lang: Lang, changedAt?: string): PageHead {
  const slug = route.slug;
  const langs: Lang[] = ["es", "en", "de", "it", "nl", "pl", "fr", "ru", "uk"];
  // Rendered in the visitor's language on the server, with that language's own
  // canonical (Spanish at the bare path, others at ?lang=xx) so every version can be indexed.
  const urlFor = (l: Lang) => (l === DEFAULT_LANGUAGE ? `${SITE}/rutas/${slug}` : `${SITE}/rutas/${slug}?lang=${l}`);
  const ogImage = route.heroImage ? `${SITE}${route.heroImage}` : `${SITE}/images/og-home.jpg`;
  const ogUrl = urlFor(lang);
  const metaTitle = route.metaTitle[lang] ?? route.metaTitle.es;
  const metaDescription = route.metaDescription[lang] ?? route.metaDescription.es;
  const heroTitle = route.heroTitle[lang] ?? route.heroTitle.es;
  const homeUrl = lang === DEFAULT_LANGUAGE ? `${SITE}/` : `${SITE}/?lang=${lang}`;
  const dates = META.routes[slug];
  const heroSize =
    route.heroImageSize ?? (route.heroImage ? META.images[route.heroImage] : undefined);
  return {
    meta: [
      { title: metaTitle },
      { name: "description", content: metaDescription },
      { property: "og:title", content: metaTitle },
      { property: "og:description", content: metaDescription },
      { property: "og:type", content: "article" },
      { property: "og:url", content: ogUrl },
      { property: "og:image", content: ogImage },
      ...(heroSize
        ? [
            { property: "og:image:width", content: String(heroSize.width) },
            { property: "og:image:height", content: String(heroSize.height) },
          ]
        : []),
      { property: "og:site_name", content: "Camper Retreat VLC" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: metaTitle },
      { name: "twitter:description", content: metaDescription },
      { name: "twitter:image", content: ogImage },
      ...langs.filter((l) => l !== lang).map((l) => ({
        property: "og:locale:alternate",
        content: l,
      })),
    ],
    links: [
      { rel: "canonical", href: ogUrl },
      { rel: "alternate", hrefLang: "x-default", href: urlFor(DEFAULT_LANGUAGE) },
      ...langs.map((l) => ({ rel: "alternate", hrefLang: l, href: urlFor(l) })),
    ],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify(
          articleSchema({
            url: ogUrl,
            headline: heroTitle,
            description: metaDescription,
            lang,
            datePublished: dates?.published,
            dateModified: (changedAt && dayOf(changedAt)) ?? dates?.modified ?? ROUTE_DATE_MODIFIED,
            images: articleImages(
              route.heroImage ? { src: route.heroImage, ...heroSize } : undefined,
              route.days.flatMap((d) => (d.image ? [{ src: d.image, ...(d.imageSize ?? META.images[d.image]) }] : [])),
            ),
            breadcrumb: [
              { name: guidesUi(lang).breadcrumbHome, item: homeUrl },
              { name: heroTitle, item: ogUrl },
            ],
            // FAQPage only for routes that have questions, in the page's language: the same
            // questions and answers the page shows (see "faq" in routes-content.ts).
            extra: route.faq?.length
              ? [
                  {
                    "@type": "FAQPage",
                    mainEntity: route.faq.map((f) => ({
                      "@type": "Question",
                      name: f.q[lang] ?? f.q.es,
                      acceptedAnswer: { "@type": "Answer", text: stripLinks(f.a[lang] ?? f.a.es) },
                    })),
                  },
                ]
              : undefined,
          }),
        ),
      },
    ],
  };
}

/** One route in one language; null when the slug does not exist. */
export const fetchRoutePage = createServerFn({ method: "GET" })
  .validator(validateSlug)
  .handler(async ({ data: { slug, lang } }): Promise<RoutePageData | null> => {
    const code = getRouteBySlug(slug);
    if (!code) return null;
    // Edited in the admin ("Статьи"), or the text of the code.
    const [edited, links] = await Promise.all([publishedArticle(slug), routeLinks(lang)]);
    const route = edited ? routeFromArticle(edited.content, code) : code;
    const byline = (route.byline ?? ROUTE_BYLINE)[lang] ?? (route.byline ?? ROUTE_BYLINE).es;
    return {
      lang,
      route: localize(route, lang),
      byline: edited ? bylineOn(byline, edited.at, lang) : byline,
      breadcrumbHome: guidesUi(lang).breadcrumbHome,
      others: links.filter((r) => r.slug !== slug),
      head: routeHead(route, lang, edited?.at),
    };
  });

/** Titles and descriptions of every route in one language, for /rutas. */
export const fetchRouteList = createServerFn({ method: "GET" })
  .validator(validateLang)
  .handler(async ({ data: { lang } }): Promise<{ lang: LanguageCode; routes: RouteLink[] }> => ({
    lang,
    routes: await routeLinks(lang),
  }));

/** The first days of the Costa Blanca route, for the home page of the design «Дорожный». */
export interface DayPhoto {
  title: string;
  image: string;
  alt: string;
}
export const fetchRouteDays = createServerFn({ method: "GET" })
  .validator(validateLang)
  .handler(async ({ data: { lang } }): Promise<DayPhoto[]> => {
    const slug = "costa-blanca";
    const code = ROUTE_PAGES.find((r) => r.slug === slug);
    if (!code) return [];
    const edited = await publishedArticle(slug);
    const route = edited ? routeFromArticle(edited.content, code) : code;
    // A photo with a licence line would need its credit here: the route's own photos do not.
    return route.days
      .filter((d) => d.image && !d.imageCredit)
      .slice(0, 3)
      .map((d) => ({
        title: d.title[lang] ?? d.title.es,
        image: d.image!,
        alt: d.altText?.[lang] ?? d.altText?.es ?? "",
      }));
  });

// ─── The admin ("Статьи") ────────────────────────────────────────────────────

/** An article as the code has it, in all languages: the owner's first edit starts from here. */
export interface ArticleSource {
  article: Article;
  /** A route: what the preview needs besides the edited texts. */
  route: RouteContent | null;
  byline: string;
}

export const fetchArticleSource = createServerFn({ method: "GET" })
  .validator(validateSlug)
  .handler(({ data: { slug } }): ArticleSource | null => {
    const route = getRouteBySlug(slug);
    if (route) {
      const byline = route.byline?.ru ?? ROUTE_BYLINE.ru;
      return { article: articleFromRoute(route), route, byline };
    }
    if (!GUIDE_SLUGS.includes(slug)) return null;
    const guides = Object.fromEntries(
      LANGUAGE_CODES.map((l) => [l, getGuide(l, slug)!]),
    ) as Record<LanguageCode, Guide>;
    return { article: articleFromGuide(guides), route: null, byline: "" };
  });
