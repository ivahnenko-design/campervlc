import { createFileRoute, notFound, Link } from "@tanstack/react-router";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { RouteArticle } from "@/components/RouteArticle";
import { RoutePlaces } from "@/components/RoutePlaces";
import type { RoutePlacesData } from "@/lib/route-places";
import { resolveLanguage } from "@/i18n/language";
import { PRACTICAL_GUIDES, routesUi } from "@/data/routes-index-ui";
import { fetchRoutePage, type RoutePageData } from "@/lib/content.functions";

export const Route = createFileRoute("/rutas/$slug")({
  // The route in the page's language, read on the server (src/lib/content.functions.ts);
  // head() uses the title, canonical, hreflang and JSON-LD built there.
  loader: async ({ params }) => {
    const data = await fetchRoutePage({ data: { slug: params.slug, lang: resolveLanguage() } });
    if (!data) throw notFound();
    // Our checked places along the route. Computed here, not in content.functions, so that
    // the lines and the list are fetched only by route pages.
    const places = await import("@/lib/route-places")
      .then((m) => m.routePlaces(params.slug))
      .catch(() => null);
    return { ...data, places };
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
  // Texts come reduced to the page's language (`lang`); the loader throws
  // notFound() for an unknown slug, so the route is always present here.
  const { route, lang, byline, others, places } = Route.useLoaderData() as RoutePageData & {
    places: RoutePlacesData | null;
  };

  return (
    <div className="bg-background text-foreground min-h-screen">
      <Navbar />

      <RouteArticle
        route={route}
        lang={lang}
        byline={byline}
        afterDays={places && <RoutePlaces slug={route.slug} lang={lang} data={places} />}
      >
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
      </RouteArticle>

      <Footer />
    </div>
  );
}
