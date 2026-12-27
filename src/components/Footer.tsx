import { useChosenCamper } from "@/lib/vehicle-choice";
import { track } from "@/lib/analytics";
import { useTranslation } from "react-i18next";
import { COOKIE_SETTINGS_LABEL, openCookieSettings } from "@/components/CookieBanner";
import { Link } from "@tanstack/react-router";
import { Instagram, MessageCircle } from "lucide-react";
import { INSTAGRAM_URL, buildWhatsAppLink } from "@/lib/constants";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { BrandMark } from "./BrandMark";
import { SLOGAN } from "./Hero";
import { guidesUi } from "@/data/guides-ui";
import { PLACES_MAP_TEXT } from "./places-map-text";
import { DEFAULT_LANGUAGE, normalizeLanguage } from "@/i18n/language";
import { useDesign } from "@/lib/design";
import { PRACTICAL_GUIDES, routesUi } from "@/data/routes-index-ui";

export function Footer() {
  const city = useChosenCamper().vehicle.city.es;
  const { t, i18n } = useTranslation();
  const lang = normalizeLanguage(i18n.language) ?? DEFAULT_LANGUAGE;
  const guidesLabel = guidesUi(lang).label;
  const design = useDesign();
  const brand = design === "dia" || design === "carretera" ? "brand-panel text-foreground" : "";
  return (
    <footer className={`border-t border-border/60 bg-background py-12 ${brand}`}>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-3 items-start">
          <div>
            <div className="flex items-center gap-3 font-display text-2xl">
              <BrandMark className="h-10 w-10 shrink-0 text-primary" />
              <span>Camper Retreat <span className="text-primary">VLC</span></span>
            </div>
            <p className="font-poster mt-3 text-2xl uppercase text-primary">{SLOGAN}</p>
            <p className="mt-1 text-sm text-muted-foreground max-w-xs">{t("footer.tagline")}</p>
          </div>
          <ul className="text-sm text-muted-foreground space-y-2 md:justify-self-center">
            <li><Link to="/rutas" className="hover:text-foreground transition-colors">{routesUi(lang).label}</Link></li>
            <li><Link to="/guias" className="hover:text-foreground transition-colors">{guidesLabel}</Link></li>
            <li><Link to="/mapa" className="hover:text-foreground transition-colors">{PLACES_MAP_TEXT[lang].anchor}</Link></li>
            {PRACTICAL_GUIDES.map((g) => (
              <li key={g.slug} className="pl-3">
                <Link to="/guias/$slug" params={{ slug: g.slug }} className="hover:text-foreground transition-colors">{g.text[lang] ?? g.text.es}</Link>
              </li>
            ))}
            <li><Link to="/privacy" className="hover:text-foreground transition-colors">{t("footer.privacy")}</Link></li>
            <li><Link to="/terms" className="hover:text-foreground transition-colors">{t("footer.terms")}</Link></li>
            <li><Link to="/cookies" className="hover:text-foreground transition-colors">{t("footer.cookies")}</Link></li>
            <li>
              <button type="button" onClick={openCookieSettings} className="hover:text-foreground transition-colors">
                {COOKIE_SETTINGS_LABEL[normalizeLanguage(i18n.language) ?? "en"] || COOKIE_SETTINGS_LABEL.en}
              </button>
            </li>
            <li><Link to="/condiciones" className="hover:text-foreground transition-colors">{t("footer.conditions")}</Link></li>
            <li><Link to="/manage-booking" className="hover:text-foreground transition-colors">{t("footer.manage")}</Link></li>
            <li><Link to="/condiciones" hash="cancelacion" className="hover:text-foreground transition-colors">{t("footer.cancellationPolicy")}</Link></li>
          </ul>
          <div className="flex flex-col items-start gap-4 md:items-end">
            <div className="flex gap-3">
              <a
                href={INSTAGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
                className="grid h-10 w-10 place-items-center rounded-full border border-border hover:border-primary hover:text-primary transition-colors"
              >
                <Instagram className="h-4 w-4" />
              </a>
              <a
                onClick={() => track("contact_whatsapp", { place: "footer" })}
                href={buildWhatsAppLink(`Hola, me interesa alquilar la camper en ${city}.`)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WhatsApp"
                className="grid h-10 w-10 place-items-center rounded-full border border-border hover:border-[#25D366] hover:text-[#25D366] transition-colors"
              >
                <MessageCircle className="h-4 w-4" />
              </a>
            </div>
            <LanguageSwitcher />
          </div>
        </div>
        <div className="mt-10 border-t border-border/40 pt-6 text-center text-xs text-muted-foreground">
          {t("footer.rights")}
        </div>
      </div>
    </footer>
  );
}
