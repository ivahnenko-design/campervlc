import { createFileRoute, notFound, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowRight, MapPin, Lightbulb, ChevronLeft, BadgeCheck, ClipboardCheck } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import type { Lang } from "@/data/routes-content";
import { RouteMap, hasRouteMap } from "@/components/RouteMap";
import { Img } from "@/components/Img";
import { hrefWithLanguage, resolveLanguage } from "@/i18n/language";
import { PRACTICAL_GUIDES, routesUi } from "@/data/routes-index-ui";
import { fetchRoutePage, type RoutePageData } from "@/lib/content.functions";
import { LinkedText } from "@/components/LinkedText";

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

// Headings of the "check before you go" block and the questions block (only routes that have them).
const CHECK_BEFORE_TITLE: Record<Lang, string> = {
  es: "Qué comprobar antes de salir",
  en: "What to check before you go",
  de: "Was du vor der Abfahrt prüfen solltest",
  it: "Cosa controllare prima di partire",
  nl: "Wat je voor vertrek moet controleren",
  ru: "Что проверить перед поездкой",
  uk: "Що перевірити перед поїздкою",
};
const FAQ_TITLE: Record<Lang, string> = {
  es: "Preguntas frecuentes",
  en: "Frequently asked questions",
  de: "Häufige Fragen",
  it: "Domande frequenti",
  nl: "Veelgestelde vragen",
  ru: "Частые вопросы",
  uk: "Часті запитання",
};

export const Route = createFileRoute("/rutas/$slug")({
  // The route in the page's language, read on the server (src/lib/content.functions.ts);
  // head() uses the title, canonical, hreflang and JSON-LD built there.
  loader: async ({ params }) => {
    const data = await fetchRoutePage({ data: { slug: params.slug, lang: resolveLanguage() } });
    if (!data) throw notFound();
    return data;
  },
  head: ({ loaderData }) => loaderData?.head ?? { meta: [{ title: "Ruta no encontrada" }] },
  component: RoutePageComponent,
  notFoundComponent: () => (
    <div className="bg-background text-foreground min-h-screen flex items-center justify-center">
      <p className="text-muted-foreground">Ruta no encontrada.</p>
    </div>
  ),
});

function RoutePageComponent() {
  const { i18n } = useTranslation();
  // Texts come reduced to the page's language (`lang`); the loader throws
  // notFound() for an unknown slug, so the route is always present here.
  const { route, lang, byline, others } = Route.useLoaderData() as RoutePageData;

  const t = <T extends Record<Lang, string>>(field: T): string =>
    field[lang] ?? field.es;

  return (
    <div className="bg-background text-foreground min-h-screen">
      <Navbar />

      {/* Hero */}
      <section className="relative pt-32 pb-20 sm:pt-40 sm:pb-28 border-b border-border/40">
        <div className="mx-auto w-full px-4 sm:px-6 lg:w-[90%] lg:px-0">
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

          <p className="mt-5 flex items-start gap-1.5 text-xs text-muted-foreground">
            <BadgeCheck className="h-3.5 w-3.5 shrink-0 mt-px text-primary/60" aria-hidden="true" />
            <span>{byline}</span>
          </p>
        </div>
      </section>

      {/* Hero photo */}
      {route.heroImage ? (
        <div className="relative w-full aspect-[16/6] overflow-hidden border-b border-border/40">
          <Img
            src={route.heroImage}
            // Phones: a 3x screen takes the 960px copy, not the 1600px one.
            sizes="(min-width: 640px) 100vw, 300px"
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

      <main className="mx-auto w-full px-4 sm:px-6 lg:w-[90%] lg:px-0 py-16 sm:py-24">

        {/* Intro */}
        <p className="text-base sm:text-lg text-muted-foreground leading-relaxed mb-16 max-w-3xl">
          <LinkedText text={t(route.intro)} lang={lang} />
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
              <p className="text-muted-foreground leading-relaxed mb-6"><LinkedText text={t(day.text)} lang={lang} /></p>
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
                  <span><LinkedText text={t(item.tip)} lang={lang} /></span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* What to check before leaving (bookings, opening hours, overnight bans) */}
        {route.checkBefore && (
          <section className="mt-20">
            <h2 className="font-display text-2xl sm:text-3xl text-foreground mb-6 flex items-center gap-2">
              <ClipboardCheck className="h-6 w-6 text-primary" />
              {CHECK_BEFORE_TITLE[lang] ?? CHECK_BEFORE_TITLE.es}
            </h2>
            <p className="rounded-xl border border-border/60 bg-surface p-4 text-sm text-muted-foreground leading-relaxed">
              <LinkedText text={t(route.checkBefore)} lang={lang} />
            </p>
          </section>
        )}

        {/* Frequently asked questions. Plain HTML, no JS: every answer is in the page source.
            The same questions go into the FAQPage JSON-LD (routeHead in src/lib/content.functions.ts). */}
        {route.faq && route.faq.length > 0 && (
          <section className="mt-20">
            <h2 className="font-display text-2xl sm:text-3xl text-foreground mb-6">
              {FAQ_TITLE[lang] ?? FAQ_TITLE.es}
            </h2>
            <div className="divide-y divide-border/50 rounded-2xl border border-border/60 bg-surface">
              {route.faq.map((item, i) => (
                <div key={i} className="px-5 py-4">
                  <h3 className="font-display text-base sm:text-lg text-foreground">{t(item.q)}</h3>
                  <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{t(item.a)}</p>
                </div>
              ))}
            </div>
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
              {others.map((r) => (
                <li key={r.slug}>
                  <Link to="/rutas/$slug" params={{ slug: r.slug }} className="text-primary underline-offset-4 hover:underline">
                    {r.title}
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
