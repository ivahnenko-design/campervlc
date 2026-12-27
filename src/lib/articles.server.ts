// Articles published in the admin, read by the page loaders (server only).
import type { Lang } from "@/data/routes-content";
import type { PublishedHead } from "../../api/_lib/articles.js";
import { storageReady } from "../../shared/storage-ready.js";

type Reader = ReturnType<typeof import("../../api/_lib/articles.js").createArticleReader>;
let reader: Reader | null = null;

async function open(): Promise<Reader | null> {
  if (!storageReady()) return null;
  reader ??= (await import("../../api/_lib/articles.js")).createArticleReader();
  return reader;
}

/** null = nothing published, or the storage is down: the page shows the text of the code. */
export async function publishedArticle(slug: string) {
  try {
    return (await (await open())?.article(slug)) ?? null;
  } catch (err) {
    console.error("article -", (err as Error).message);
    return null;
  }
}

/** Titles and descriptions of the published articles, for lists and links. */
export async function publishedHeads(): Promise<
  (slug: string, lang: Lang) => { title: string; metaDescription: string } | null
> {
  let all: Record<string, PublishedHead> = {};
  try {
    all = (await (await open())?.published()) ?? {};
  } catch (err) {
    console.error("articles -", (err as Error).message);
  }
  return (slug, lang) => {
    const h = Object.hasOwn(all, slug) ? all[slug] : null;
    const title = h?.title?.[lang];
    const metaDescription = h?.metaDescription?.[lang];
    return title && metaDescription ? { title, metaDescription } : null;
  };
}
