import { RouteMap, hasRouteMap } from "@/components/RouteMap";
import { ServicePlaces } from "@/components/ServicePlaces";
import type { PlaceFilter } from "@/data/service-places";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowRight, ChevronLeft } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { SeasonCalendar } from "@/components/SeasonCalendar";
import { guidePhoto } from "@/data/guide-photos";
import { Img } from "@/components/Img";
import { hrefWithLanguage, resolveLanguage } from "@/i18n/language";
import { fetchGuidePage, type GuidePageData } from "@/lib/content.functions";
import { LinkedText } from "@/components/LinkedText";

// Guides that show the checked list of service points, with the filters on at opening.
const PLACES_LIST: Record<string, PlaceFilter[]> = {
  "areas-autocaravanas-valencia": [],
  "vaciar-aguas-autocaravana-valencia": ["black"],
  "pernoctar-autocaravana-normas": ["night"],
};

export const Route = createFileRoute("/guias/$slug")({
  // The guide in the page's language, read on the server (src/lib/content.functions.ts);
  // head() uses the title, canonical, hreflang and JSON-LD built there.
  loader: async ({ params }) => {
    const data = await fetchGuidePage({ data: { slug: params.slug, lang: resolveLanguage() } });
    if (!data) throw notFound();
    return data;
  },
  head: ({ loaderData }) => loaderData?.head ?? { meta: [{ title: "Guía no encontrada" }] },
  component: GuidePage,
  notFoundComponent: () => (
    <div className="bg-background text-foreground min-h-screen flex items-center justify-center">
      <p className="text-muted-foreground">Guía no encontrada.</p>
    </div>
  ),
});

function GuidePage() {
  const { i18n } = useTranslation();
  const { slug, lang, ui, guide, others } = Route.useLoaderData() as GuidePageData;
  const hero = guidePhoto(guide.heroImage);

  return (
    <div className="bg-background text-foreground min-h-screen">
      <Navbar />
      <main className="mx-auto w-full px-4 sm:px-6 lg:w-[90%] lg:px-0 pt-28 pb-20 sm:pt-36">
        <Link
          to="/guias"
          className="mb-8 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary transition-colors"
        >
          <ChevronLeft className="h-4 w-4" />
          {ui.allGuides}
        </Link>

        <article>
          <h1 className="font-display text-3xl sm:text-5xl text-foreground leading-tight text-balance">
            {guide.h1}
          </h1>
          <p className="mt-3 text-xs text-muted-foreground">
            {ui.updated}: {guide.updated}
          </p>
          {hero && (
            <figure className="mt-8">
              <div className="w-full aspect-[16/9] overflow-hidden rounded-2xl border border-border/60">
                <Img
                  src={hero.src}
                  // The photo spans the 90% column; phones take the 960px copy.
                  sizes="(min-width: 1024px) 90vw, (min-width: 480px) 100vw, 300px"
                  alt={guide.h1}
                  width={hero.width}
                  height={hero.height}
                  loading="eager"
                  fetchPriority="high"
                  className="w-full h-full object-cover"
                />
              </div>
              {hero.credit && <PhotoCredit text={hero.credit} href={hero.creditUrl} />}
            </figure>
          )}
          <p className="mt-6 text-base sm:text-lg leading-relaxed text-muted-foreground">
            {guide.intro}
          </p>

          {slug === "mejor-epoca-autocaravana-valencia" && (
            <SeasonCalendar year={2027} lang={lang} />
          )}
          {hasRouteMap(slug) && (
            <div className="mt-10">
              <RouteMap slug={slug} lang={lang} area />
            </div>
          )}
          {PLACES_LIST[slug] && <ServicePlaces lang={lang} initial={PLACES_LIST[slug]} />}

          {guide.sections.map((s) => {
            const photo = guidePhoto(s.image);
            return (
              <section key={s.h2} className="mt-12">
                <h2 className="font-display text-2xl sm:text-3xl text-foreground mb-4">{s.h2}</h2>
                {s.paragraphs.map((p) => (
                  <p key={p} className="mb-4 leading-relaxed text-foreground/85">
                    <LinkedText text={p} lang={lang} />
                  </p>
                ))}
                {s.list && s.list.length > 0 && (
                  <ul className="mt-2 list-disc space-y-1.5 pl-5 text-foreground/85 marker:text-primary/70">
                    {s.list.map((item) => (
                      <li key={item}>
                        <LinkedText text={item} lang={lang} />
                      </li>
                    ))}
                  </ul>
                )}
                {s.links && s.links.length > 0 && (
                  <ul className="mt-4 space-y-1.5">
                    {s.links.map((l) => (
                      <li key={l.href}>
                        <a
                          href={hrefWithLanguage(l.href, lang)}
                          className="inline-flex items-center gap-1.5 text-primary underline-offset-4 hover:underline"
                        >
                          <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                          {l.text}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
                {photo && (
                  <figure className="mt-6">
                    <div className="w-full aspect-[16/9] overflow-hidden rounded-2xl border border-border/60">
                      <Img
                        src={photo.src}
                        sizes="(min-width: 768px) 768px, 100vw"
                        alt={s.h2}
                        width={photo.width}
                        height={photo.height}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    {photo.credit && <PhotoCredit text={photo.credit} href={photo.creditUrl} />}
                  </figure>
                )}
              </section>
            );
          })}

          <section className="mt-14">
            <h2 className="font-display text-2xl sm:text-3xl text-foreground mb-5">
              {ui.faqTitle}
            </h2>
            <div className="space-y-3">
              {guide.faq.map((f) => (
                <details
                  key={f.q}
                  className="group rounded-xl border border-border/60 bg-surface p-4"
                >
                  <summary className="cursor-pointer font-medium text-foreground">{f.q}</summary>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.a}</p>
                </details>
              ))}
            </div>
          </section>

          <div className="mt-16 rounded-2xl border border-primary/30 bg-gradient-to-br from-primary/5 via-surface to-coral/5 p-8 text-center">
            <p className="mb-6 text-muted-foreground">{guide.cta.text}</p>
            <a
              href={hrefWithLanguage("/#booking", i18n.language)}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground glow-amber hover:brightness-110 transition"
            >
              {guide.cta.button} <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </article>

        <nav className="mt-14 border-t border-border/40 pt-8" aria-label={ui.moreGuides}>
          <h2 className="mb-3 text-sm uppercase tracking-[0.2em] text-muted-foreground">
            {ui.moreGuides}
          </h2>
          <ul className="space-y-2">
            {others.map((g) => (
              <li key={g.slug}>
                <Link
                  to="/guias/$slug"
                  params={{ slug: g.slug }}
                  className="text-primary hover:underline"
                >
                  {g.h1}
                </Link>
              </li>
            ))}
            <li>
              <Link
                to="/rutas/$slug"
                params={{ slug: "costa-blanca" }}
                className="text-primary hover:underline"
              >
                {ui.routes}
              </Link>
            </li>
          </ul>
        </nav>
      </main>
      <Footer />
    </div>
  );
}

function PhotoCredit({ text, href }: { text: string; href?: string }) {
  const cls = "mt-2 text-right text-[11px] text-muted-foreground";
  const label = `Foto: ${text}`;
  return href ? (
    <figcaption className={cls}>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer license"
        className="hover:text-primary"
      >
        {label}
      </a>
    </figcaption>
  ) : (
    <figcaption className={cls}>{label}</figcaption>
  );
}
