import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ChevronLeft } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ROUTE_PAGES, type Lang } from "@/data/routes-content";
import { routesUi } from "@/data/routes-index-ui";
import { guidesUi } from "@/data/guides";
import {
  DEFAULT_LANGUAGE,
  LANGUAGE_CODES,
  LANGUAGE_QUERY_PARAM,
  normalizeLanguage,
  resolveLanguage,
  type LanguageCode,
} from "@/i18n/language";

// Index of all routes: gives every route page a link besides the home page.
const SITE = "https://campervlc.com";
const urlFor = (lang: LanguageCode) =>
  lang === DEFAULT_LANGUAGE ? `${SITE}/rutas` : `${SITE}/rutas?${LANGUAGE_QUERY_PARAM}=${lang}`;

export const Route = createFileRoute("/rutas/")({
  head: () => {
    const lang = resolveLanguage();
    const ui = routesUi(lang);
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
  component: RoutesIndex,
});

function RoutesIndex() {
  const { i18n } = useTranslation();
  const lang = (normalizeLanguage(i18n.language) ?? DEFAULT_LANGUAGE) as Lang;
  const ui = routesUi(lang);
  return (
    <div className="bg-background text-foreground min-h-screen">
      <Navbar />
      <main className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 pt-28 pb-20 sm:pt-36">
        <Link to="/" className="mb-8 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary transition-colors">
          <ChevronLeft className="h-4 w-4" />
          {guidesUi(lang).breadcrumbHome}
        </Link>
        <h1 className="font-display text-3xl sm:text-5xl text-foreground leading-tight text-balance">{ui.indexTitle}</h1>
        <p className="mt-4 text-lg text-muted-foreground">{ui.indexDescription}</p>
        <ul className="mt-10 space-y-4">
          {ROUTE_PAGES.map((r) => (
            <li key={r.slug}>
              <Link
                to="/rutas/$slug"
                params={{ slug: r.slug }}
                className="block rounded-2xl border border-border/60 bg-surface p-6 transition hover:border-primary/50"
              >
                <h2 className="font-display text-xl text-foreground">{r.heroTitle[lang] ?? r.heroTitle.es}</h2>
                <span className="mt-2 block text-sm text-muted-foreground">{r.metaDescription[lang] ?? r.metaDescription.es}</span>
              </Link>
            </li>
          ))}
        </ul>
      </main>
      <Footer />
    </div>
  );
}
