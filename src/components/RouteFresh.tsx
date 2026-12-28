// Top and days of a route page in the new designs. The rest of the page is in RouteArticle.tsx.
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { BadgeCheck, ChevronLeft } from "lucide-react";
import type { Lang, RouteContent } from "@/data/routes-content";
import { routeCard } from "@/data/route-cards";
import { routesUi } from "@/data/routes-index-ui";
import { hrefWithLanguage } from "@/i18n/language";
import { Img } from "@/components/Img";
import { LinkedText } from "@/components/LinkedText";
import { PhotoCredit } from "@/components/RouteArticle";
import { homeText } from "@/components/home/home-text";
import { useRouteFacts } from "@/components/home/parts";

export function RouteHero({
  route,
  lang,
  byline,
}: {
  route: RouteContent;
  lang: Lang;
  byline: string;
}) {
  const { t } = useTranslation();
  const facts = useRouteFacts();
  const say = (field: Record<Lang, string>) => field[lang] ?? field.es;
  const card = routeCard(route.slug);
  const f = card && facts(card);
  const alicante = card?.vehicleId === "alc-partner";
  return (
    <section className="pt-[6.25rem]">
      <div className="mx-auto max-w-7xl px-4 pt-3 sm:px-6 sm:pt-5 lg:px-8">
        <Link
          to="/rutas"
          className="inline-flex min-h-11 items-center gap-1.5 text-muted-foreground hover:text-primary"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          {routesUi(lang).allRoutes}
        </Link>
        {route.heroImage && (
          <figure className="mt-1">
            <Img
              src={route.heroImage}
              alt=""
              // Phones: a 3x screen takes the 960px copy, not the 1600px one.
              sizes="(min-width: 1280px) 1216px, (min-width: 640px) 100vw, 300px"
              width={1920}
              height={1080}
              loading="eager"
              fetchPriority="high"
              className="aspect-[4/3] w-full rounded-xl object-cover sm:aspect-[21/9]"
            />
            {route.heroImageCredit && (
              <PhotoCredit text={route.heroImageCredit} href={route.heroImageCreditUrl} />
            )}
          </figure>
        )}
        <h1 className="mt-6 max-w-4xl font-display text-[2.1rem] leading-[1.06] sm:text-5xl lg:text-6xl">
          {say(route.heroTitle)}
        </h1>
        <p className="mt-4 max-w-3xl text-lg text-muted-foreground">{say(route.heroSubtitle)}</p>
        {f && (
          <div className="mt-6 rounded-xl border border-border bg-surface p-4 sm:flex sm:items-center sm:justify-between sm:gap-8 sm:px-6">
            <ul className="flex flex-wrap gap-x-10 gap-y-3">
              {/* The festivals are not one trip: no length. */}
              {card.nights && <Fact value={f.days} />}
              {f.km && <Fact value={f.km} />}
              <Fact value={f.price} note={f.covers} />
            </ul>
            <a
              href={hrefWithLanguage(alicante ? "/?city=alicante#booking" : "/?city=valencia#booking", lang)}
              className="mt-4 inline-flex min-h-12 w-full shrink-0 items-center justify-center rounded-full bg-primary px-6 text-center font-bold text-primary-foreground transition hover:brightness-105 sm:mt-0 sm:w-auto"
            >
              {t("hero.chooseDates")}
            </a>
          </div>
        )}
        {card?.nights && (
          <p className="mt-3 text-sm text-muted-foreground">{homeText(lang).priceNote}</p>
        )}
        <p className="mt-5 flex items-start gap-1.5 text-sm text-muted-foreground">
          <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span>{byline}</span>
        </p>
      </div>
    </section>
  );
}

const Fact = ({ value, note }: { value: string; note?: string }) => (
  <li>
    <span className="block text-lg font-bold">{value}</span>
    {note && <span className="block text-sm text-muted-foreground">{note}</span>}
  </li>
);

/** `line`: the days hang on a road line («Дорожный»). */
export function RouteDays({
  route,
  lang,
  line,
}: {
  route: RouteContent;
  lang: Lang;
  line: boolean;
}) {
  const say = (field: Record<Lang, string>) => field[lang] ?? field.es;
  return (
    <ol className={`mx-auto max-w-3xl ${line ? "border-l-4 border-[#0b4a9e] pl-6 sm:pl-9" : ""}`}>
      {route.days.map((day, i) => (
        <li key={i} className="relative pb-14 last:pb-0">
          {line && (
            <span
              aria-hidden="true"
              className="absolute -left-[37px] top-0.5 grid h-8 w-8 place-items-center rounded-full border-4 border-background bg-[#0b4a9e] sm:-left-[49px]"
            >
              <span className="h-2 w-2 rounded-full bg-white" />
            </span>
          )}
          <h2 className="font-display text-2xl leading-tight sm:text-3xl">{say(day.title)}</h2>
          <p className="mt-3 text-base leading-relaxed text-foreground/85 sm:text-lg">
            <LinkedText text={say(day.text)} lang={lang} />
          </p>
          {day.image && (
            <figure className="mt-5">
              <Img
                src={day.image}
                sizes="(min-width: 832px) 768px, 100vw"
                alt={day.altText ? say(day.altText) : say(day.title)}
                width={1200}
                height={675}
                loading="lazy"
                className="aspect-[16/9] w-full rounded-xl object-cover"
              />
              {day.imageCredit && <PhotoCredit text={day.imageCredit} href={day.imageCreditUrl} />}
            </figure>
          )}
        </li>
      ))}
    </ol>
  );
}
