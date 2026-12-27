// The home page in the designs «Вечерний» (noche), «Дневной» (dia) and «Дорожный» (carretera).
// Calendar, prices, questions and contacts are the same components as in the old one.
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowRight, Star } from "lucide-react";
import type { FleetContent } from "../../../shared/fleet-content.js";
import type { SiteDesign } from "../../../shared/site-design.js";
import type { DayPhoto } from "@/lib/content.functions";
import { REVIEWS } from "@/data/reviews";
import { DEFAULT_LANGUAGE, normalizeLanguage } from "@/i18n/language";
import { BookingCalendar } from "@/components/BookingCalendar";
import { SeasonStrip } from "@/components/SeasonStrip";
import { FAQ } from "@/components/FAQ";
import { Contact } from "@/components/Contact";
import { Img } from "@/components/Img";
import { buildWhatsAppLink } from "@/lib/constants";
import { Campers } from "./Campers";
import { homeText } from "./home-text";
import {
  AllRoutes,
  DateBar,
  H2,
  Heading,
  LINK,
  OtherRoutes,
  Rating,
  RouteCard,
  RouteTile,
  RoutesMap,
  WRAP,
  featuredRoutes,
  useCityTop,
  useRouteFacts,
} from "./parts";

type Props = { cards: Record<string, FleetContent>; days: DayPhoto[] };

export function NewHome({ design, ...props }: Props & { design: SiteDesign }) {
  if (design === "dia") return <Dia {...props} />;
  if (design === "carretera") return <Carretera {...props} />;
  return <Noche {...props} />;
}

/** The search phrase is part of the H1 in every design. */
function Keyword({ className = "" }: { className?: string }) {
  const { keyword } = useCityTop();
  return (
    <span
      className={`block font-sans text-base font-semibold normal-case tracking-normal [font-stretch:100%] ${className}`}
    >
      {keyword}
    </span>
  );
}

function Noche({ cards }: Props) {
  const { t, i18n } = useTranslation();
  const top = useCityTop();
  const tx = homeText(i18n.language);
  const [big, ...rest] = featuredRoutes;
  return (
    <>
      <section id="top" className="relative pt-[6.25rem]">
        <div className="absolute inset-x-0 top-[6.25rem] h-[34rem] overflow-hidden sm:left-[34%] sm:h-[40rem]">
          <Img
            src="/images/gallery/01.jpg"
            alt=""
            loading="eager"
            fetchPriority="high"
            sizes="(min-width: 640px) 66vw, 100vw"
            className="h-full w-full object-cover object-[50%_70%] sm:object-[50%_64%]"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-background/85 via-background/5 to-background/40 sm:bg-gradient-to-r sm:from-background sm:via-background/10 sm:to-transparent" />
        </div>
        <div className={`relative ${WRAP}`}>
          <div className="flex min-h-[29rem] max-w-[34rem] flex-col pt-6 sm:min-h-[36rem] sm:justify-center sm:pb-10 sm:pt-0">
            <h1 className="font-display text-[2.7rem] leading-[0.98] sm:text-7xl lg:text-[5.4rem]">
              <Keyword className="mb-3" />
              {top.question}
            </h1>
            <div className="hidden sm:block">
              <p className="mt-5 text-lg">{top.fromNight}</p>
              <Rating />
            </div>
          </div>
          <DateBar className="rounded-xl" />
          <div className="mt-4 sm:hidden">
            <p>{top.fromNight}</p>
            <Rating />
          </div>
        </div>
      </section>
      <Campers cards={cards} title={t("fleet.title_multi")} />
      <section id="routes" className="scroll-mt-20 bg-[#08111b] py-16 sm:py-24">
        <div className={WRAP}>
          <Heading title={t("routes.title")} note={tx.priceNote}>
            <AllRoutes />
          </Heading>
          <RoutesMap className="mt-8" />
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:grid-rows-2">
            <RouteTile
              route={big}
              big
              className="sm:col-span-2 lg:row-span-2 lg:min-h-[30rem]"
              sizes="(min-width: 1280px) 600px, 100vw"
            />
            {rest.map((r, i) => (
              <RouteTile
                key={r.id}
                route={r}
                className={i === 0 ? "sm:col-span-2" : ""}
                sizes={
                  i === 0
                    ? "(min-width: 1280px) 600px, 100vw"
                    : "(min-width: 1280px) 300px, (min-width: 640px) 50vw, 100vw"
                }
              />
            ))}
          </div>
          <OtherRoutes />
        </div>
      </section>
      <Booking />
      <Included />
      <Reviews />
      <Questions />
    </>
  );
}

