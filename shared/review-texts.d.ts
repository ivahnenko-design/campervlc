export type ReviewLang = "es" | "en" | "de" | "it" | "nl" | "pl" | "fr" | "ru" | "uk";

export const REVIEW_LANGS: ReviewLang[];
export function reviewLang(value: unknown): ReviewLang;
export function reviewBranch(score: unknown): "promoter" | "improve";

export const CONFIRMATION_LINE: Record<ReviewLang, string>;

export interface ReviewEmailText {
  subject: string;
  hi: string;
  thanks: string;
  question: string;
  low: string;
  high: string;
  hint: string;
  googleAsk: string;
  googleBtn: string;
  reply: string;
  booking: string;
}
export const EMAIL_TEXT: Record<ReviewLang, ReviewEmailText>;

export interface ReviewPageText {
  saving: string;
  yourScore: string;
  promoTitle: string;
  promoText: string;
  googleBtn: string;
  improveTitle: string;
  improveText: string;
  placeholder: string;
  send: string;
  sent: string;
  googleSmall: string;
  error: string;
  badLink: string;
}
export const PAGE_TEXT: Record<ReviewLang, ReviewPageText>;
