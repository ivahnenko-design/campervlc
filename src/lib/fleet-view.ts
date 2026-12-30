// What the camper card shows: from the owner's published card when there is one,
// otherwise from the code (src/data/fleet.ts and the translation files).
import {
  FLEET_LANGS,
  type FleetContent,
  type FleetLang,
  type FleetPhoto,
  type FleetText,
  type PhotoPlace,
} from "../../shared/fleet-content.js";
import type { Camper } from "@/data/fleet";

/** Text of the camper by its key ("equip.solar"), null when it has none. */
export type Get = (key: string) => string | null;

export interface CardView {
  image: string;
  photos: FleetPhoto[];
  tiles: { src: string; place: PhotoPlace; at: number }[];
  headline: string;
  beds: string[];
  engine: string;
  gearbox: string;
  water: string;
  fridge: string;
  sockets: string | null;
  equip: { icon: string; title: string; text: string | null }[];
}

const EQUIP: [icon: string, items?: string][] = [
  ["bedKit", "bedKitItems"],
  ["kitchen", "kitchenItems"],
  ["welcome", "welcomeItems"],
  ["outdoor", "outdoorItems"],
  ["climate", "climateItems"],
  ["solar"],
  ["water"],
  ["tv"],
  ["child"],
];

const photosOf = (camper: Camper): FleetPhoto[] =>
  camper.photos.map((p, i) => {
    const place = camper.tiles.find((t) => t.at === i)?.labelKey;
    return { src: p.src, thumb: p.thumb, w: p.w, h: p.h, ...(place ? { place } : {}) };
  });

/** The big photo and the three tiles; photos from the code keep their own cropped copies. */
function pictures(camper: Camper, photos: FleetPhoto[]) {
  const tiles = (["kitchen", "bedroom", "outside"] as const).flatMap((place) => {
    const at = photos.findIndex((p) => p.place === place);
    if (at < 0) return [];
    const own = camper.tiles.find((t) => t.labelKey === place);
    const src = own && camper.photos[own.at]?.src === photos[at].src ? own.src : photos[at].src;
    return [{ src, place, at }];
  });
  const image = photos[0].src === camper.photos[0].src ? camper.image : photos[0].src;
  return { image, photos, tiles };
}

export function viewFromCode(camper: Camper, get: Get): CardView {
  const text = (key: string) => get(key) ?? "";
  return {
    ...pictures(camper, photosOf(camper)),
    headline: text("showcase.headline"),
    beds: ["specs.bed1", "specs.bed2", "specs.bed3"].flatMap((k) => get(k) ?? []),
    engine: text("tech.engineValue"),
    gearbox: text("tech.transmissionValue"),
    water: text("tech.freshWaterValue"),
    fridge: text("tech.fridge"),
    sockets: get("tech.sockets"),
    equip: EQUIP.flatMap(([icon, items]) => {
      const title = get(`equip.${icon}`);
      return title ? [{ icon, title, text: items ? get(`equip.${items}`) : null }] : [];
    }),
  };
}

export function viewFromCard(camper: Camper, card: FleetContent, language: string): CardView {
  const lang = language.slice(0, 2) as FleetLang;
  const tx = (t: FleetText) => t[lang] || t.en || t.es || t.ru;
  return {
    ...pictures(camper, card.photos),
    headline: tx(card.headline),
    beds: card.beds.map(tx),
    engine: tx(card.engine),
    gearbox: tx(card.gearbox),
    water: tx(card.water),
    fridge: tx(card.fridge),
    sockets: card.sockets ? tx(card.sockets) : null,
    equip: card.equip.map((e) => ({
      icon: e.icon,
      title: tx(e.title),
      text: e.text ? tx(e.text) : null,
    })),
  };
}

/** The camper's own texts win; beds, equipment and sockets never come from the other camper. */
export function getter(textKey: string | undefined, raw: Get): Get {
  if (!textKey) return (key) => raw(`fleet.${key}`);
  const own = /^(equip\.|specs\.|tech\.sockets)/;
  return (key) => raw(`${textKey}.${key}`) ?? (own.test(key) ? null : raw(`fleet.${key}`));
}

/** The card as the code has it, in all languages: where the owner's first edit starts from. */
export function cardFromCode(camper: Camper, getFor: (lang: FleetLang) => Get): FleetContent {
  const views = FLEET_LANGS.map(
    (l) => [l, viewFromCode(camper, getter(camper.textKey, getFor(l)))] as const,
  );
  const all = (pick: (v: CardView) => string | null | undefined) =>
    Object.fromEntries(views.map(([l, v]) => [l, pick(v) || ""])) as unknown as FleetText;
  const ru = views.find(([l]) => l === "ru")![1];
  return {
    photos: ru.photos,
    headline: all((v) => v.headline),
    engine: all((v) => v.engine),
    gearbox: all((v) => v.gearbox),
    water: all((v) => v.water),
    fridge: all((v) => v.fridge),
    ...(ru.sockets ? { sockets: all((v) => v.sockets) } : {}),
    beds: ru.beds.map((_, i) => all((v) => v.beds[i])),
    equip: ru.equip.map((e, i) => ({
      icon: e.icon,
      title: all((v) => v.equip[i]?.title),
      ...(e.text ? { text: all((v) => v.equip[i]?.text) } : {}),
    })),
  };
}
