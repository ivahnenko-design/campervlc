/**
 * Internal links written inside the content strings of routes and guides as
 * [anchor](/path). Only paths that start with "/" count; any other brackets stay text.
 * Rendered by src/components/LinkedText.tsx.
 */
export const LINK_PATTERN = /\[([^\]\n]+)\]\((\/[^)\s]*)\)/g;

/** The same text without the link markup, for JSON-LD and other plain-text uses. */
export function stripLinks(text: string): string {
  return text.replace(LINK_PATTERN, "$1");
}
