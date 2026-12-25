import { useTranslation } from "react-i18next";
import { Globe, Check } from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { useRouterState } from "@tanstack/react-router";
import { LANGUAGES, persistLanguage } from "@/i18n";
import { hrefWithLanguage } from "@/i18n/language";

export function LanguageSwitcher() {
  const { i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = LANGUAGES.find((l) => l.code === i18n.language.split("-")[0]) ?? LANGUAGES[0];
  // Every language option is a real link to this page in that language, so search engines can
  // follow it (the menu stays in the HTML even while closed). Path only: other query params
  // (utm, tokens) stay out of the crawlable link; a click still keeps them (see onClick).
  const here = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 rounded-full border border-border/60 bg-surface/60 px-3 py-1.5 text-sm font-medium text-foreground hover:border-primary/50 transition-colors"
        aria-label={`${current.label}, change language`}
      >
        <Globe className="hidden h-3.5 w-3.5 text-muted-foreground sm:block" />
        <span className="text-base leading-none">{current.flag}</span>
        <span className="font-mono-num text-xs tracking-wider">{current.label}</span>
      </button>
      <div
        hidden={!open}
        className="absolute right-0 mt-2 w-40 overflow-hidden rounded-xl border border-border bg-surface shadow-2xl z-50"
      >
        {LANGUAGES.map((l) => (
          <a
            key={l.code}
            href={hrefWithLanguage(here, l.code)}
            hrefLang={l.code}
            lang={l.code}
            onClick={(e) => {
              setOpen(false);
              if (l.code === current.code) {
                e.preventDefault();
                return;
              }
              // The language is part of the URL (?lang=xx, none for Spanish): the link loads
              // that URL so title, canonical and every link match it. The cookie keeps the
              // choice for pages opened without ?lang=; the hash (e.g. #reservar) is kept.
              persistLanguage(l.code);
              e.preventDefault();
              const { pathname, search, hash } = window.location;
              window.location.assign(hrefWithLanguage(`${pathname}${search}${hash}`, l.code));
            }}
            className="flex w-full items-center justify-between px-3 py-2 text-sm hover:bg-background/60"
          >
            <span className="flex items-center gap-2">
              <span className="text-base">{l.flag}</span>
              <span className="font-mono-num text-xs tracking-wider">{l.label}</span>
            </span>
            {current.code === l.code && <Check className="h-3.5 w-3.5 text-primary" />}
          </a>
        ))}
      </div>
    </div>
  );
}
