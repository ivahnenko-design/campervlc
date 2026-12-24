import type { Article, ArticleText } from "../../shared/article-content.js";
export interface PublishedHead { id: string; at: string; title: ArticleText; metaDescription: ArticleText }
export function createArticleReader(): {
  published(): Promise<Record<string, PublishedHead>>;
  article(slug: string): Promise<{ id: string; at: string; content: Article } | null>;
};
