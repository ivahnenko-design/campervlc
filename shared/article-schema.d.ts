export declare const SITE: string;
export declare const LOGO: string;
export declare const MIN_WIDE: number;

export interface SchemaImage {
  src: string;
  width?: number;
  height?: number;
}

export declare function articleImages(
  hero: SchemaImage | undefined,
  others?: SchemaImage[],
): Record<string, unknown>[];

export declare function articleSchema(p: {
  url: string;
  headline: string;
  description: string;
  lang: string;
  datePublished?: string;
  dateModified?: string;
  images?: Record<string, unknown>[];
  breadcrumb: { name: string; item: string }[];
  extra?: Record<string, unknown>[];
}): Record<string, unknown>;
