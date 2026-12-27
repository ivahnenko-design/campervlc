import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { PhotoIndex } from "@/components/PhotoIndex";
import { useDesign } from "@/lib/design";
import { fetchRouteList } from "@/lib/content.functions";
import { routesUi } from "@/data/routes-index-ui";
import { guidesUi } from "@/data/guides-ui";
import {
  DEFAULT_LANGUAGE,
  LANGUAGE_CODES,
  LANGUAGE_QUERY_PARAM,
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
  // Titles and descriptions of the routes in the page's language, read on the server.
  loader: () => fetchRouteList({ data: { lang: resolveLanguage() } }),
  component: RoutesIndex,
});

function RoutesIndex() {
  const { lang, routes } = Route.useLoaderData();
  const ui = routesUi(lang);
  const design = useDesign();
  if (design !== "actual")
    return (
      <div className="bg-background text-foreground min-h-screen">
        <Navbar />
        <PhotoIndex
          kind="rutas"
          home={guidesUi(lang).breadcrumbHome}
          title={ui.indexTitle}
          description={ui.indexDescription}
          items={routes.map((r) => ({ slug: r.slug, title: r.title, text: r.metaDescription, image: r.image }))}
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
          {guidesUi(lang).breadcrumbHome}
        </Link>
        <h1 className="font-display text-3xl sm:text-5xl text-foreground leading-tight text-balance">{ui.indexTitle}</h1>
        <p className="mt-4 text-lg text-muted-foreground">{ui.indexDescription}</p>
        <ul className="mt-10 space-y-4">
          {routes.map((r) => (
            <li key={r.slug}>
              <Link
                to="/rutas/$slug"
                params={{ slug: r.slug }}
                className="block rounded-2xl border border-border/60 bg-surface p-6 transition hover:border-primary/50"
              >
                <h2 className="font-display text-xl text-foreground">{r.title}</h2>
                <span className="mt-2 block text-sm text-muted-foreground">{r.metaDescription}</span>
              </Link>
            </li>
          ))}
        </ul>
      </main>
      <Footer />
    </div>
  );
}
