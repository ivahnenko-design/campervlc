export type SiteDesign = "actual" | "noche" | "dia" | "carretera";
export const DESIGNS: SiteDesign[];
export const DEFAULT_DESIGN: SiteDesign;
export const PREVIEW_COOKIE: string;
export function isDesign(value: unknown): value is SiteDesign;
export function keepsDefault(pathname: string): boolean;
