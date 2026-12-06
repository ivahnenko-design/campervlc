import type { BlankPiece } from "./contract-blanks";
export interface PiecesV9Options {
  contract: Record<string, unknown>;
  data?: Record<string, string>;
  at?: number;
  city?: string;
  place?: string;
  checkin?: Record<string, unknown> | null;
  checkout?: Record<string, unknown> | null;
  lessorName?: string;
  card?: string;
  territory?: string;
  draft?: boolean;
}
export const V9_PDF_PATH: string;
export const V9_LAYOUT_VERSIONS: readonly string[];
export const V9_LAYOUT_PDF_PATHS: readonly string[];
export function usesLayoutV9(version: unknown): boolean;
export function translationPdfPath(version: unknown, lang: string, vehicleId?: string | null): string;
export const LAYOUT_V10_KNAUS: { pages: number; annexPages: { checkin: number; checkout: number } } & Record<string, unknown>;
export const VEHICLE_BLANKS: Record<string, Record<string, { pdf: string; layout: Record<string, unknown>; preview: { base: string; pages: number }; translations: string }>>;
export function vehicleBlankOf(contract: unknown): { pdf: string; layout: Record<string, unknown>; preview: { base: string; pages: number }; translations: string } | null;
export function layoutOf(contract: unknown): { pages: number; annexPages: { checkin: number; checkout: number } } & Record<string, unknown>;
export function signatureAreasOf(contract: unknown): Record<string, unknown>;
export const LAYOUT_V9: { pages: number; annexPages: { checkin: number; checkout: number } } & Record<string, unknown>;
export function piecesV9(o: PiecesV9Options): Array<Record<string, unknown>>;
export function previewPiecesV9(o: PiecesV9Options): Array<BlankPiece & { mark?: boolean; old?: boolean; symbol?: string }>;
export function cardText(card: { brand?: string; last4?: string; holder?: string } | null): string;
export const SIGNATURE_AREAS_V9: Record<string, unknown>;
