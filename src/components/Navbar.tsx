import { track } from "@/lib/analytics";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { LayoutDashboard, LogOut, Menu, X } from "lucide-react";
import { Link, useRouterState } from "@tanstack/react-router";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { guidesUi } from "@/data/guides-ui";
import { PLACES_MAP_TEXT } from "./places-map-text";

/** Guide with the season calendar and nightly prices, linked from the menu. */
const PRICES_GUIDE = "mejor-epoca-autocaravana-valencia";
import { DEFAULT_LANGUAGE, hrefWithLanguage, normalizeLanguage } from "@/i18n/language";
import { LoginDialog } from "./LoginDialog";
import { BrandMark } from "./BrandMark";
import { loadAuth, logout, useAuth } from "@/lib/auth";
import { routesUi } from "@/data/routes-index-ui";
import { useDesign } from "@/lib/design";

const SECTIONS = ["fleet", "booking", "routes", "reviews", "faq", "contact"] as const;

export function Navbar() {
  const { t, i18n } = useTranslation();
  useEffect(() => {
    void loadAuth();
  }, []);
  const guidesLabel = guidesUi(normalizeLanguage(i18n.language) ?? DEFAULT_LANGUAGE).label;
  const mapLabel = PLACES_MAP_TEXT[normalizeLanguage(i18n.language) ?? DEFAULT_LANGUAGE].nav;
  const [scrolled, setScrolled] = useState(false);
  // The new designs: the menu never lies on a photo and has five links instead of nine.
  const fresh = useDesign() !== "actual";
  const solid = scrolled || fresh;
  const linkTone = solid
    ? "text-muted-foreground"
    : "text-foreground/90 [text-shadow:0_1px_6px_rgba(0,0,0,0.7)]";
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const { user } = useAuth();
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  // On the home page, scroll to the calendar in place. From any other page the
  // href navigates to "/#booking" and the browser lands on the same anchor.
  const goToBooking = (e: React.MouseEvent<HTMLAnchorElement>) => {
    track("click_book_cta", { page: pathname });
    setMobileOpen(false);
    if (pathname !== "/") return;
    const target = document.getElementById("booking");
    if (!target) return;
    e.preventDefault();
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  };

  return (
    <header
      className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 ${
        solid || mobileOpen
          ? "bg-background/95 backdrop-blur-xl border-b border-border/60"
          : "bg-gradient-to-b from-black/70 via-black/35 to-transparent"
      }`}
    >
      <LoginDialog />
      <div className="mx-auto max-w-7xl px-4 max-[359px]:px-2.5 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-3 max-[359px]:gap-1.5 sm:gap-6">
          <Link to="/" className="flex shrink-0 items-center gap-2 text-foreground">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-[#0d1b2a] text-[#f4a827]">
              <BrandMark className="h-7 w-7" strokeWidth={7} />
            </span>
            <span className="font-display text-base leading-none whitespace-nowrap sm:text-lg">
              Camper Retreat <span className="text-primary">VLC</span>
            </span>
          </Link>

          <nav className={`hidden ${fresh ? "lg:flex [&>a]:text-base" : "xl:flex"} items-center gap-4 2xl:gap-6 whitespace-nowrap`}>
            {fresh && (
              <Link to="/rutas" className={`text-base hover:text-foreground transition-colors ${linkTone}`}>
                {routesUi(normalizeLanguage(i18n.language) ?? DEFAULT_LANGUAGE).label}
              </Link>
            )}
            {(fresh ? (["fleet"] as const) : SECTIONS).map((s) => (
              <a
                key={s}
                href={hrefWithLanguage(`/#${s}`, i18n.language)}
                className={`text-sm hover:text-foreground transition-colors ${linkTone}`}
              >
                {t(`nav.${s}`)}
              </a>
            ))}
            <Link
              to="/guias/$slug"
              params={{ slug: PRICES_GUIDE }}
              className={`text-sm hover:text-foreground transition-colors ${linkTone}`}
            >
              {t("nav.prices")}
            </Link>
            <Link
              to="/guias"
              className={`text-sm hover:text-foreground transition-colors ${linkTone}`}
            >
              {guidesLabel}
            </Link>
            <Link
              to="/mapa"
              className={`text-sm hover:text-foreground transition-colors ${linkTone}`}
            >
              {mapLabel}
            </Link>
          </nav>

          <div className={`flex items-center gap-2 ${fresh ? "max-[359px]:gap-1" : ""}`}>
            <LanguageSwitcher />
            {user?.staff && (
              <a
                href="/admin/contratos"
                aria-label="Админка"
                title="Админка"
                className="hidden sm:grid h-9 w-9 shrink-0 place-items-center rounded-full border border-border/60 text-foreground hover:bg-surface/70 transition"
              >
                <LayoutDashboard className="h-4 w-4" />
              </a>
            )}
            {user && (
              <button
                onClick={() => void logout()}
                aria-label={t("auth.logout")}
                title={t("auth.logout")}
                className="hidden sm:grid h-9 w-9 shrink-0 place-items-center rounded-full border border-border/60 text-foreground hover:bg-surface/70 transition"
              >
                <LogOut className="h-4 w-4" />
              </button>
            )}
            <a
              href={hrefWithLanguage("/#booking", i18n.language)}
              onClick={goToBooking}
              className="hidden sm:inline-flex items-center justify-center rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground glow-amber hover:brightness-110 transition"
            >
              {t("nav.cta")}
            </a>
            <button
              className={`grid place-items-center rounded-md border border-border/60 text-foreground ${fresh ? "h-11 w-11 max-[359px]:w-8 lg:hidden" : "h-9 w-9 xl:hidden"}`}
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="menu"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className={`${fresh ? "lg:hidden [&>a]:min-h-11 [&>a]:text-base" : "xl:hidden"} pb-4 flex flex-col gap-1 max-h-[calc(100dvh-4rem)] overflow-y-auto`}>
            {fresh && (
              <Link
                to="/rutas"
                onClick={() => setMobileOpen(false)}
                className="rounded-md px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-surface/70"
              >
                {routesUi(normalizeLanguage(i18n.language) ?? DEFAULT_LANGUAGE).label}
              </Link>
            )}
            {(fresh ? (["fleet"] as const) : SECTIONS).map((s) => (
              <a
                key={s}
                href={hrefWithLanguage(`/#${s}`, i18n.language)}
                onClick={() => setMobileOpen(false)}
                className="rounded-md px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-surface/70"
              >
                {t(`nav.${s}`)}
              </a>
            ))}
            <Link
              to="/guias/$slug"
              params={{ slug: PRICES_GUIDE }}
              onClick={() => setMobileOpen(false)}
              className="rounded-md px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-surface/70"
            >
              {t("nav.prices")}
            </Link>
            <Link
              to="/guias"
              onClick={() => setMobileOpen(false)}
              className="rounded-md px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-surface/70"
            >
              {guidesLabel}
            </Link>
            <Link
              to="/mapa"
              onClick={() => setMobileOpen(false)}
              className="rounded-md px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-surface/70"
            >
              {mapLabel}
            </Link>
            {user?.staff && (
              <a
                href="/admin/contratos"
                className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-foreground hover:bg-surface/70"
              >
                <LayoutDashboard className="h-4 w-4" />
                Админка
              </a>
            )}
            {user && (
              <button
                onClick={() => {
                  setMobileOpen(false);
                  void logout();
                }}
                className={`flex items-center gap-2 rounded-md px-3 py-2 text-left text-muted-foreground hover:text-foreground hover:bg-surface/70 ${fresh ? "min-h-11 text-base" : "text-sm"}`}
              >
                <LogOut className="h-4 w-4" />
                {t("auth.logout")}
              </button>
            )}
            <a
              href={hrefWithLanguage("/#booking", i18n.language)}
              onClick={goToBooking}
              className="mt-2 inline-flex items-center justify-center rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
            >
              {t("nav.cta")}
            </a>
          </div>
        )}
      </div>
    </header>
  );
}
