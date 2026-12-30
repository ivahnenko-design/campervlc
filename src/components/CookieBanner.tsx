// Small cookie notice: Google Analytics and Google Ads run in consent mode with
// everything denied (__root.tsx) until the visitor accepts here. The choice is
// kept in localStorage ("cookieConsent": granted | denied); "Cookie settings" in
// the footer (openCookieSettings) shows the notice again.
import { useEffect, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { normalizeLanguage } from "@/i18n/language";

const KEY = "cookieConsent";
const EVENT = "cookie-settings";

type Text = { text: string; accept: string; reject: string; more: string };
const TEXT: Record<string, Text> = {
  es: { text: "Usamos cookies de Google para estadísticas y publicidad, solo si las aceptas.", accept: "Aceptar", reject: "Rechazar", more: "Más info" },
  en: { text: "We use Google cookies for statistics and advertising, only if you accept.", accept: "Accept", reject: "Reject", more: "More info" },
  ru: { text: "Мы используем cookies Google для статистики и рекламы — только с вашего согласия.", accept: "Принять", reject: "Отклонить", more: "Подробнее" },
  uk: { text: "Ми використовуємо cookies Google для статистики й реклами — лише з вашої згоди.", accept: "Прийняти", reject: "Відхилити", more: "Докладніше" },
  de: { text: "Wir nutzen Google-Cookies für Statistik und Werbung – nur, wenn du zustimmst.", accept: "Akzeptieren", reject: "Ablehnen", more: "Mehr" },
  it: { text: "Usiamo cookie di Google per statistiche e pubblicità, solo se accetti.", accept: "Accetta", reject: "Rifiuta", more: "Info" },
  nl: { text: "We gebruiken Google-cookies voor statistieken en advertenties, alleen als je akkoord gaat.", accept: "Accepteren", reject: "Weigeren", more: "Meer info" },
  pl: { text: "Używamy cookies Google do statystyk i reklamy, tylko za Twoją zgodą.", accept: "Akceptuj", reject: "Odrzuć", more: "Więcej" },
  fr: { text: "Nous utilisons des cookies Google pour les statistiques et la publicité, uniquement si vous les acceptez.", accept: "Accepter", reject: "Refuser", more: "Plus d'infos" },
};
export const COOKIE_SETTINGS_LABEL: Record<string, string> = {
  es: "Ajustes de cookies",
  en: "Cookie settings",
  ru: "Настройки cookies",
  uk: "Налаштування cookies",
  de: "Cookie-Einstellungen",
  it: "Impostazioni cookie",
  nl: "Cookie-instellingen",
  pl: "Ustawienia cookies",
  fr: "Paramètres des cookies",
};

export function openCookieSettings() {
  window.dispatchEvent(new Event(EVENT));
}

function read(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function gtag(...args: unknown[]) {
  const w = window as unknown as { dataLayer?: unknown[]; gtag?: (...a: unknown[]) => void };
  if (typeof w.gtag === "function") w.gtag(...args);
}

/** Removes Google's cookies already set on this site (after a "reject"). */
function dropGoogleCookies() {
  const host = window.location.hostname;
  const domains = ["", host, `.${host}`, `.${host.replace(/^www\./, "")}`];
  for (const c of document.cookie.split(";")) {
    const name = c.split("=")[0].trim();
    if (!/^(_ga|_gid|_gat|_gcl_)/.test(name)) continue;
    for (const d of domains) {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d ? `; domain=${d}` : ""}`;
    }
  }
}

export function CookieBanner() {
  const { i18n } = useTranslation();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [open, setOpen] = useState(false);
  // Staff screens and the signing kiosk: no notice in the way.
  const hidden = /^\/(admin|sign)\b/.test(pathname);

  useEffect(() => {
    if (!read()) setOpen(true);
    const show = () => setOpen(true);
    window.addEventListener(EVENT, show);
    return () => window.removeEventListener(EVENT, show);
  }, []);

  const visible = open && !hidden;
  useEffect(() => {
    if (visible) document.body.dataset.cookieBanner = "1";
    else delete document.body.dataset.cookieBanner;
  }, [visible]);

  if (!visible) return null;
  const t = TEXT[normalizeLanguage(i18n.language) ?? "en"] || TEXT.en;

  const choose = (v: "granted" | "denied") => {
    try {
      localStorage.setItem(KEY, v);
    } catch {
      // private mode: the choice lasts for this page only
    }
    gtag("consent", "update", {
      ad_storage: v,
      ad_user_data: v,
      ad_personalization: v,
      analytics_storage: v,
    });
    if (v === "denied") dropGoogleCookies();
    setOpen(false);
  };

  const btn =
    "flex-1 rounded-full border border-border px-3 py-1.5 text-xs font-medium transition hover:bg-muted";
  return (
    <div
      role="dialog"
      aria-label="Cookies"
      className="fixed inset-x-3 bottom-3 z-[61] mx-auto max-w-sm rounded-2xl border border-border bg-surface/95 p-3 text-xs text-foreground shadow-2xl backdrop-blur sm:left-4 sm:right-auto sm:mx-0"
    >
      <p className="leading-snug text-muted-foreground">
        {t.text}{" "}
        <Link to="/cookies" className="underline hover:text-foreground">
          {t.more}
        </Link>
      </p>
      <div className="mt-2 flex gap-2">
        <button type="button" className={btn} onClick={() => choose("denied")}>
          {t.reject}
        </button>
        <button type="button" className={btn} onClick={() => choose("granted")}>
          {t.accept}
        </button>
      </div>
    </div>
  );
}
