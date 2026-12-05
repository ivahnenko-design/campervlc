import { createFileRoute, notFound, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowRight, MapPin, Lightbulb, ChevronLeft, BadgeCheck } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import {
  ROUTE_PAGES,
  getRouteBySlug,
  ROUTE_BYLINE,
  ROUTE_DATE_MODIFIED,
  type Lang,
  type RouteContent,
} from "@/data/routes-content";
import { RouteMap, hasRouteMap } from "@/components/RouteMap";
import { Img } from "@/components/Img";
import { DEFAULT_LANGUAGE, hrefWithLanguage, resolveLanguage } from "@/i18n/language";
import { articleImages, articleSchema } from "../../shared/article-schema.js";
import contentMeta from "@/data/content-meta.json";
import { guidesUi } from "@/data/guides";
import { PRACTICAL_GUIDES, routesUi } from "@/data/routes-index-ui";

// Publication / last-change dates per page (git) and photo sizes: scripts/content-meta.mjs.
const META = contentMeta as {
  routes: Record<string, { published: string; modified: string }>;
  images: Record<string, { width: number; height: number } | undefined>;
};

// Anchor text of the link back to the home page: the rental query people search in each language.
const HOME_ANCHOR: Record<Lang, string> = {
  es: "Alquiler de autocaravanas en Valencia",
  en: "Campervan and motorhome hire in Valencia",
  de: "Wohnmobil mieten in Valencia",
  it: "Noleggio camper a Valencia",
  nl: "Camper huren in Valencia",
  ru: "Аренда автодома в Валенсии",
  uk: "Оренда автодома у Валенсії",
};

// Extra link to a related guide, shown next to the home link on selected routes.
const RELATED_GUIDE: Partial<Record<string, { path: string; text: Record<Lang, string> }>> = {
  "costa-blanca": {
    path: "/guias/alquiler-autocaravanas-alicante",
    text: {
      es: "¿Vives en Alicante o quieres empezar por allí? Lee cómo alquilar una autocaravana para Alicante y la Costa Blanca.",
      en: "Do you live in Alicante or want to start your trip there? Read how to rent a motorhome for Alicante and the Costa Blanca.",
      de: "Wohnst du in Alicante oder möchtest du dort starten? Lies, wie du ein Wohnmobil für Alicante und die Costa Blanca mietest.",
      it: "Vivi ad Alicante o vuoi iniziare da lì? Leggi come noleggiare un camper per Alicante e la Costa Blanca.",
      nl: "Woon je in Alicante of wil je daar beginnen? Lees hoe je een camper huurt voor Alicante en de Costa Blanca.",
      ru: "Живёте в Аликанте или хотите начать поездку оттуда? Прочитайте, как арендовать автодом для Аликанте и Коста-Бланки.",
      uk: "Живете в Аліканте або хочете почати подорож звідти? Прочитайте, як орендувати автобудинок для Аліканте та Коста-Бланки.",
    },
  },
};

export const Route = createFileRoute("/rutas/$slug")({
  head: ({ params }) => {
    const route = getRouteBySlug(params.slug);
    if (!route) return { meta: [{ title: "Ruta no encontrada" }] };
    const base = "https://campervlc.com";
    const langs: Lang[] = ["es", "en", "de", "it", "nl", "ru", "uk"];
    // Rendered in the visitor's language on the server, with that language's own
    // canonical (Spanish at the bare path, others at ?lang=xx) so every version can be indexed.
    const lang = resolveLanguage() as Lang;
    const urlFor = (l: Lang) => (l === DEFAULT_LANGUAGE ? `${base}/rutas/${params.slug}` : `${base}/rutas/${params.slug}?lang=${l}`);
    const ogImage = route.heroImage ? `${base}${route.heroImage}` : `${base}/images/og-home.jpg`;
    const ogUrl = urlFor(lang);
    const metaTitle = route.metaTitle[lang] ?? route.metaTitle.es;
    const metaDescription = route.metaDescription[lang] ?? route.metaDescription.es;
    const heroTitle = route.heroTitle[lang] ?? route.heroTitle.es;
    const homeUrl = lang === DEFAULT_LANGUAGE ? `${base}/` : `${base}/?lang=${lang}`;
    const dates: { published: string; modified: string } | undefined = META.routes[params.slug];
    const heroSize = route.heroImage ? META.images[route.heroImage] : undefined;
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
        ...langs.map((l) => ({
          rel: "alternate",
          hrefLang: l,
          href: urlFor(l),
        })),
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
              dateModified: dates?.modified ?? ROUTE_DATE_MODIFIED,
              images: articleImages(
                route.heroImage ? { src: route.heroImage, ...heroSize } : undefined,
                route.days.flatMap((d) => (d.image ? [{ src: d.image, ...META.images[d.image] }] : [])),
              ),
              breadcrumb: [
                { name: guidesUi(lang).breadcrumbHome, item: homeUrl },
                { name: heroTitle, item: ogUrl },
              ],
            }),
          ),
        },
      ],
    };
  },
  loader: ({ params }) => {
    const route = getRouteBySlug(params.slug);
    if (!route) throw notFound();
    return route;
  },
  component: RoutePageComponent,
  notFoundComponent: () => (
    <div className="bg-background text-foreground min-h-screen flex items-center justify-center">
      <p className="text-muted-foreground">Ruta no encontrada.</p>
    </div>
  ),
});

