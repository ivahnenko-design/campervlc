// Articles between their two forms: as the pages read them (a guide per language, a route) and
// as the owner edits them in the admin (shared/article-content.js).
// No "@/" imports at run time, so `node --test` can open this file.
import type { Guide } from "@/data/guides";
import type { GuidePhoto } from "@/data/guide-photos";
import type { Lang, RouteContent } from "@/data/routes-content";
import type { Article, ArticlePhoto, ArticleText } from "../../shared/article-content.js";

const LANGS: Lang[] = ["es", "en", "de", "it", "nl", "pl", "fr", "ru", "uk"];

/** A guide of the code: one object per language, the same structure in all of them. */
export function articleFromGuide(guides: Record<Lang, Guide>): Article {
  const text = (pick: (g: Guide) => string) =>
    Object.fromEntries(LANGS.map((l) => [l, pick(guides[l])])) as ArticleText;
  const g = guides.es;
  const photo = (code: Guide["heroImage"]): ArticlePhoto | null =>
    typeof code === "string" ? { code } : null;
  return {
    photo: photo(g.heroImage),
    title: text((x) => x.h1),
    metaTitle: text((x) => x.metaTitle),
    metaDescription: text((x) => x.metaDescription),
    intro: text((x) => x.intro),
    blocks: g.sections.map((s, i) => ({
      title: text((x) => x.sections[i].h2),
      paragraphs: s.paragraphs.map((_, n) => text((x) => x.sections[i].paragraphs[n])),
      list: (s.list || []).map((_, n) => text((x) => x.sections[i].list![n])),
      links: (s.links || []).map((l, n) => ({
        href: l.href,
        text: text((x) => x.sections[i].links![n].text),
      })),
      photo: photo(s.image),
    })),
    tips: [],
    faq: g.faq.map((_, i) => ({ q: text((x) => x.faq[i].q), a: text((x) => x.faq[i].a) })),
    ctaText: text((x) => x.cta.text),
    ctaButton: text((x) => x.cta.button),
  };
}

const guideImage = (p: ArticlePhoto | null): string | GuidePhoto | undefined => {
  if (!p) return undefined;
  if ("code" in p) return p.code;
  return { src: p.src, width: p.w || 1600, height: p.h || 900 };
};

/** Month and year of the last change, as the guides write it. */
export const updatedOn = (at: string, lang: Lang) =>
  new Intl.DateTimeFormat(lang === "en" ? "en-GB" : lang, {
    month: "long",
    year: "numeric",
    timeZone: "Europe/Madrid",
  })
    .format(new Date(at))
    .replace(/\s*[гр]\.$/, "");

/** The line under a route title ends with ": <month>": the month of the owner's publication. */
export const bylineOn = (byline: string, at: string, lang: Lang) =>
  byline.replace(/: [^:]*$/, `: ${updatedOn(at, lang)}`);

/** The day in Spain, for search engines. */
export const dayOf = (at: string) =>
  new Date(at).toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });

/** A language still without translation (a draft in the preview) falls back to the Russian. */
export function guideFromArticle(a: Article, lang: Lang, at: string): Guide {
  const t = (x: ArticleText) => x[lang] || x.ru;
  const hero = guideImage(a.photo);
  return {
    metaTitle: t(a.metaTitle),
    metaDescription: t(a.metaDescription),
    h1: t(a.title),
    ...(hero ? { heroImage: hero } : {}),
    intro: t(a.intro),
    updated: updatedOn(at, lang),
    sections: a.blocks.map((b) => {
      const image = guideImage(b.photo);
      return {
        h2: t(b.title),
        paragraphs: b.paragraphs.map(t),
        ...(b.list.length ? { list: b.list.map(t) } : {}),
        ...(image ? { image } : {}),
        ...(b.links.length
          ? { links: b.links.map((l) => ({ href: l.href, text: t(l.text) })) }
          : {}),
      };
    }),
    faq: a.faq.map((f) => ({ q: t(f.q), a: t(f.a) })),
    cta: { text: t(a.ctaText), button: t(a.ctaButton) },
  };
}

const sitePhoto = (src?: string, credit?: string, creditUrl?: string): ArticlePhoto | null =>
  src ? { src, ...(credit ? { credit } : {}), ...(creditUrl ? { creditUrl } : {}) } : null;

export function articleFromRoute(r: RouteContent): Article {
  return {
    photo: sitePhoto(r.heroImage, r.heroImageCredit, r.heroImageCreditUrl),
    title: r.heroTitle,
    lead: r.heroSubtitle,
    metaTitle: r.metaTitle,
    metaDescription: r.metaDescription,
    intro: r.intro,
    blocks: r.days.map((d) => ({
      title: d.title,
      paragraphs: [d.text],
      list: [],
      links: [],
      photo: sitePhoto(d.image, d.imageCredit, d.imageCreditUrl),
      ...(d.altText && d.image ? { alt: d.altText } : {}),
    })),
    tips: r.tips.map((x) => x.tip),
    ...(r.checkBefore ? { check: r.checkBefore } : {}),
    faq: r.faq || [],
    ctaText: r.ctaText,
    ctaButton: r.ctaButton,
  };
}

/** An article saved before a language was added shows English there, not the owner's Russian. */
const textIn = (x: ArticleText, l: Lang) => x[l] || (l === "ru" ? x.ru : x.en || x.es || x.ru);
const full = (x: ArticleText) =>
  Object.fromEntries(LANGS.map((l) => [l, textIn(x, l)])) as Record<Lang, string>;

/** `code`: the route of the code; what the admin does not edit (byline, slots) stays from it. */
export function routeFromArticle(a: Article, code: RouteContent): RouteContent {
  const { heroImage: _i, heroImageCredit: _c, heroImageCreditUrl: _u, ...rest } = code;
  const { checkBefore: _b, faq: _f, ...kept } = rest;
  const p = a.photo && "src" in a.photo ? a.photo : null;
  return {
    ...kept,
    metaTitle: full(a.metaTitle),
    metaDescription: full(a.metaDescription),
    heroTitle: full(a.title),
    heroSubtitle: full(a.lead || a.title),
    ...(p ? { heroImage: p.src } : {}),
    ...(p?.w && p.h ? { heroImageSize: { width: p.w, height: p.h } } : {}),
    ...(p?.credit ? { heroImageCredit: p.credit } : {}),
    ...(p?.creditUrl ? { heroImageCreditUrl: p.creditUrl } : {}),
    intro: full(a.intro),
    days: a.blocks.map((b, i) => {
      const d = b.photo && "src" in b.photo ? b.photo : null;
      const text = Object.fromEntries(
        LANGS.map((l) => [l, b.paragraphs.map((x) => textIn(x, l)).join(" ")]),
      ) as Record<Lang, string>;
      return {
        title: full(b.title),
        text,
        photoSlot: code.days[i]?.photoSlot || `dia-${i + 1}`,
        ...(d ? { image: d.src } : {}),
        ...(d?.w && d.h ? { imageSize: { width: d.w, height: d.h } } : {}),
        ...(d?.credit ? { imageCredit: d.credit } : {}),
        ...(d?.creditUrl ? { imageCreditUrl: d.creditUrl } : {}),
        ...(d && b.alt ? { altText: full(b.alt) } : {}),
      };
    }),
    tips: a.tips.map((tip) => ({ tip: full(tip) })),
    ...(a.check ? { checkBefore: full(a.check) } : {}),
    ...(a.faq.length ? { faq: a.faq.map((f) => ({ q: full(f.q), a: full(f.a) })) } : {}),
    ctaText: full(a.ctaText),
    ctaButton: full(a.ctaButton),
  };
}
