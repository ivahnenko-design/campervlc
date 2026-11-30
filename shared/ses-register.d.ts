export const LESSOR: string;
export function registerRow(
  c: unknown,
  more?: { vehicle?: unknown; kmPickup?: number | null; kmReturn?: number | null; booking?: unknown; card?: unknown },
): [string, string | number][];
export function registerCsv(rows: [string, string | number][][]): string;
