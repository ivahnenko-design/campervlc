import { createFileRoute } from "@tanstack/react-router";
import { resolveLanguage } from "@/i18n/language";
import { fetchHomeHead } from "@/lib/content.functions";
import { Navbar } from "@/components/Navbar";
import { Hero } from "@/components/Hero";
import { Fleet } from "@/components/Fleet";
import { BookingCalendar } from "@/components/BookingCalendar";
import { SeasonStrip } from "@/components/SeasonStrip";
import { Reviews } from "@/components/Reviews";
import { FAQ } from "@/components/FAQ";
import { Contact } from "@/components/Contact";
import { Footer } from "@/components/Footer";
import { StickyBookButton } from "@/components/StickyBookButton";

export const Route = createFileRoute("/")({
  // Rendered per language on the server so Google sees a matching title,
  // description, canonical, hreflang and FAQPage set for every language version
  // (built in src/lib/content.functions.ts, which alone holds all 7 translations).
  loader: () => fetchHomeHead({ data: { lang: resolveLanguage() } }),
  head: ({ loaderData }) => loaderData?.head ?? {},
  component: Index,
});

function Index() {
  return (
    <div className="bg-background text-foreground">
      <Navbar />
      <main>
        <Hero />
        <Fleet />
        <SeasonStrip />
        <BookingCalendar />
        <Reviews />
        <FAQ />
        <Contact />
      </main>
      <Footer />
      <StickyBookButton />
    </div>
  );
}
