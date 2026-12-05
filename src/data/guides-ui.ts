// Interface labels of the guides section (menu, footer, season strip, /guias):
// only the "ui" block of every content/guides/<lang>.json, without the guide texts,
// so the menu and footer do not pull all guides in all languages into every page.
// The guide texts themselves are read on the server (src/lib/content.functions.ts).
import { DEFAULT_LANGUAGE, type LanguageCode } from "@/i18n/language";
import type { GuidesUi } from "./guides";

const UI = import.meta.glob<GuidesUi>("../../content/guides/*.json", { eager: true, import: "ui" });

export function guidesUi(lang: LanguageCode): GuidesUi {
  return UI[`../../content/guides/${lang}.json`] ?? UI[`../../content/guides/${DEFAULT_LANGUAGE}.json`];
}
