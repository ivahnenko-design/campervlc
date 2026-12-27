import { createFileRoute } from "@tanstack/react-router";
import { resolveLanguage } from "@/i18n/language";
import { fetchHomeHead, fetchRouteDays } from "@/lib/content.functions";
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
import { NewHome } from "@/components/home/NewHome";
import { designOfRoot, useDesign } from "@/lib/design";

export const Route = createFileRoute("/")({
  // Rendered per language on the server so Google sees a matching title,
  // description, canonical, hreflang and FAQPage set for every language version
  // (built in src/lib/content.functions.ts, which alone holds all 7 translations).
  loader: async ({ parentMatchPromise }) => {
    const lang = resolveLanguage();
    // The owner's camper cards; without them the page shows the texts from the code.
    const cardsReady = fetchFleetCards().catch(() => ({}));
    const design = designOfRoot((await parentMatchPromise).loaderData);
    const [home, cards, days] = await Promise.all([
      fetchHomeHead({ data: { lang, design } }),
      cardsReady,
      // «Дорожный» shows the first days of a route.
      design === "carretera" ? fetchRouteDays({ data: { lang } }).catch(() => []) : [],
    ]);
    return { ...home, cards, days };
  },
  head: ({ loaderData }) => loaderData?.head ?? {},
  component: Index,
});

function Index() {
  const { cards, days } = Route.useLoaderData();
  const design = useDesign();
  if (design !== "actual")
    return (
      <div className="bg-background text-foreground">
        <Navbar />
        <main>
          <NewHome design={design} cards={cards} days={days} />
        </main>
        <Footer />
      </div>
    );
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