function Dia({ cards }: Props) {
  const { t, i18n } = useTranslation();
  const top = useCityTop();
  const tx = homeText(i18n.language);
  return (
    <>
      <section id="top" className="pt-[6.25rem]">
        <div className="mx-auto max-w-7xl px-3 pt-3 sm:px-6">
          <Img
            src="/images/knaus/01.jpg"
            alt=""
            loading="eager"
            fetchPriority="high"
            sizes="(min-width: 1280px) 1232px, 100vw"
            className="h-72 w-full rounded-3xl object-cover object-[50%_60%] sm:h-[27rem]"
          />
        </div>
        <div className={`${WRAP} flex flex-col`}>
          <DateBar className="order-2 mt-6 rounded-3xl bg-white sm:relative sm:order-none sm:-mt-11 sm:shadow-[0_18px_40px_-18px_rgba(16,40,58,0.35)]" />
          <div className="mt-7 grid gap-4 sm:mt-12 sm:grid-cols-[1.5fr_1fr] sm:items-end sm:gap-10">
            <h1 className="font-display text-[2.9rem] leading-[1.02] max-[359px]:text-[2.5rem] sm:text-7xl lg:text-[5.4rem]">
              <Keyword className="mb-2 text-muted-foreground" />
              {tx.wake}
            </h1>
            <div>
              <p className="text-lg text-muted-foreground">{top.fromNight}</p>
              <Rating />
            </div>
          </div>
        </div>
      </section>
      <Campers cards={cards} title={tx.campers} />
      <section className="pb-16 sm:pb-24">
        <div className={`${WRAP} grid items-center gap-7 md:grid-cols-2 md:gap-14`}>
          <div>
            <Img
              src="/images/gallery/14.jpg"
              alt=""
              loading="lazy"
              sizes="(min-width: 1280px) 580px, 100vw"
              className="aspect-[4/3] w-full rounded-3xl object-cover"
            />
          </div>
          <div>
            <h2 className={H2}>{tx.included}</h2>
            <IncludedList className="mt-6 grid-cols-2" />
          </div>
        </div>
      </section>
      <section id="routes" className="scroll-mt-32 pb-16 sm:pb-24">
        <div className={WRAP}>
          <Heading title={t("routes.title")} note={tx.priceNote}>
            <AllRoutes />
          </Heading>
          <RoutesMap className="mt-8" />
          <div className="mt-8 grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
            {featuredRoutes.map((r) => (
              <RouteCard
                key={r.id}
                route={r}
                sizes="(min-width: 1280px) 290px, (min-width: 640px) 50vw, 100vw"
              />
            ))}
          </div>
          <OtherRoutes />
        </div>
      </section>
      <Booking />
      <Reviews boxed />
      <Questions />
    </>
  );
}

