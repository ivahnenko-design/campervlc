// Is there an ID document or a driving licence on the photo? Decided from the
// words OCR finds in it (src/components/doc-check.ts). Measured on real document
// photos against photos of kitchens, doors, mugs: a document gives 4 words or
// more, other photos 3 at most. The back of a licence is a table with hardly any
// words, so its category codes and dates count too. It does not tell whether the
// document is genuine or whose it is: staff check that at pickup.

const CATEGORY = /^(AM|A1|A2|B1|C1|D1|BE|B1E|C1E|CE|D1E|DE|BTP|LCM|LVA|LVC|TE)$/;
const DATE = /\d{2}[./-]\d{2}[./-]\d{2}/;

/** @param {{ text: string, confidence: number }[]} words */
export function looksLikeDocument(words) {
  const list = (words || []).map((w) => ({
    text: String(w.text || "").replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, ""),
    sure: Number(w.confidence) || 0,
  }));
  const read = list.filter((w) => w.sure >= 60 && /[A-Za-z0-9]{3,}/.test(w.text)).length;
  const categories = new Set(list.filter((w) => w.sure >= 40 && CATEGORY.test(w.text)).map((w) => w.text)).size;
  const dates = list.filter((w) => w.sure >= 40 && DATE.test(w.text)).length;
  return read >= 4 || categories >= 2 || dates >= 2;
}

/**
 * Grey pixels divided by the brightness around them: the shadow of a hand or a
 * phone goes away and the letters stay.
 * @param {Uint8Array|Uint8ClampedArray} grey  one byte per pixel
 */
export function flattenShadows(grey, width, height, radius = 20) {
  const line = width + 1;
  const sum = new Float64Array(line * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += grey[y * width + x];
      sum[(y + 1) * line + x + 1] = sum[y * line + x + 1] + row;
    }
  }
  const out = new Uint8ClampedArray(width * height);
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(height, y + radius);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(width, x + radius);
      const total = sum[y1 * line + x1] - sum[y0 * line + x1] - sum[y1 * line + x0] + sum[y0 * line + x0];
      const mean = total / ((x1 - x0) * (y1 - y0));
      out[y * width + x] = (grey[y * width + x] / (mean + 1) - 0.55) * 510;
    }
  }
  return out;
}
