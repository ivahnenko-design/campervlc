import { useCallback, useEffect, useMemo, useRef } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { PlacesMap } from "@/components/PlacesMap";
import { PLACES_MAP_TEXT, areaNames } from "@/components/places-map-text";
import { SERVICE_PLACES } from "@/data/service-places";
import {
  DEFAULT_LANGUAGE,
  LANGUAGE_CODES,
  LANGUAGE_QUERY_PARAM,
  normalizeLanguage,
  resolveLanguage,
  type LanguageCode,
} from "@/i18n/language";
import {
  areasCovered,
  decodeState,
  encodeState,
  type MapSearch,
  type MapState,
} from "@/lib/places-map";
import { keepOffline } from "@/lib/mapa-offline";

// Map of the checked motorhome places. Filters and the open card are in the URL, so a
// shared link shows the same thing; the canonical address is the page without them.
const SITE = "https://campervlc.com";
const urlFor = (lang: LanguageCode) =>
  lang === DEFAULT_LANGUAGE ? `${SITE}/mapa` : `${SITE}/mapa?${LANGUAGE_QUERY_PARAM}=${lang}`;

export const Route = createFileRoute("/mapa")({
  validateSearch: (search: Record<string, unknown>): MapSearch & { lang?: string } =>
    encodeState(decodeState(search)),
  head: () => {
    const lang = resolveLanguage();
    const t = PLACES_MAP_TEXT[lang];
    const areas = areaNames(t, areasCovered(SERVICE_PLACES));
    const title = t.title(areas);
    const description = t.description(SERVICE_PLACES.length, areas);
    return {
      meta: [
        { title: `${title} | Camper Retreat VLC` },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:url", content: urlFor(lang) },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
      ],
      links: [
        { rel: "canonical", href: urlFor(lang) },
        { rel: "alternate", hrefLang: "x-default", href: urlFor(DEFAULT_LANGUAGE) },
        ...LANGUAGE_CODES.map((l) => ({ rel: "alternate", hrefLang: l, href: urlFor(l) })),
      ],
    };
  },
  component: MapPage,
});

function MapPage() {
  const { i18n } = useTranslation();
  const lang = normalizeLanguage(i18n.language) ?? DEFAULT_LANGUAGE;
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const state = useMemo(() => decodeState(search as Record<string, unknown>), [search]);
  // Always the latest state: a delayed change (typing) must not undo a tap made meanwhile.
  const latest = useRef<MapState>(state);
  latest.current = state;
  const onChange = useCallback(
    (patch: Partial<MapState>) => {
      latest.current = { ...latest.current, ...patch };
      void navigate({
        search: encodeState(latest.current),
        replace: true,
        resetScroll: false,
      });
    },
    [navigate],
  );

  // The page works offline on the next visit (public/sw-mapa.js).
  useEffect(() => keepOffline(lang), [lang]);

  return (
    <div className="bg-background text-foreground min-h-screen">
      <Navbar />
      <main className="dark-island bg-background text-foreground">
        <PlacesMap lang={lang} state={state} onChange={onChange} />
      </main>
      <Footer />
    </div>
  );
}
