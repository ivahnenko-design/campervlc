import type { ReactNode } from "react";
import { hrefWithLanguage } from "@/i18n/language";
import { LINK_PATTERN } from "@/lib/linked-text";

/**
 * Text with internal links written as [anchor](/path) inside the content strings
 * of routes and guides. Rendered as a plain <a href>, so the link is in the HTML
 * sent by the server. The path keeps the page language (?lang=xx, none for Spanish).
 * Only paths that start with "/" are links: any other brackets stay text.
 * FAQ answers are not rendered through here: they go into the FAQPage JSON-LD as plain text.
 */
export function LinkedText({ text, lang }: { text: string; lang: string }) {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(LINK_PATTERN)) {
    const at = m.index ?? 0;
    if (at > last) parts.push(text.slice(last, at));
    parts.push(
      <a
        key={at}
        href={hrefWithLanguage(m[2], lang)}
        className="text-primary underline underline-offset-4 hover:brightness-110"
      >
        {m[1]}
      </a>,
    );
    last = at + m[0].length;
  }
  if (!parts.length) return <>{text}</>;
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}
