import { useMemo, useState } from "react";
import { Droplet, ExternalLink, LocateFixed, Map as MapIcon, Moon, Navigation, Plug, Star, Sun, Toilet, Waves } from "lucide-react";
import {
  BASES,
  SERVICE_PLACES,
  km,
  matches,
  type PlaceFilter,
  type ServicePlace,
  type Zone,
} from "@/data/service-places";
import type { LanguageCode } from "@/i18n/language";
import { hrefWithLanguage } from "@/i18n/language";
import { PLACES_MAP_TEXT } from "./places-map-text";
import { PLACES_TEXT } from "./service-places-text";

// The checked list of service points under the guide map: filter chips (all must match),
// sorted by distance from our base or, after one tap, from the phone's own location.
// Links only: directions and the place on Google Maps (photos and reviews stay on Google).

const FILTERS: PlaceFilter[] = ["water", "grey", "black", "night", "day"];

const directions = (p: ServicePlace) =>
  `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}`;
const onGoogle = (p: ServicePlace) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.name}, ${p.town}`)}`;

export function ServicePlaces({
  lang,
  zone = "valencia",
  initial = [],
}: {
  lang: LanguageCode;
  zone?: Zone;
  /** Filters switched on when the page opens (e.g. the waste guide starts on grey + toilet). */
  initial?: PlaceFilter[];
}) {
  const t = PLACES_TEXT[lang] ?? PLACES_TEXT.es;
  const [on, setOn] = useState<PlaceFilter[]>(initial);
  const [origin, setOrigin] = useState<{ lat: number; lon: number } | null>(null);
  const [locating, setLocating] = useState<"" | "busy" | "fail">("");

  const list = useMemo(() => {
    const from = origin ?? BASES[zone];
    return SERVICE_PLACES.filter((p) => p.zone === zone && on.every((f) => matches(p, f)))
      .map((p) => ({ p, d: km(from, p) }))
      .sort((a, b) => a.d - b.d);
  }, [on, origin, zone]);

  const toggle = (f: PlaceFilter) =>
    setOn((cur) => {
      if (cur.includes(f)) return cur.filter((x) => x !== f);
      // "Overnight" and "daytime only" exclude each other.
      const rest = cur.filter((x) => !(f === "night" && x === "day") && !(f === "day" && x === "night"));
      return [...rest, f];
    });

  const locate = () => {
    if (!("geolocation" in navigator)) return setLocating("fail");
    setLocating("busy");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setOrigin({ lat: pos.coords.latitude, lon: pos.coords.longitude });
        setLocating("");
      },
      () => setLocating("fail"),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  };

  const chip = (active: boolean) =>
    `rounded-full border px-3 py-1.5 text-sm transition ${
      active
        ? "border-primary bg-primary text-primary-foreground"
        : "border-border/60 bg-surface text-foreground/85 hover:border-primary/60"
    }`;

  return (
    <section className="mt-12" id="lista">
      <h2 className="font-display text-2xl sm:text-3xl text-foreground mb-2">{t.title}</h2>
      <p className="mb-5 text-sm text-muted-foreground">{t.lead}</p>

      <div className="flex flex-wrap gap-2">
        <button type="button" className={chip(on.length === 0)} onClick={() => setOn([])}>
          {t.all}
        </button>
        {FILTERS.map((f) => (
          <button key={f} type="button" className={chip(on.includes(f))} onClick={() => toggle(f)}>
            {t.filters[f]}
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={locate}
          className="inline-flex items-center gap-2 rounded-full border border-primary/50 px-4 py-2 text-sm font-medium text-primary hover:bg-primary/10"
        >
          <LocateFixed className="h-4 w-4" />
          {locating === "busy" ? t.nearBusy : t.near}
        </button>
        <a
          href={hrefWithLanguage(zone === "valencia" ? "/mapa" : `/mapa?from=${zone}`, lang)}
          className="inline-flex items-center gap-2 rounded-full border border-primary/50 px-4 py-2 text-sm font-medium text-primary hover:bg-primary/10"
        >
          <MapIcon className="h-4 w-4" />
          {PLACES_MAP_TEXT[lang].anchor}
        </a>
        {locating === "fail" && <span className="text-xs text-muted-foreground">{t.nearFail}</span>}
      </div>

      <ul className="mt-6 space-y-3">
        {list.length === 0 && <li className="text-sm text-muted-foreground">{t.none}</li>}
        {list.map(({ p, d }) => (
          <li key={p.id} className="rounded-2xl border border-border/60 bg-surface p-4 sm:p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h3 className="font-semibold text-foreground">{p.name}</h3>
              <span className="text-xs text-muted-foreground">
                {d.toFixed(d < 10 ? 1 : 0)} {origin ? t.fromYou : t.fromBase}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {t.kinds[p.kind]} · {p.town}
            </p>

            <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
              {p.overnight === "yes" && (
                <Badge icon={<Moon className="h-3.5 w-3.5" />} tone="ok" text={t.night} />
              )}
              {p.overnight === "day_only" && (
                <Badge icon={<Sun className="h-3.5 w-3.5" />} tone="warn" text={t.dayOnly} />
              )}
              {p.overnight === "no" && <Badge tone="muted" text={t.noNight} />}
              {p.water && <Badge icon={<Droplet className="h-3.5 w-3.5" />} text={t.filters.water} />}
              {p.grey && <Badge icon={<Waves className="h-3.5 w-3.5" />} text={t.filters.grey} />}
              {p.black && <Badge icon={<Toilet className="h-3.5 w-3.5" />} text={t.filters.black} />}
              {p.electricity && <Badge icon={<Plug className="h-3.5 w-3.5" />} text={t.electricity} />}
              {price(p, t) && <Badge tone="price" text={price(p, t)!} />}
            </div>

            {p.note[lang] && (
              <p className="mt-3 text-sm leading-relaxed text-foreground/85">{p.note[lang]}</p>
            )}

            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm">
              <a
                href={directions(p)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
              >
                <Navigation className="h-4 w-4" /> {t.route}
              </a>
              <a
                href={onGoogle(p)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-foreground/80 hover:text-primary"
              >
                <Star className="h-4 w-4" /> {t.google}
              </a>
              {p.url && (
                <a
                  href={p.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-foreground/80 hover:text-primary"
                >
                  <ExternalLink className="h-4 w-4" /> {t.site}
                </a>
              )}
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-muted-foreground">{t.warn}</p>
    </section>
  );
}

function price(p: ServicePlace, t: (typeof PLACES_TEXT)["es"]): string | null {
  const parts: string[] = [];
  if (p.overnight === "yes" && p.night != null) parts.push(p.night === 0 ? t.free : `${p.night} ${t.perNight}`);
  if (p.service != null && (p.overnight !== "yes" || p.night == null))
    parts.push(p.service === 0 ? `${t.free} · ${t.serviceOnly}` : `${p.service} € · ${t.serviceOnly}`);
  if (!parts.length && p.overnight === "day_only" && p.night === 0) parts.push(t.free);
  return parts.length ? parts.join(" · ") : null;
}

function Badge({
  icon,
  text,
  tone = "info",
}: {
  icon?: React.ReactNode;
  text: string;
  tone?: "info" | "ok" | "warn" | "muted" | "price";
}) {
  const cls = {
    info: "border-sky-400/30 bg-sky-400/10 text-sky-200",
    ok: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200",
    warn: "border-amber-400/40 bg-amber-400/10 text-amber-200",
    muted: "border-border/60 bg-muted/40 text-muted-foreground",
    price: "border-primary/40 bg-primary/10 text-foreground",
  }[tone];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 ${cls}`}>
      {icon}
      {text}
    </span>
  );
}
