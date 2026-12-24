import type { ImgHTMLAttributes } from "react";
import variants from "@/data/image-variants.json";
import { UPLOADED, copyWidths, photoUrl } from "../../shared/fleet-content.js";

/**
 * A site photo with its responsive copies: AVIF and WebP at the widths
 * scripts/images.mjs made (src/data/image-variants.json), the original JPG/PNG as
 * the fallback <img>. `sizes` says how wide the photo is shown so the browser can
 * pick the smallest copy that is sharp enough; width/height default to the
 * original's, which reserves the space before the photo loads (no layout shift).
 * A photo without copies yet renders as a plain <img>.
 */
type Variant = { w: number; h: number; widths: number[] };
const VARIANTS = variants as Record<string, Variant>;

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "srcSet"> & {
  src: string;
  alt: string;
  /** Displayed width, e.g. "(min-width: 1024px) 768px, 100vw". */
  sizes?: string;
};

export function Img({ src, sizes = "100vw", width, height, decoding = "async", ...rest }: Props) {
  // Uploaded in the admin: JPEG copies made on the owner's device.
  const up = UPLOADED.exec(src);
  if (up) {
    const own = Number(up[2]);
    const srcSet = [...copyWidths(own), own].map((w) => `${photoUrl(up[1], w)} ${w}w`).join(", ");
    return (
      <img src={src} srcSet={srcSet} sizes={sizes} width={width} height={height} decoding={decoding} {...rest} />
    );
  }
  const v = VARIANTS[src];
  if (!v) return <img src={src} width={width} height={height} decoding={decoding} {...rest} />;
  const set = (ext: string) =>
    v.widths.map((w) => `${src.replace(/\.(jpe?g|png)$/i, `-${w}.${ext}`)} ${w}w`).join(", ");
  return (
    // display: contents keeps the <picture> out of the layout, so the <img> sizes and
    // positions exactly as a bare <img> would (flex items, absolute fills, % heights).
    <picture className="contents">
      <source type="image/avif" srcSet={set("avif")} sizes={sizes} />
      <source type="image/webp" srcSet={set("webp")} sizes={sizes} />
      <img
        src={src}
        width={width ?? v.w}
        height={height ?? v.h}
        decoding={decoding}
        {...rest}
      />
    </picture>
  );
}