function RoutePageComponent() {
  const { i18n } = useTranslation();
  // The loader throws notFound() when the slug is unknown, so by the time this
  // renders the route is always present; the cast narrows it for TypeScript.
  const route = Route.useLoaderData() as RouteContent;
  const lang = (i18n.language?.slice(0, 2) as Lang) ?? "es";

  const t = <T extends Record<Lang, string>>(field: T): string =>
    field[lang] ?? field.es;

  return (
    <div className="bg-background text-foreground min-h-screen">
      <Navbar />

      {/* Hero */}
      <section className="relative pt-32 pb-20 sm:pt-40 sm:pb-28 border-b border-border/40">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary transition-colors mb-8"
          >
            <ChevronLeft className="h-4 w-4" />
            {lang === "ru" ? "На главную" : lang === "uk" ? "На головну" : lang === "de" ? "Startseite" : lang === "it" ? "Homepage" : lang === "nl" ? "Terug" : lang === "en" ? "Home" : "Inicio"}
          </Link>

          <div className="flex items-center gap-2 text-sm text-primary/80 mb-4">
            <MapPin className="h-4 w-4" />
            <span>Valencia, España</span>
          </div>

          <h1 className="font-display text-3xl sm:text-5xl lg:text-6xl text-foreground leading-tight text-balance">
            {t(route.heroTitle)}
          </h1>
          <p className="mt-5 text-lg text-muted-foreground">{t(route.heroSubtitle)}</p>

          <p className="mt-5 flex items-start gap-1.5 text-xs text-muted-foreground/70">
            <BadgeCheck className="h-3.5 w-3.5 shrink-0 mt-px text-primary/60" aria-hidden="true" />
            <span>{route.byline ? t(route.byline) : (ROUTE_BYLINE[lang] ?? ROUTE_BYLINE.es)}</span>
          </p>
        </div>
      </section>

      {/* Hero photo */}
      {route.heroImage ? (
        <div className="relative w-full aspect-[16/6] overflow-hidden border-b border-border/40">
          <Img
            src={route.heroImage}
            sizes="100vw"
            alt={t(route.heroTitle)}
            width={1920}
            height={720}
            loading="eager"
            fetchPriority="high"
            className="w-full h-full object-cover"
          />
          {route.heroImageCredit && <PhotoCredit text={route.heroImageCredit} href={route.heroImageCreditUrl} overlay />}
        </div>
      ) : hasRouteMap(route.slug) ? null : (
        <div
          className="route-photo-placeholder w-full aspect-[16/6] bg-surface border-b border-border/40 flex items-center justify-center text-muted-foreground/30 text-sm"
          data-photo={route.heroPhotoSlot ?? `hero-${route.slug}`}
        >
          [ foto principal ]
        </div>
      )}

      <main className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-16 sm:py-24">

        {/* Intro */}
        <p className="text-base sm:text-lg text-muted-foreground leading-relaxed mb-16 max-w-3xl">
          {t(route.intro)}
        </p>

        {/* Interactive map: route line, stops, motorhome areas, water and waste points */}
        <RouteMap slug={route.slug} lang={lang} />

        {/* Day-by-day */}
        <div className="space-y-20">
          {route.days.map((day, i) => (
            <section key={i}>
              <h2 className="font-display text-2xl sm:text-3xl text-foreground mb-4">
                {t(day.title)}
              </h2>
              <p className="text-muted-foreground leading-relaxed mb-6">{t(day.text)}</p>
              {day.image ? (
                <figure>
                  <div className="w-full aspect-[16/7] overflow-hidden rounded-2xl border border-border/60">
                    <Img
                      src={day.image}
                      sizes="(min-width: 896px) 832px, 100vw"
                      alt={day.altText ? t(day.altText) : t(day.title)}
                      width={1200}
                      height={525}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  {day.imageCredit && <PhotoCredit text={day.imageCredit} href={day.imageCreditUrl} />}
                </figure>
              ) : hasRouteMap(route.slug) ? null : (
                <div
                  className="route-photo-placeholder w-full aspect-[16/7] rounded-2xl bg-surface border border-border/60 flex items-center justify-center text-muted-foreground/30 text-sm"
                  data-photo={day.photoSlot}
                >
                  [ foto: {day.photoSlot} ]
                </div>
              )}
            </section>
          ))}
        </div>

        {/* Tips */}
        {route.tips.length > 0 && (
          <section className="mt-20">
            <h2 className="font-display text-2xl sm:text-3xl text-foreground mb-6 flex items-center gap-2">
              <Lightbulb className="h-6 w-6 text-primary" />
              {lang === "ru" ? "Практические советы" : lang === "uk" ? "Практичні поради" : lang === "de" ? "Praktische Tipps" : lang === "it" ? "Consigli pratici" : lang === "nl" ? "Praktische tips" : lang === "en" ? "Practical tips" : "Consejos prácticos"}
            </h2>
            <ul className="space-y-3">
              {route.tips.map((item, i) => (
                <li key={i} className="flex items-start gap-3 rounded-xl border border-border/60 bg-surface p-4 text-sm text-muted-foreground">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                    {i + 1}
                  </span>
                  {t(item.tip)}
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* CTA */}
        <div className="mt-20 rounded-2xl border border-primary/30 bg-gradient-to-br from-primary/5 via-surface to-coral/5 p-8 sm:p-12 text-center">
          <h2 className="font-display text-2xl sm:text-3xl text-foreground mb-3">
            {lang === "ru" ? "Готовы к путешествию?" : lang === "uk" ? "Готові до подорожі?" : lang === "de" ? "Bereit für die Reise?" : lang === "it" ? "Pronti per il viaggio?" : lang === "nl" ? "Klaar voor de reis?" : lang === "en" ? "Ready for your trip?" : "¿Listo para el viaje?"}
          </h2>
          <p className="text-muted-foreground mb-4 max-w-lg mx-auto">
            {lang === "ru" ? "Забронируйте свои даты в Валенсии и отправляйтесь в путь." : lang === "uk" ? "Забронюйте свої дати у Валенсії та вирушайте в дорогу." : lang === "de" ? "Buche dein Wohnmobil in Valencia und mach dich auf den Weg." : lang === "it" ? "Prenota il tuo camper a Valencia e mettiti in viaggio." : lang === "nl" ? "Boek je camper in Valencia en ga op pad." : lang === "en" ? "Book your campervan in Valencia and hit the road." : "Alquiler autocaravana Valencia — reserva tu autocaravana y ponte en ruta."}
          </p>
          <p className="text-muted-foreground mb-8 max-w-xl mx-auto text-sm">
            {t(route.ctaText)}
          </p>
          <p className="mb-8 text-sm">
            <a href={hrefWithLanguage("/", i18n.language)} className="text-primary underline underline-offset-4 hover:brightness-110">
              {HOME_ANCHOR[lang] ?? HOME_ANCHOR.es}
            </a>
          </p>
          {RELATED_GUIDE[route.slug] && (
            <p className="mb-8 text-sm">
              <a
                href={hrefWithLanguage(RELATED_GUIDE[route.slug]!.path, i18n.language)}
                className="text-primary underline underline-offset-4 hover:brightness-110"
              >
                {RELATED_GUIDE[route.slug]!.text[lang] ?? RELATED_GUIDE[route.slug]!.text.es}
              </a>
            </p>
          )}
          <a
            href={hrefWithLanguage("/#booking", i18n.language)}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground glow-amber hover:brightness-110 transition"
          >
            {t(route.ctaButton)} <ArrowRight className="h-4 w-4" />
          </a>
        </div>

        {/* Links to the other routes and the practical guides: no route page depends on the home page alone. */}
        <nav className="mt-16 grid gap-10 sm:grid-cols-2">
          <div>
            <h2 className="font-display text-xl text-foreground mb-4">{routesUi(lang).otherRoutes}</h2>
            <ul className="space-y-2 text-sm">
              {ROUTE_PAGES.filter((r) => r.slug !== route.slug).map((r) => (
                <li key={r.slug}>
                  <Link to="/rutas/$slug" params={{ slug: r.slug }} className="text-primary underline-offset-4 hover:underline">
                    {r.heroTitle[lang] ?? r.heroTitle.es}
                  </Link>
                </li>
              ))}
              <li>
                <Link to="/rutas" className="text-muted-foreground underline-offset-4 hover:underline">
                  {routesUi(lang).allRoutes} →
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <h2 className="font-display text-xl text-foreground mb-4">{routesUi(lang).beforeYouGo}</h2>
            <ul className="space-y-2 text-sm">
              {PRACTICAL_GUIDES.map((g) => (
                <li key={g.slug}>
                  <Link to="/guias/$slug" params={{ slug: g.slug }} className="text-primary underline-offset-4 hover:underline">
                    {g.text[lang] ?? g.text.es}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </nav>
      </main>

      <Footer />
    </div>
  );
}

/** Attribution line for CC BY / BY-SA photos. */
function PhotoCredit({ text, href, overlay }: { text: string; href?: string; overlay?: boolean }) {
  const cls = overlay
    ? "absolute bottom-2 right-3 rounded bg-background/70 px-2 py-0.5 text-[11px] text-foreground/80 backdrop-blur"
    : "mt-2 text-right text-[11px] text-muted-foreground";
  const label = `Foto: ${text}`;
  return href ? (
    <figcaption className={cls}>
      <a href={href} target="_blank" rel="noopener noreferrer license" className="hover:text-primary">{label}</a>
    </figcaption>
  ) : (
    <figcaption className={cls}>{label}</figcaption>
  );
}
