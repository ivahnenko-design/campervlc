// JSON-LD for the editorial pages (route guides /rutas/<slug> and guides
// /guias/<slug>): one Article and its BreadcrumbList in a single @graph.
// Plain JS so node --test can check it; the pages call it from head().

export const SITE = "https://campervlc.com";
export const LOGO = `${SITE}/logo.png`;
const BRAND = "Camper Retreat VLC";

/** Google Article: at most this many images; wide ones (>= 1200 px) preferred. */
const MAX_IMAGES = 3;
export const MIN_WIDE = 1200;

const organization = () => ({
  "@type": "Organization",
  name: BRAND,
  url: `${SITE}/`,
  logo: { "@type": "ImageObject", url: LOGO, width: 512, height: 512 },
});

const absolute = (src) => (/^https?:\/\//.test(src) ? src : `${SITE}${src.startsWith("/") ? "" : "/"}${src}`);

/**
 * Article images: the hero first (it is the page's og:image), then the widest
 * other photos of at least MIN_WIDE px, up to MAX_IMAGES.
 * @param {{ src: string, width?: number, height?: number } | undefined} hero
 * @param {{ src: string, width?: number, height?: number }[]} others
 */
export function articleImages(hero, others = []) {
  const seen = new Set();
  const list = [];
  const add = (img) => {
    if (!img?.src || seen.has(img.src) || list.length >= MAX_IMAGES) return;
    seen.add(img.src);
    list.push(img);
  };
  add(hero);
  others
    .filter((img) => (img.width ?? 0) >= MIN_WIDE)
    .sort((a, b) => (b.width ?? 0) - (a.width ?? 0))
    .forEach(add);
  return list.map((img) => ({
    "@type": "ImageObject",
    url: absolute(img.src),
    ...(img.width && img.height ? { width: img.width, height: img.height } : {}),
  }));
}

/**
 * @param {{
 *   url: string,                 // canonical URL of this language version
 *   headline: string,
 *   description: string,
 *   lang: string,
 *   datePublished?: string,
 *   dateModified?: string,
 *   images?: object[],           // from articleImages()
 *   breadcrumb: { name: string, item: string }[], // home ... this page
 *   extra?: object[],            // more @graph nodes (e.g. the guide's FAQPage)
 * }} p
 */
export function articleSchema(p) {
  // Never let dateModified fall before datePublished.
  const published = p.datePublished;
  const modified = p.dateModified && published && p.dateModified < published ? published : p.dateModified;
  const article = {
    "@type": "Article",
    "@id": `${p.url}#article`,
    headline: p.headline,
    description: p.description,
    inLanguage: p.lang,
    ...(p.images?.length ? { image: p.images } : {}),
    ...(published ? { datePublished: published } : {}),
    ...(modified ? { dateModified: modified } : {}),
    author: organization(),
    publisher: organization(),
    url: p.url,
    mainEntityOfPage: { "@type": "WebPage", "@id": p.url },
    isPartOf: { "@type": "WebSite", name: BRAND, url: `${SITE}/` },
  };
  const breadcrumb = {
    "@type": "BreadcrumbList",
    itemListElement: p.breadcrumb.map((b, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: b.name,
      item: b.item,
    })),
  };
  return { "@context": "https://schema.org", "@graph": [article, breadcrumb, ...(p.extra ?? [])] };
}