function Carretera({ cards, days }: Props) {
  const { t, i18n } = useTranslation();
  const top = useCityTop();
  const tx = homeText(i18n.language);
  const facts = useRouteFacts();
  return (
    <>
      <section id="top" className="pt-[6.25rem]">
        <div className={`${WRAP} pt-7 sm:pt-12`}>
          <div className="grid gap-4 sm:grid-cols-[1.5fr_1fr] sm:items-end sm:gap-10">
            <h1 className="font-display text-[2.6rem] leading-[1.05] sm:text-6xl lg:text-7xl">
              <Keyword className="mb-2 text-muted-foreground" />
              {top.question}
            </h1>
            <div>
              <p className="text-lg text-muted-foreground">{tx.chooseRoute}</p>
              <Rating />
            </div>
          </div>
          <div id="routes" className="mt-6 grid scroll-mt-28 gap-4 lg:grid-cols-2">
            <div className="brand-panel rounded-xl bg-background p-2 text-foreground">
              <div className="h-full rounded-lg border-[3px] border-white">
                <h2 className="flex items-center justify-between gap-4 px-4 py-3 font-sans text-lg leading-snug sm:px-5">
                  {tx.departures}
                  <span
                    aria-hidden="true"
                    className="shrink-0 whitespace-nowrap rounded bg-white px-2.5 pb-0.5 pt-1 text-base font-extrabold text-[#0b4a9e]"
                  >
                    A-7
                  </span>
                </h2>
                <ul>
                  {featuredRoutes.map((r) => {
                    const f = facts(r);
                    return (
                      <li key={r.id} className="border-t border-white/60">
                        <Link
                          to="/rutas/$slug"
                          params={{ slug: r.slug }}
                          className="group flex min-h-[4.6rem] items-center gap-4 px-4 py-3 hover:bg-white/10 sm:px-5"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block text-xl font-extrabold leading-tight">
                              {f.name}
                            </span>
                            <span className="mt-0.5 block text-muted-foreground">{f.line}</span>
                            <span className="block text-sm text-muted-foreground">{f.covers}</span>
                          </span>
                          <span className="shrink-0 text-right text-lg font-extrabold">
                            {f.price}
                          </span>
                          <ArrowRight
                            className="hidden h-5 w-5 shrink-0 transition-transform group-hover:translate-x-1 sm:block"
                            aria-hidden="true"
                          />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
            {/* The wrapper: a <picture> would take three cells of the grid. */}
            <div className="relative h-64 overflow-hidden rounded-xl sm:h-96 lg:h-auto">
              <Img
                src="/images/gallery/02.jpg"
                alt=""
                loading="eager"
                fetchPriority="high"
                sizes="(min-width: 1280px) 600px, 100vw"
                className="absolute inset-0 h-full w-full object-cover object-[50%_66%]"
              />
            </div>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-6">
            <AllRoutes />
            <p className="text-sm text-muted-foreground">{tx.priceNote}</p>
          </div>
          <DateBar className="mt-5 rounded-xl" />
        </div>
      </section>
      <Campers cards={cards} title={t("fleet.title_multi")} />
      <section className="bg-surface py-16 sm:py-24">
        <div className={WRAP}>
          {days.length > 0 && (
            <>
              <Heading title={`${tx.dayByDay}: ${facts(featuredRoutes[0]).name}`}>
                <Link to="/rutas/$slug" params={{ slug: featuredRoutes[0].slug }} className={LINK}>
                  {t("hero.viewRoute")} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Heading>
              <ol className="mt-8 grid gap-6 sm:grid-cols-3 sm:gap-5">
                {days.map((d) => (
                  <li key={d.title}>
                    <Img
                      src={d.image}
                      alt={d.alt}
                      loading="lazy"
                      sizes="(min-width: 1280px) 390px, (min-width: 640px) 33vw, 100vw"
                      className="aspect-[16/9] w-full rounded-xl object-cover"
                    />
                    <p className="mt-3 text-lg font-bold leading-snug">{d.title}</p>
                  </li>
                ))}
              </ol>
            </>
          )}
          <RoutesMap className={days.length > 0 ? "mt-12" : ""} />
          <OtherRoutes />
        </div>
      </section>
      <Booking />
      <Included />
      <Reviews />
      <Questions />
    </>
  );
}

// ── the same in all three ───────────────────────────────────────────────────

const Booking = () => (
  <div className="home-shared">
    <BookingCalendar />
    <SeasonStrip />
  </div>
);
const Questions = () => (
  <div className="home-shared">
    <FAQ />
    <Contact />
  </div>
);

function IncludedList({ className }: { className: string }) {
  const { t, i18n } = useTranslation();
  const tx = homeText(i18n.language);
  return (
    <ul className={`grid gap-x-6 ${className}`}>
      {[
        t("fleet.equip.kitchen"),
        t("fleet.equip.bedKitItems"),
        tx.gas,
        tx.capsules,
        tx.parking,
      ].map((item) => (
        <li key={item} className="border-t border-border py-4 font-semibold">
          {item}
        </li>
      ))}
    </ul>
  );
}

function Included() {
  const { t } = useTranslation();
  return (
    <section className="py-16 sm:py-20">
      <div className={WRAP}>
        <h2 className={H2}>{t("fleet.included.title")}</h2>
        <IncludedList className="mt-7 grid-cols-2 lg:grid-cols-5" />
      </div>
    </section>
  );
}

function Reviews({ boxed }: { boxed?: boolean }) {
  const { t, i18n } = useTranslation();
  const tx = homeText(i18n.language);
  const [all, setAll] = useState(false);
  const month = (iso: string) =>
    new Date(`${iso}T12:00:00Z`).toLocaleDateString(
      normalizeLanguage(i18n.language) ?? DEFAULT_LANGUAGE,
      {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      },
    );
  return (
    <section id="reviews" className="scroll-mt-20 py-16 sm:py-20">
      <div className={WRAP}>
        <Heading title={t("reviews.title")}>
          <Rating />
        </Heading>
        <ul className="mt-8 grid gap-5 md:grid-cols-3 md:gap-7">
          {REVIEWS.map((r, i) => (
            // The rest stay in the page for search engines, folded.
            <li
              key={r.name}
              hidden={!all && i > 2}
              className={boxed ? "rounded-3xl bg-surface p-6" : "border-t-2 border-border pt-5"}
            >
              <p className="mb-3 flex gap-0.5" aria-hidden="true">
                {Array.from({ length: r.rating }, (_, j) => (
                  <Star key={j} className="h-4 w-4 fill-primary text-primary" />
                ))}
              </p>
              <p lang={r.lang} className="leading-relaxed">
                {r.text}
              </p>
              <p className="mt-4 font-semibold">{r.name}</p>
              <p className="text-sm text-muted-foreground">
                <a
                  href={r.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="underline underline-offset-2 hover:text-foreground"
                >
                  {r.source}
                </a>
                , {month(r.date)}
              </p>
            </li>
          ))}
        </ul>
        <div className="mt-5 flex flex-wrap gap-x-8">
          <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className={LINK}>
            {all ? tx.fewer : tx.allReviews.replace("{n}", String(REVIEWS.length))}
          </button>
          <a
            href={buildWhatsAppLink(
              "Hola, ya viajé con Camper Retreat VLC y me gustaría dejar una reseña.",
            )}
            target="_blank"
            rel="noopener noreferrer"
            className={LINK}
          >
            {t("reviews.cta")}
          </a>
        </div>
      </div>
    </section>
  );
}
