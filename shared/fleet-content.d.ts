export type FleetLang = "es" | "en" | "de" | "it" | "nl" | "pl" | "fr" | "ru" | "uk";
export type FleetText = { ru: string } & Partial<Record<FleetLang, string>>;
export type PhotoPlace = "kitchen" | "bedroom" | "outside";
export type FactKey = "headline" | "engine" | "gearbox" | "water" | "fridge" | "sockets";
export interface FleetPhoto { src: string; thumb: string; w: number; h: number; place?: PhotoPlace }
export interface FleetEquip { icon: string; title: FleetText; text?: FleetText }
export interface FleetContent {
  photos: FleetPhoto[];
  headline: FleetText;
  engine: FleetText;
  gearbox: FleetText;
  water: FleetText;
  fridge: FleetText;
  sockets?: FleetText;
  beds: FleetText[];
  equip: FleetEquip[];
}
export const FLEET_LANGS: FleetLang[];
export const EQUIP_ICONS: string[];
export const PHOTO_PLACES: PhotoPlace[];
export const FACTS: FactKey[];
export const UPLOADED: RegExp;
export const PHOTO_FILE: RegExp;
export function photoUrl(sha: string, width: number): string;
export function copyWidths(width: number): number[];
export function cleanFleetContent(raw: unknown, options?: { complete?: boolean | "saved" }): FleetContent;
export function textsOf(c: FleetContent): FleetText[];
export function isTranslated(text: FleetText): boolean;
export function mapTexts(c: FleetContent, change: (t: FleetText) => FleetText): FleetContent;
export function line(s: unknown): string;
export function ordered(text: FleetText | undefined): string[] | undefined;
export function withRussian(text: FleetText | undefined | null, ru: string): FleetText;
export const MAX_PHOTOS: number;
export const MAX_BEDS: number;
export function fillFrom(text: FleetText, known: FleetText | undefined): FleetText;
export function sameCard(a: FleetContent | null, b: FleetContent | null): boolean;
export function countChanges(now: FleetContent, site: FleetContent): number;
