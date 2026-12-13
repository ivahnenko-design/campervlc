import { useEffect, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { CalendarDays } from "lucide-react";
import { hrefWithLanguage } from "@/i18n/language";
import { track } from "@/lib/analytics";

// Phones only: the header has no booking button below `sm`, so one follows the reader.
export function StickyBookButton() {
  const { t, i18n } = useTranslation();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [show, setShow] = useState(false);

  useEffect(() => {
    // Hidden on the first screen (the hero has its own button), over the
    // calendar itself and over the footer links.
    const onScreen = (el: Element | null) => {
      if (!el) return false;
      const box = el.getBoundingClientRect();
      return box.top < window.innerHeight && box.bottom > 0;
    };
    const update = () =>
      setShow(
        window.scrollY > 600 &&
          !onScreen(document.getElementById("booking")) &&
          !onScreen(document.querySelector("footer")),
      );
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [pathname]);

  // No button on staff screens, nor over the forms of an existing booking or a review.
  if (!show || /^\/(admin|gestor|sign|manage-booking|cancel-booking|review)\b/.test(pathname)) return null;

  return (
    <a
      href={hrefWithLanguage("/#booking", i18n.language)}
      onClick={(e) => {
        track("click_book_cta", { page: pathname, place: "bottom" });
        const target = pathname === "/" ? document.getElementById("booking") : null;
        if (!target) return;
        e.preventDefault();
        const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
      }}
      className="fixed inset-x-4 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 flex items-center justify-center gap-2 rounded-full bg-primary px-5 py-3.5 text-sm font-semibold text-primary-foreground shadow-2xl glow-amber sm:hidden [[data-cookie-banner]_&]:hidden"
    >
      <CalendarDays className="h-4 w-4" /> {t("nav.cta")}
    </a>
  );
}
