import { useEffect, useState } from "react";
import { useChosenCamper } from "@/lib/vehicle-choice";
import { track } from "@/lib/analytics";
import { useTranslation } from "react-i18next";
import { MapPin, Instagram, MessageCircle, Clock, Navigation, ExternalLink } from "lucide-react";
import { SectionHeader } from "./Fleet";
import { Img } from "./Img";
import {
  buildWhatsAppLink,
  INSTAGRAM_URL,
  INSTAGRAM_HANDLE,
  BUSINESS_ADDRESS,
  PICKUP_ADDRESS,
  MAPS_OPEN_URL,
  MAPS_ROUTE_URL,
} from "@/lib/constants";
import { FLEET } from "@/data/fleet";
import { DEFAULT_LANGUAGE, normalizeLanguage } from "@/i18n/language";
import { DEFAULT_VEHICLE_ID, activeVehicles, cityName } from "../../shared/vehicles.js";

// Pickup places besides Valencia (PICKUP_ADDRESS).
const otherPickups = activeVehicles().filter((v) => v.id !== DEFAULT_VEHICLE_ID);

/** Map picture and Google Maps links of each pickup place. Alicante: Google finds the house by its address. */
const PLACES: Record<string, { image: string; alt: string; open: string; route: string }> = Object.fromEntries(
  FLEET.map(({ id, vehicle }) => [
    id,
    id === DEFAULT_VEHICLE_ID
      ? { image: "/images/map-pickup.jpg", alt: "contact.map_alt", open: MAPS_OPEN_URL, route: MAPS_ROUTE_URL }
      : {
          image: "/images/map-pickup-alicante.jpg",
          alt: "contact.map_alt_alc",
          open: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(vehicle.pickupAddress)}`,
          route: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(vehicle.pickupAddress)}`,
        },
  ]),
);

export function Contact() {
  const { t, i18n } = useTranslation();
  const chosen = useChosenCamper();
  // Only the map switches here, not the camper of the booking; a new choice of camper moves the map too.
  const [mapId, setMapId] = useState(chosen.id);
  useEffect(() => setMapId(chosen.id), [chosen.id]);
  const place = PLACES[mapId];
  const mapCity = FLEET.find((c) => c.id === mapId)!.vehicle.city.slug;
  const lang = normalizeLanguage(i18n.language) ?? DEFAULT_LANGUAGE;
  const waLink = buildWhatsAppLink(`Hola, me interesa alquilar la camper en ${chosen.vehicle.city.es}.`);

  return (
    <section id="contact" className="py-24 sm:py-32 border-t border-border/40">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeader title={t("contact.title")} />

        <div className="mt-12 grid gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
          <div className="rounded-2xl border border-border/60 bg-surface p-7 sm:p-9">
            <ul className="space-y-5">
              <li className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-5 w-5 text-primary" />
                <span className="text-foreground">
                  <span className="block text-xs uppercase tracking-wider text-muted-foreground">{t("contact.address")}</span>
                  <span className="font-mono-num">{BUSINESS_ADDRESS}</span>
                </span>
              </li>
              <li className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-5 w-5 text-primary" />
                <span className="text-foreground">
                  <span className="block text-xs uppercase tracking-wider text-muted-foreground">{t("contact.pickup")}</span>
                  <span className="block font-mono-num">{PICKUP_ADDRESS}</span>
                  {otherPickups.map((v) => (
                    <span key={v.id} className="mt-2 block font-mono-num">{v.pickupAddress}</span>
                  ))}
                  {otherPickups.length > 0 && <span className="block text-xs text-muted-foreground">{t("contact.alc_hours")}</span>}
                </span>
              </li>
              <li>
                <a
                  href={INSTAGRAM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 text-foreground hover:text-primary transition-colors"
                >
                  <Instagram className="h-5 w-5 text-primary" />
                  <span>{INSTAGRAM_HANDLE}</span>
                </a>
              </li>
              <li>
                <a
                  onClick={() => track("contact_whatsapp", { place: "contact" })}
                  href={waLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-[#25D366] px-5 py-3.5 text-sm font-semibold text-[#0a0e1a] hover:brightness-110 transition"
                >
                  <MessageCircle className="h-4 w-4" />
                  {t("contact.whatsapp")}
                </a>
              </li>
              <li className="flex items-start gap-3 text-sm text-muted-foreground">
                <Clock className="mt-0.5 h-4 w-4" />
                <span>{t("contact.hours")}</span>
              </li>
            </ul>
          </div>

          <div className="overflow-hidden rounded-2xl border border-border/60 bg-surface">
            {FLEET.length > 1 && (
              <div role="group" aria-label={t("contact.pickup")} className="flex gap-1 border-b border-border/60 p-2">
                {FLEET.map((c) => {
                  const on = c.id === mapId;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        setMapId(c.id);
                        track("click_map", { action: "city", city: c.vehicle.city.slug });
                      }}
                      className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-colors ${
                        on ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                      {cityName(c.vehicle, lang)}
                    </button>
                  );
                })}
              </div>
            )}
            <a
              href={place.open}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => track("click_map", { action: "open", city: mapCity })}
              className="block"
            >
              <Img
                key={mapId}
                src={place.image}
                sizes="(min-width: 1024px) 600px, 100vw"
                alt={t(place.alt)}
                width={1200}
                height={640}
                loading="lazy"
                decoding="async"
                className="aspect-[1200/640] w-full object-cover"
              />
            </a>
            <div className="flex flex-wrap items-center gap-3 p-4">
              <a
                href={place.route}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => track("click_map", { action: "route", city: mapCity })}
                className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:brightness-110 transition"
              >
                <Navigation className="h-4 w-4" />
                {t("contact.map_route")}
              </a>
              <a
                href={place.open}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => track("click_map", { action: "open", city: mapCity })}
                className="inline-flex items-center gap-2 rounded-full border border-border/60 px-4 py-2 text-sm text-foreground hover:text-primary transition-colors"
              >
                <ExternalLink className="h-4 w-4" />
                {t("contact.map_open")}
              </a>
              <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noopener noreferrer"
                className="ml-auto text-[11px] text-muted-foreground hover:text-foreground"
              >
                {t("contact.map_credit")}
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
