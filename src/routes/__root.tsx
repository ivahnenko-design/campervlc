import { Head } from "@/components/Head";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  Scripts,
  useRouterState,
  retainSearchParams,
} from "@tanstack/react-router";
import { useEffect, useMemo, type ReactNode } from "react";
import { I18nextProvider, useTranslation } from "react-i18next";

import appCss from "../styles.css?url";
import { PRICES } from "../../shared/pricing.js";
import { LanguageSuggestion } from "../components/LanguageSuggestion";
import { StickyBookButton } from "@/components/StickyBookButton";
import { CookieBanner } from "../components/CookieBanner";
import { DesignPreviewBar } from "../components/DesignPreviewBar";
import { fetchDesign } from "@/lib/design.functions";
import { designOfRoot, useDesign } from "@/lib/design";
import { DEFAULT_DESIGN, keepsDefault, type SiteDesign } from "../../shared/site-design.js";
import { reportLovableError } from "../lib/lovable-error-reporting";
import {
  getI18nForLanguage,
  LANGUAGE_QUERY_PARAM,
  normalizeLanguage,
  persistLanguage,
  readStoredLanguage,
  resolveLanguage,
} from "../i18n";

/** The bar of the phone's browser takes the colour of the page. */
const THEME_COLOR: Record<SiteDesign, string> = {
  actual: "#0f1b2d",
  noche: "#0f1b2d",
  dia: "#ffffff",
  carretera: "#f3f5f7",
};

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  // The language of a page is in its URL (?lang=xx, none for Spanish). Every
  // <Link> keeps it, so a crawler on the English page follows links to the
  // English pages, not to the Spanish ones.
  validateSearch: (search: Record<string, unknown>): { lang?: string } => {
    const lang = normalizeLanguage(typeof search.lang === "string" ? search.lang : undefined);
    return lang && lang !== "es" ? { lang } : {};
  },
  search: { middlewares: [retainSearchParams(["lang"])] },
  // Which look the site wears («Дизайн» in the admin). Read once per visit, with the page.
  loader: () => fetchDesign().catch(() => ({ design: DEFAULT_DESIGN, preview: false })),
  staleTime: Infinity,
  head: ({ loaderData, matches }) => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Alquiler de Autocaravana en Valencia | Camper Retreat VLC" },
      { name: "description", content: "Alquiler de autocaravanas en Valencia desde 99 €/noche. McLouis Yearling 89G para hasta 5 personas. Menaje, gas y seguro a todo riesgo incluidos. Reserva online en minutos." },
      { name: "author", content: "Camper Retreat VLC" },
      { property: "og:title", content: "Alquiler de Autocaravana en Valencia | Camper Retreat VLC" },
      { property: "og:description", content: "Alquila nuestra autocaravana McLouis para hasta 5 personas desde 99 €/noche. Menaje, gas y seguro a todo riesgo incluidos. Reserva online en minutos. Valencia, España." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Alquiler de Autocaravana en Valencia | Camper Retreat VLC" },
      { name: "twitter:description", content: "Alquila nuestra autocaravana McLouis para hasta 5 personas desde 99 €/noche. Menaje, gas y seguro a todo riesgo incluidos. Reserva online en minutos. Valencia, España." },
      { property: "og:image", content: "https://campervlc.com/images/og-home.jpg" },
      { name: "twitter:image", content: "https://campervlc.com/images/og-home.jpg" },
      {
        name: "theme-color",
        content: THEME_COLOR[keepsDefault(matches.at(-1)?.pathname ?? "") ? DEFAULT_DESIGN : designOfRoot(loaderData)],
      },
    ],
    scripts: [
      // Consent mode first: Google tags set no cookies until the visitor accepts
      // them in the cookie banner (CookieBanner.tsx, stored in localStorage).
      {
        children:
          "window.dataLayer = window.dataLayer || []; function gtag(){dataLayer.push(arguments);} var cc = null; try { cc = localStorage.getItem('cookieConsent'); } catch (e) {} gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied', wait_for_update: 500 }); if (cc === 'granted') gtag('consent', 'update', { ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted', analytics_storage: 'granted' }); gtag('js', new Date()); gtag('config', 'G-RQ04WD7B4G');",
      },
      {
        src: "https://www.googletagmanager.com/gtag/js?id=G-RQ04WD7B4G",
        async: true,
      },
      // Google Ads tag (account 241-125-4841 "Camper Retreat VLC"), same dataLayer.
      {
        src: "https://www.googletagmanager.com/gtm.js?id=GTM-M6H6KPCD",
        async: true,
      },
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": ["LocalBusiness", "AutoRental"],
              "@id": "https://campervlc.com/#business",
              name: "Camper Retreat VLC",
              url: "https://campervlc.com/",
              logo: "https://campervlc.com/logo.png",
              image: ["https://campervlc.com/images/og-home.jpg", "https://campervlc.com/images/fleet/yearling-main.jpg"],
              description:
                "Alquiler de autocaravana McLouis Yearling 89G en Valencia. Hasta 5 personas, con menaje, gas y seguro a todo riesgo incluidos. Reserva online.",
              telephone: "+34624038085",
              address: {
                "@type": "PostalAddress",
                // Same as the Google Business Profile (BUSINESS_ADDRESS in src/lib/constants.ts).
                streetAddress: "Carrer de Nino Bravo, 3",
                postalCode: "46013",
                addressLocality: "Valencia",
                addressRegion: "Comunitat Valenciana",
                addressCountry: "ES",
              },
              geo: {
                "@type": "GeoCoordinates",
                latitude: 39.4572,
                longitude: -0.35837,
              },
              sameAs: ["https://www.instagram.com/camper.retreat.vlc"],
              // Google Business Profile of this place (CID from the Maps share link).
              hasMap: "https://maps.google.com/?cid=11642764074792522133",
              contactPoint: {
                "@type": "ContactPoint",
                contactType: "reservations",
                telephone: "+34624038085",
                availableLanguage: ["Spanish", "English", "German", "Italian", "Dutch", "Russian", "Ukrainian"],
              },
              openingHoursSpecification: {
                "@type": "OpeningHoursSpecification",
                dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
                opens: "09:00",
                closes: "21:00",
              },
              priceRange: "€€",
              currenciesAccepted: "EUR",
              paymentAccepted: "Credit Card",
            },
            {
              "@type": "Product",
              name: "McLouis Yearling 89G - Alquiler autocaravana Valencia",
              image: ["https://campervlc.com/images/fleet/yearling-main.jpg"],
              description:
                "Alquiler de autocaravana para 5 personas en Valencia. A/C, ducha, cocina completa, panel solar, pet friendly.",
              brand: { "@type": "Brand", name: "McLouis" },
              offers: {
                "@type": "AggregateOffer",
                priceCurrency: "EUR",
                // McLouis nightly rates before IVA, from shared/pricing.js.
                lowPrice: String(PRICES.low),
                highPrice: String(PRICES.super),
                offerCount: "4",
                availability: "https://schema.org/InStock",
              },
            },
          ],
        }),
      },
    ],
    links: [
      // Fonts are self-hosted (src/fonts.css, files in public/fonts).
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.ico", sizes: "48x48" },
      { rel: "icon", type: "image/png", sizes: "16x16", href: "/favicon-16x16.png" },
      { rel: "icon", type: "image/png", sizes: "32x32", href: "/favicon-32x32.png" },
      { rel: "icon", type: "image/png", sizes: "48x48", href: "/favicon-48x48.png" },
      { rel: "apple-touch-icon", sizes: "180x180", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/site.webmanifest" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  // Resolved from the request on the server and from <html lang> on the client,
  // so the server markup and the first client render always agree.
  const lang = resolveLanguage();
  const design = useDesign();

  return (
    <html lang={lang} data-design={design === DEFAULT_DESIGN ? undefined : design}>
      <head>
        <Head />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const lang = resolveLanguage();
  // Server: a per-request clone. Client: the shared singleton.
  const i18nInstance = useMemo(() => getI18nForLanguage(lang), [lang]);

  return (
    <I18nextProvider i18n={i18nInstance}>
      <QueryClientProvider client={queryClient}>
        <RootHead />
        <Outlet />
        <LanguageSuggestion />
        <StickyBookButton />
        <CookieBanner />
        <DesignPreviewBar />
      </QueryClientProvider>
    </I18nextProvider>
  );
}

function RootHead() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  // Existing visitors kept their choice in localStorage, which the server cannot
  // read. Adopt it once, after hydration, and mirror it into the cookie so every
  // later request is server-rendered in the right language. An explicit ?lang=
  // in the URL always wins.
  useEffect(() => {
    const hasExplicitLang = new URLSearchParams(window.location.search).has(
      LANGUAGE_QUERY_PARAM,
    );
    if (hasExplicitLang) return;
    const stored = readStoredLanguage();
    if (stored && stored !== i18n.language) {
      // Page texts (guides, routes, conditions) come from the loaders in the page's
      // language: reload them in the adopted one once its interface texts are in.
      void i18n.changeLanguage(stored).then(() => {
        document.documentElement.lang = stored;
        void router.invalidate();
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Remember a language only when it was chosen: an explicit ?lang= in the URL
  // (or the switcher, which saves it itself). A plain Spanish visit is not a
  // choice, so a first-time visitor can still be offered their own language.
  useEffect(() => {
    const lang = normalizeLanguage(i18n.language);
    if (!lang) return;
    document.documentElement.lang = lang;
    if (new URLSearchParams(window.location.search).has(LANGUAGE_QUERY_PARAM)) persistLanguage(lang);
  }, [i18n.language]);

  // The home-page title/description below belong to "/" only. Every other
  // route (routes, conditions, legal pages) renders its own head on the server,
  // and this effect must not overwrite it after hydration.
  useEffect(() => {
    if (pathname !== "/") return;
    // Translations not loaded (bad connection, a deploy in between): keep the title
    // the server sent instead of writing the key name "meta.title" over it.
    if (!i18n.exists("meta.title")) return;
    const title = t("meta.title");
    const description = t("meta.description");

    document.title = title;

    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute("content", description);

    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute("content", title);

    const ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc) ogDesc.setAttribute("content", description);

    const twTitle = document.querySelector('meta[name="twitter:title"]');
    if (twTitle) twTitle.setAttribute("content", title);

    const twDesc = document.querySelector('meta[name="twitter:description"]');
    if (twDesc) twDesc.setAttribute("content", description);

  }, [i18n.language, t, pathname]);

  return null;
}
