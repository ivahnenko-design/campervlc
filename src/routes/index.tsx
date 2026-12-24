import { createFileRoute } from "@tanstack/react-router";
import { resolveLanguage } from "@/i18n/language";
import { fetchHomeHead } from "@/lib/content.functions";
import { fetchFleetCards } from "@/lib/fleet.functions";
import { Navbar } from "@/components/Navbar";
import { Hero } from "@/components/Hero";
import { Fleet } from "@/components/Fleet";
import { BookingCalendar } from "@/components/BookingCalendar";
import { SeasonStrip } from "@/components/SeasonStrip";
import { Reviews } from "@/components/Reviews";
import { FAQ } from "@/components/FAQ";
import { Contact } from "@/components/Contact";
import { Footer } from "@/components/Footer";

export const Route = createFileRoute("/")({
  // Rendered per language on the server so Google sees a matching title,
  // description, canonical, hreflang and FAQPage set for every language version
  // (built in src/lib/content.functions.ts, which alone holds all 7 translations).
  loader: async () => {
    const [home, cards] = await Promise.all([
      fetchHomeHead({ data: { lang: resolveLanguage() } }),
      // The owner's camper cards; without them the page shows the texts from the code.
      fetchFleetCards().catch(() => ({})),
    ]);
    return { ...home, cards };
  },
  head: ({ loaderData }) => loaderData?.head ?? {},
  component: Index,
});

function Index() {
  const { cards } = Route.useLoaderData();
  return (
    <div className="bg-background text-foreground">
      <Navbar />
      <main>
        <Hero />
        <Fleet cards={cards} />
        <SeasonStrip />
        <BookingCalendar />
        <Reviews />
        <FAQ />
        <Contact />
      </main>
      <Footer />
    </div>
  );
}
