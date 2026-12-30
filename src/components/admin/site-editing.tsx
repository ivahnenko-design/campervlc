// What «Автодома» and «Статьи» share: small pieces for editing the texts and photos of the site.
import { useEffect, useRef } from "react";
import { copyWidths, type FleetLang } from "../../../shared/fleet-content.js";
import { btn, focusRing } from "./AdminNav";

export const LANGS: [FleetLang, string][] = [
  ["es", "Испанский"],
  ["en", "Английский"],
  ["de", "Немецкий"],
  ["it", "Итальянский"],
  ["nl", "Нидерландский"],
  ["pl", "Польский"],
  ["fr", "Французский"],
  ["uk", "Украинский"],
];
export const field = `mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-base text-foreground ${focusRing}`;
export const link = `min-h-11 shrink-0 px-1 text-sm font-medium text-primary ${focusRing}`;
export const danger = `${btn} text-destructive`;

export class ApiError extends Error {
  constructor(
    public code: string,
    /** What exactly is wrong, for `bad_card`. */
    public field = "",
    public status = 0,
  ) {
    super(code);
  }
}
/** The photo turned upright, without its GPS mark, as JPEG copies of 480, 960 and up to 1600 px. */
export async function photoCopies(file: File) {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
    throw new ApiError("photo");
  });
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const copies: Record<number, string> = {};
  for (const width of [...copyWidths(w), w]) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = Math.round((h * width) / w);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    copies[width] = canvas.toDataURL("image/jpeg", 0.82);
  }
  bmp.close();
  if (w < 100 || h < 100) throw new ApiError("photo");
  return { copies, w, h };
}

export function Line({
  title,
  note,
  action,
  onClick,
}: {
  title: string;
  note?: string;
  action: string;
  onClick: () => void;
}) {
  return (
    <li className="flex items-start justify-between gap-3 py-2">
      <span className="min-w-0 py-1.5 text-sm">
        <span className="block break-words font-medium">{title}</span>
        {note && <span className="block break-words text-xs text-muted-foreground">{note}</span>}
      </span>
      <button type="button" className={link} aria-label={`${action}: ${title}`} onClick={onClick}>
        {action}
      </button>
    </li>
  );
}

let unsaved: (() => boolean) | null = null;
/** Asked before the section is left: true = nothing typed is lost, or the owner agreed. */
export const mayLeave = () => !unsaved?.() || window.confirm("Уйти без сохранения? Правки пропадут.");

/** While `isDirty()` is true, leaving the section or closing the page asks first. */
export function useUnsaved(isDirty: () => boolean) {
  const now = useRef(isDirty);
  now.current = isDirty;
  useEffect(() => {
    const before = unsaved;
    const check = () => now.current() || !!before?.();
    const onUnload = (e: BeforeUnloadEvent) => check() && e.preventDefault();
    unsaved = check;
    window.addEventListener("beforeunload", onUnload);
    return () => {
      unsaved = before;
      window.removeEventListener("beforeunload", onUnload);
    };
  }, []);
}

export function Dialog({
  title,
  busy,
  onClose,
  mayClose = () => true,
  children,
}: {
  title: string;
  busy: boolean;
  onClose: () => void;
  /** Asked before closing: text typed and not saved. */
  mayClose?: () => boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onKeyDown={(e) => {
        // Chrome lets a page refuse only the first Esc: the key itself is handled here.
        if (e.key !== "Escape") return;
        e.preventDefault();
        if (!busy && mayClose()) onClose();
      }}
      onCancel={(e) => (busy || !mayClose()) && e.preventDefault()}
      onClose={() => ref.current?.isConnected && onClose()}
      className="m-auto max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-lg overflow-y-auto rounded-2xl border border-border bg-card p-4 text-foreground backdrop:bg-black/60 sm:p-5"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{title}</h2>
        <button type="button" className={link} disabled={busy} onClick={() => mayClose() && onClose()}>
          Закрыть
        </button>
      </div>
      {children}
    </dialog>
  );
}

