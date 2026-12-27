import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { PhotoIndex } from "@/components/PhotoIndex";
import { useDesign } from "@/lib/design";
import { guidesUi } from "@/data/guides-ui";
import { fetchGuideList } from "@/lib/content.functions";
import {
  DEFAULT_LANGUAGE,
  LANGUAGE_CODES,
  LANGUAGE_QUERY_PARAM,
  resolveLanguage,
  type LanguageCode,
} from "@/i18n/language";

const SITE = "https://campervlc.com";
const urlFor = (lang: LanguageCode) =>
  lang === DEFAULT_LANGUAGE ? `${SITE}/guias` : `${SITE}/guias?${LANGUAGE_QUERY_PARAM}=${lang}`;

export const Route = createFileRoute("/guias/")({
  head: () => {
    const lang = resolveLanguage();
    const ui = guidesUi(lang);
    return {
      meta: [
        { title: `${ui.indexTitle} | Camper Retreat VLC` },
        { name: "description", content: ui.indexDescription },
        { property: "og:title", content: ui.indexTitle },
        { property: "og:description", content: ui.indexDescription },
        { property: "og:url", content: urlFor(lang) },
      ],
      links: [
        { rel: "canonical", href: urlFor(lang) },
        { rel: "alternate", hrefLang: "x-default", href: urlFor(DEFAULT_LANGUAGE) },
        ...LANGUAGE_CODES.map((l) => ({ rel: "alternate", hrefLang: l, href: urlFor(l) })),
      ],
    };
  },
  // Titles and descriptions of the guides in the page's language, read on the server.
  loader: () => fetchGuideList({ data: { lang: resolveLanguage() } }),
  component: GuidesIndex,
});

function GuidesIndex() {
  const { lang, guides } = Route.useLoaderData();
  const ui = guidesUi(lang);
  const design = useDesign();
  if (design !== "actual")
    return (
      <div className="bg-background text-foreground min-h-screen">
        <Navbar />
        <PhotoIndex
          kind="guias"
          home={ui.breadcrumbHome}
          title={ui.indexTitle}
          description={ui.indexDescription}
          items={guides.map((r) => ({ slug: r.slug, title: r.h1, text: r.metaDescription, image: r.image }))}
        />
        <Footer />
      </div>
    );
  return (
    <div className="bg-background text-foreground min-h-screen">
      <Navbar />
      <main className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 pt-28 pb-20 sm:pt-36">
        <Link to="/" className="mb-8 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary transition-colors">
          <ChevronLeft className="h-4 w-4" />
          {ui.breadcrumbHome}
        </Link>
        <h1 className="font-display text-3xl sm:text-5xl text-foreground leading-tight text-balance">{ui.indexTitle}</h1>
        <p className="mt-4 text-lg text-muted-foreground">{ui.indexDescription}</p>
        <ul className="mt-10 space-y-4">
          {guides.map((g) => {
            return (
              <li key={g.slug}>
                <Link
                  to="/guias/$slug"
                  params={{ slug: g.slug }}
                  className="block rounded-2xl border border-border/60 bg-surface p-6 transition hover:border-primary/50"
                >
                  <h2 className="font-display text-xl text-foreground">{g.h1}</h2>
                  <span className="mt-2 block text-sm text-muted-foreground">{g.metaDescription}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </main>
      <Footer />
    </div>
  );
}
