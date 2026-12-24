import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { GuideArticle } from "@/components/GuideArticle";
import { resolveLanguage } from "@/i18n/language";
import { fetchGuidePage, type GuidePageData } from "@/lib/content.functions";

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
  const { slug, lang, ui, guide, others } = Route.useLoaderData() as GuidePageData;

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

        <GuideArticle slug={slug} lang={lang} ui={ui} guide={guide} />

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
