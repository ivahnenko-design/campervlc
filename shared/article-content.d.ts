import type { FleetText } from "./fleet-content.js";
export type ArticleText = FleetText;
export type TextKind = "title" | "lead" | "metaTitle" | "metaDescription" | "text" | "button";
export type ArticlePhoto =
  | { code: string }
  | { src: string; w?: number; h?: number; credit?: string; creditUrl?: string };
export interface ArticleBlock {
  title: ArticleText;
  paragraphs: ArticleText[];
  list: ArticleText[];
  links: { href: string; text: ArticleText }[];
  photo: ArticlePhoto | null;
  alt?: ArticleText;
}
export interface Article {
  photo: ArticlePhoto | null;
  title: ArticleText;
  lead?: ArticleText;
  metaTitle: ArticleText;
  metaDescription: ArticleText;
  intro: ArticleText;
  blocks: ArticleBlock[];
  tips: ArticleText[];
  check?: ArticleText;
  faq: { q: ArticleText; a: ArticleText }[];
  ctaText: ArticleText;
  ctaButton: ArticleText;
}
export interface ToTranslate { ru: string; kind: TextKind; was: ArticleText | null }
export const SLUG: RegExp;
export const MAX_BLOCKS: number;
export const LIMITS: Record<"title" | "lead" | "metaTitle" | "metaDescription" | "intro" | "heading" | "paragraph" | "item" | "alt" | "tip" | "check" | "question" | "answer" | "ctaText" | "ctaButton" | "link", number>;
export function cleanArticle(raw: unknown, options?: { complete?: boolean | "saved" }): Article;
export function mapArticle(a: Article, change: (t: ArticleText, kind: TextKind) => ArticleText): Article;
export function textsOfArticle(a: Article): { text: ArticleText; kind: TextKind }[];
export function sameArticle(a: Article | null, b: Article | null): boolean;
export function changedParts(now: Article, site: Article): number;
export function withLines(old: ArticleText[], lines: string[]): ArticleText[];
export function shareTranslations(now: Article, site: Article): Article;
export function untranslated(now: Article, site: Article): ToTranslate[];
export function portions(items: ToTranslate[], max?: number, most?: number): ToTranslate[][];
export function lostIn(ru: string, translated: string): ("figures" | "links")[];
export function brokenLink(s: string): boolean;
