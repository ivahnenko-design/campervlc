import { Asset, useRouter, useTags } from "@tanstack/react-router";

/**
 * TanStack's <HeadContent /> with one change: the script preloads get a low priority.
 * On a slow phone connection some 40 preloaded chunks shared the line with the first
 * big picture (the LCP element) and held it back.
 */
export function Head() {
  const tags = useTags();
  const nonce = useRouter().options.ssr?.nonce;
  return (
    <>
      {tags.map((tag) => {
        const t =
          tag.tag === "link" && tag.attrs?.rel === "modulepreload"
            ? { ...tag, attrs: { ...tag.attrs, fetchPriority: "low" } }
            : tag;
        return <Asset {...t} key={`tsr-meta-${JSON.stringify(tag)}`} nonce={nonce} />;
      })}
    </>
  );
}
