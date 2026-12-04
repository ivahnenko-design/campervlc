// Checked list of motorhome service points and stopovers around Valencia (owner, 2026-12-04:
// guests keep asking where to fill water, empty grey water and the toilet cassette, and where
// they may sleep or only park by day). Facts come from the places' own sites, town halls and
// OpenStreetMap, each with its sources and the date it was checked; the notes are our own text.
// No Google photos or reviews are copied (Maps Platform terms forbid storing them): each card
// links to Google Maps instead. The same data draws the guide map (scripts/service-places.mjs).
import raw from "./service-places.json";
import type { LanguageCode } from "@/i18n/language";

export type PlaceKind = "area" | "camping" | "service" | "day_parking";
export type Overnight = "yes" | "day_only" | "no";

export interface ServicePlace {
  id: string;
  name: string;
  town: string;
  lat: number;
  lon: number;
  kind: PlaceKind;
  water: boolean | null;
  grey: boolean | null;
  black: boolean | null;
  electricity: boolean | null;
  overnight: Overnight | null;
  /** € per night with services; 0 = free; null = unknown or no overnight. */
  night: number | null;
  /** € for using the service point without staying; 0 = free; null = unknown or not offered. */
  service: number | null;
  url: string | null;
  sources: string[];
  checked: string;
  note: Record<LanguageCode, string>;
}

export const SERVICE_PLACES = raw.places as ServicePlace[];
export const SERVICE_PLACES_CHECKED = raw.checked as string;

/** Our pickup point (Camí del Ribàs 23): the default origin for distances. */
export const BASE = { lat: 39.4324, lon: -0.35992 };

export function km(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r;
  const dLon = (b.lon - a.lon) * r;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export type PlaceFilter = "water" | "grey" | "black" | "night" | "day";

export function matches(p: ServicePlace, f: PlaceFilter) {
  if (f === "water") return p.water === true;
  if (f === "grey") return p.grey === true;
  if (f === "black") return p.black === true;
  if (f === "night") return p.overnight === "yes";
  return p.overnight === "day_only";
}
