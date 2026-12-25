// Guests' places, reviews and "checked today" marks on /mapa: types and requests
// (/api/contract?scope=places). Everything sent is hidden until the owner approves it.
import type { PlaceKind } from "@/data/service-places";

export type UgcKind = "review" | "check" | "place";
export type UgcStatus = "pending" | "approved" | "rejected";

export interface CheckData {
  water: boolean | null;
  grey: boolean | null;
  black: boolean | null;
  overnight: boolean | null;
  fee: "free" | "paid" | null;
  price: number | null;
}
export interface ReviewData {
  rating: number;
  text: string;
}
export interface NewPlaceData {
  lat: number;
  lon: number;
  kind: PlaceKind;
  name: string;
  town: string;
  water: boolean | null;
  grey: boolean | null;
  black: boolean | null;
  electricity: boolean | null;
  overnight: "yes" | "no" | null;
  fee: "free" | "paid" | null;
  price: number | null;
  text: string;
}

/** Approved entries, as GET public gives them (api/_lib/places-ugc.js, buildPublic). */
interface Signed {
  lang: string;
  /** ISO time. */
  date: string;
}
export type Review = ReviewData & Signed & { id: string; name: string };
export type Check = CheckData & Signed & { name: string };
/** In the public file the place's name is `placeName`; `author` is who added it. */
export type GuestPlaceData = Omit<NewPlaceData, "name"> &
  Signed & { id: string; placeName: string; author: string };

export interface PublicData {
  places: GuestPlaceData[];
  reviews: Record<string, Review[]>;
  checks: Record<string, Check>;
}

/** One of the guest's own submissions; times are ISO strings. */
export interface Submission {
  id: string;
  kind: UgcKind;
  placeId: string;
  status: UgcStatus;
  createdAt: string;
  updatedAt: string;
  lang: string;
  name: string;
  data: Partial<ReviewData & CheckData & NewPlaceData>;
}

export class UgcError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

async function call(action: string, body?: unknown): Promise<unknown> {
  const res = await fetch(`/api/contract?scope=places&action=${action}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await res.json().catch(() => null)) as { code?: string } | null;
  if (!res.ok || !json) throw new UgcError(json?.code || "default");
  return json;
}

export async function loadPublic(): Promise<PublicData> {
  const json = (await call("public")) as Partial<PublicData>;
  // A host without the API answers with something else: then there is no block at all.
  if (!Array.isArray(json.places)) throw new UgcError("default");
  return { places: json.places, reviews: json.reviews ?? {}, checks: json.checks ?? {} };
}

export async function loadMine(): Promise<Submission[]> {
  const json = (await call("mine")) as { items?: Submission[] };
  return json.items ?? [];
}

export const sendReview = (body: ReviewData & { placeId: string; lang: string }) =>
  call("review", body);
export const sendCheck = (body: CheckData & { placeId: string; lang: string }) =>
  call("check", body);
export const sendPlace = (body: NewPlaceData & { lang: string }) => call("place", body);
export const deleteMine = (id: string) => call("delete", { id });
export const deleteAllMine = () => call("delete-all", {});
