// Both campers side by side: what they are, where they are picked up, from what price.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Images } from "lucide-react";
import type { FleetContent } from "../../../shared/fleet-content.js";
import { cityName } from "../../../shared/vehicles.js";
import { FLEET, type Camper } from "@/data/fleet";
import { kmPerNightFor, pricesFor, withIva } from "@/utils/pricing";
import { getter, viewFromCard, viewFromCode } from "@/lib/fleet-view";
import { chooseCamper } from "@/lib/vehicle-choice";
import { hrefWithLanguage } from "@/i18n/language";
import { Img } from "@/components/Img";
import { Lightbox } from "@/components/Lightbox";
import { SpecModal } from "@/components/Fleet";
import { homeText } from "./home-text";
import { Heading, LINK, WRAP, toBooking } from "./parts";

export function Campers({ cards, title }: { cards: Record<string, FleetContent>; title: string }) {
  return (
    <section id="fleet" className="scroll-mt-20 py-16 sm:py-24">
      <div className={WRAP}>
        <Heading title={title} />
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {FLEET.map((c) => (
            <CamperCard key={c.id} camper={c} card={cards[c.id]} />
          ))}
        </div>
      </div>
    </section>
  );
}

function CamperCard({ camper, card }: { camper: Camper; card?: FleetContent }) {
  const { t, i18n } = useTranslation();
  const tx = homeText(i18n.language);
  const [details, setDetails] = useState(false);
  const [photos, setPhotos] = useState(false);
  const view = card
    ? viewFromCard(camper, card, i18n.language)
    : viewFromCode(
        camper,
        getter(camper.textKey, (key) => (i18n.exists(key) ? t(key) : null)),
      );
  const from = camper.vehicle.availableFrom;
  const startsLater = !!from && new Date(`${from}T00:00:00`) > new Date();
  const [before, after] = tx.night.split("{p}");
  const seats = camper.textKey ? t(`${camper.textKey}.quick.seats`) : t("fleet.quick.seats");
  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-border/70 bg-surface">
      <button
        type="button"
        onClick={() => setPhotos(true)}
        className="relative block w-full cursor-zoom-in"
      >
        <Img
          src={view.image}
          alt={camper.name}
          loading="lazy"
          sizes="(min-width: 1280px) 600px, (min-width: 768px) 50vw, 100vw"
          className="aspect-[4/3] w-full object-cover object-[50%_62%] md:aspect-[8/5]"
        />
        <span className="absolute bottom-3 right-3 inline-flex items-center gap-2 rounded-full bg-[#08111b]/85 px-3 py-2 text-sm font-medium text-white">
          <Images className="h-4 w-4" aria-hidden="true" />{" "}
          {t("fleet.showcase.photos", { n: view.photos.length })}
        </span>
      </button>
      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <p className="font-semibold text-primary">
          {tx.pickupIn.replace("{city}", cityName(camper.vehicle, i18n.language))}
          {startsLater &&
            ` · ${t("fleet.available_from", { date: new Date(`${from}T12:00:00`).toLocaleDateString(i18n.language, { day: "numeric", month: "long" }) })}`}
        </p>
        <h3 className="mt-1 font-display text-2xl">{camper.name}</h3>
        <p className="mt-1 text-muted-foreground">{view.headline}</p>
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-muted-foreground">
          <li>{seats}</li>
          <li>{view.gearbox}</li>
          <li>{t("extras.km_100", { km: kmPerNightFor(camper.id) })}</li>
        </ul>
        <p className="mt-4">
          {before}
          <strong className="text-2xl">{withIva(pricesFor(camper.id).low)} €</strong>
          {after}
        </p>
        <div className="mt-auto flex flex-wrap items-center gap-x-6 gap-y-1 pt-4">
          <a
            href={hrefWithLanguage("/#booking", i18n.language)}
            onClick={(e) => {
              chooseCamper(camper.id);
              toBooking(e, "camper_card");
            }}
            className="inline-flex min-h-12 items-center justify-center rounded-full bg-primary px-6 font-bold text-primary-foreground transition hover:brightness-105"
          >
            {t("hero.chooseDates")}
          </a>
          <button type="button" onClick={() => setDetails(true)} className={LINK}>
            {t("fleet.showcase.equipment")}
          </button>
        </div>
      </div>
      {details && <SpecModal camper={camper} view={view} onClose={() => setDetails(false)} />}
      {photos && (
        <Lightbox
          photos={view.photos}
          start={0}
          alt={camper.name}
          closeLabel={t("fleet.close")}
          onClose={() => setPhotos(false)}
        />
      )}
    </article>
  );
}
