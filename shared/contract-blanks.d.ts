export interface BlankPiece {
  page: number;
  x: number;
  top: number;
  bottom: number;
  maxX: number;
  cover: [number, number] | null;
  text: string;
  center?: boolean;
  rule?: boolean;
  mark?: boolean;
  old?: boolean;
  symbol?: string;
  color?: string;
}
export const DOC_LABEL: Record<string, string>;
export const BLANKS_V8: unknown;
export function kmTotalText(contract: Record<string, unknown>): string;
export function blankValues(contract: Record<string, unknown>, data: Record<string, string>, o: { at: number; city?: string; place?: string }): Record<string, string>;
export function rowRules(data: Record<string, string>): number[];
export function blankPieces(contract: Record<string, unknown>, data: Record<string, string>, o: { at: number; city?: string; place?: string }): BlankPiece[];
