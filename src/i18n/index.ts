import i18n, { type i18n as I18nInstance, type BackendModule, type ResourceKey } from "i18next";
import { initReactI18next } from "react-i18next";

import {
  DEFAULT_LANGUAGE,
  LANGUAGE_CODES,
  normalizeLanguage,
  resolveLanguage,
  type LanguageCode,
} from "./language";

export {
  LANGUAGES,
  LANGUAGE_CODES,
  DEFAULT_LANGUAGE,
  resolveLanguage,
  persistLanguage,
  readStoredLanguage,
  normalizeLanguage,
  LANGUAGE_COOKIE,
  LANGUAGE_QUERY_PARAM,
  LANGUAGE_STORAGE_KEY,
  type LanguageCode,
} from "./language";

type Translation = Record<string, ResourceKey>;

// Interface texts, one JSON per language. The server bundles all of them (every request
// may need another language). The browser gets only the page's language: the client
// entry (src/client.tsx) loads it before hydration, and any other language is fetched
// when i18next switches to it.
const LAZY = import.meta.glob<Translation>("./translations/*.json", { import: "default" });
const EAGER = import.meta.env.SSR
  ? import.meta.glob<Translation>("./translations/*.json", { import: "default", eager: true })
  : {};
const file = (lang: string) => `./translations/${lang}.json`;

const lazyBackend: BackendModule = {
  type: "backend",
  init() {},
  read(lang, _ns, callback) {
    const load = LAZY[file(normalizeLanguage(lang) ?? DEFAULT_LANGUAGE)];
    if (!load) return callback(new Error(`no translation for ${lang}`), false);
    load().then(
      (data) => callback(null, data),
      (error: Error) => callback(error, false),
    );
  },
};

// The browser language detector is deliberately NOT used: it only works on the
// client, so the server always fell back to Spanish and the first client render
// disagreed with it. The language is resolved from the request instead (see
// ./language) and the detected value is handed to the client via <html lang>.
if (!i18n.isInitialized) {
  const common = {
    fallbackLng: DEFAULT_LANGUAGE,
    supportedLngs: LANGUAGE_CODES,
    interpolation: { escapeValue: false },
  };
  if (import.meta.env.SSR) {
    i18n.use(initReactI18next).init({
      ...common,
      resources: Object.fromEntries(
        LANGUAGE_CODES.map((l) => [l, { translation: EAGER[file(l)] }]),
      ),
      // On the server the per-request language comes from cloneInstance below, so
      // this singleton just needs a valid default. Calling resolveLanguage() here
      // would run outside a request context.
      lng: DEFAULT_LANGUAGE,
    });
  } else {
    // Initialised by loadPageLanguage() in the client entry, with the page's
    // language already loaded, before React hydrates.
    i18n.use(lazyBackend).use(initReactI18next);
  }
}

/**
 * Client entry: load the page's language (and Spanish, the fallback for a missing
 * key) and initialise i18next with it, so the first render matches the server HTML.
 * Resolves only once those files are in.
 */
export async function loadPageLanguage(): Promise<void> {
  if (i18n.isInitialized) return;
  const lng = resolveLanguage();
  await i18n.init({
    fallbackLng: DEFAULT_LANGUAGE,
    supportedLngs: LANGUAGE_CODES,
    interpolation: { escapeValue: false },
    lng,
    // Spanish stays the fallback for a missing key, as on the server (i18next
    // loads it next to a non-Spanish page language).
    preload: [lng],
  });
}

/**
 * i18next instance to render with.
 *
 * On the client this is the shared singleton, already initialised with the
 * language the server rendered. On the server every request gets its own clone,
 * because the module-level singleton is shared across concurrent requests and
 * mutating its language would leak one visitor's language into another's page.
 */
export function getI18nForLanguage(lang: LanguageCode): I18nInstance {
  if (typeof document !== "undefined") return i18n;
  return i18n.cloneInstance({ lng: lang });
}

export default i18n;
