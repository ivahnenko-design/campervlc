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
export const LAYOUT_V9: { pages: number; annexPages: { checkin: number; checkout: number } } & Record<string, unknown>;
export function piecesV9(o: PiecesV9Options): Array<Record<string, unknown>>;
export function previewPiecesV9(o: PiecesV9Options): Array<BlankPiece & { mark?: boolean; old?: boolean; symbol?: string }>;
export function cardText(card: { brand?: string; last4?: string; holder?: string } | null): string;
export const SIGNATURE_AREAS_V9: Record<string, unknown>;
