// Is there a document on this photo? Read with Tesseract in this browser (free,
// the photo is not sent anywhere for it). "unknown": the check could not run or
// took too long; the photo is taken and staff look at it.
import { flattenShadows, looksLikeDocument } from "../../shared/doc-photo.js";

export type DocCheck = "ok" | "no" | "unknown";

const SIDE = 1800;
const LIMIT_MS = 25_000;

/** Part of the photo [x, y, w, h] (shares of 1), turned, grey, without shadows. */
function prepare(img: HTMLImageElement, part: readonly number[], turn: 0 | 90 | 270) {
  const [px, py, pw, ph] = part;
  const sw = img.naturalWidth * pw;
  const sh = img.naturalHeight * ph;
  const scale = SIDE / Math.max(sw, sh);
  const w = Math.round(sw * scale);
  const h = Math.round(sh * scale);
  const canvas = document.createElement("canvas");
  canvas.width = turn ? h : w;
  canvas.height = turn ? w : h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((turn * Math.PI) / 180);
  ctx.drawImage(img, img.naturalWidth * px, img.naturalHeight * py, sw, sh, -w / 2, -h / 2, w, h);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const rgba = pixels.data;
  const grey = new Uint8ClampedArray(canvas.width * canvas.height);
  for (let i = 0; i < grey.length; i++)
    grey[i] = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
  const flat = flattenShadows(grey, canvas.width, canvas.height);
  for (let i = 0; i < flat.length; i++) {
    rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = flat[i];
    rgba[i * 4 + 3] = 255;
  }
  ctx.putImageData(pixels, 0, 0);
  // Not the canvas itself: tesseract.js would call toBlob, which can wait for seconds.
  return canvas.toDataURL("image/png");
}

const ALL = [0, 0, 1, 1] as const;
/** Whole photo, closer to the middle and the lower half (shot from afar), lying sideways. */
const TRIES = [
  [ALL, 0],
  [[0.1, 0.25, 0.8, 0.5], 0],
  [[0, 0.45, 1, 0.5], 0],
  [ALL, 90],
  [ALL, 270],
] as const;

// One photo at a time: several readers at once are too much for a weak phone.
let queue: Promise<unknown> = Promise.resolve();
export function checkDocPhoto(dataUrl: string): Promise<DocCheck> {
  const mine = queue.then(() => check(dataUrl));
  queue = mine;
  return mine;
}

/** Never rejects: a failure is "unknown". */
async function check(dataUrl: string): Promise<DocCheck> {
  let stop = () => {};
  let over = false;
  const read = async (): Promise<DocCheck> => {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    const { createWorker, PSM } = await import("tesseract.js");
    const worker = await createWorker("eng");
    stop = () => void worker.terminate();
    if (over) {
      stop();
      return "unknown";
    }
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
    for (const [part, turn] of TRIES) {
      if (over) return "unknown";
      const { data } = await worker.recognize(prepare(img, part, turn));
      if (looksLikeDocument(data.words)) return "ok";
    }
    return "no";
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      read().catch((): DocCheck => "unknown"),
      new Promise<DocCheck>((resolve) => {
        timer = setTimeout(() => resolve("unknown"), LIMIT_MS);
      }),
    ]);
  } finally {
    over = true;
    clearTimeout(timer);
    stop();
  }
}
