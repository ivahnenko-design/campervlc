export const EXTRA_FIELDS: [key: string, main: string, type: "text" | "date" | "tel" | "sex" | "docType", max: number][];
export const EXTRA_KEYS: string[];
export const EXTRA_TO_MAIN: Record<string, string>;
export const MAIN_TO_EXTRA: Record<string, string>;
export function hasExtraDriver(data: Record<string, string> | null | undefined): boolean;
export function extraAsMain(data: Record<string, string> | null | undefined): Record<string, string>;
export function missingExtra(data: Record<string, string> | null | undefined): string[];
export const OPTIONAL_EXTRA: Set<string>;
