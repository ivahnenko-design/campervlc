// The look of the site for this request: the owner's preview (a cookie in the owner's
// own browser) or what is switched on in the admin («Дизайн»).
import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import {
  DEFAULT_DESIGN,
  PREVIEW_COOKIE,
  isDesign,
  type SiteDesign,
} from "../../shared/site-design.js";
import { storageReady } from "../../shared/storage-ready.js";

export interface DesignState {
  design: SiteDesign;
  preview: boolean;
}

let reader: (() => Promise<SiteDesign>) | null = null;

export const fetchDesign = createServerFn({ method: "GET" }).handler(
  async (): Promise<DesignState> => {
    const wanted = getCookie(PREVIEW_COOKIE);
    if (isDesign(wanted)) return { design: wanted, preview: true };
    if (!storageReady()) return { design: DEFAULT_DESIGN, preview: false };
    try {
      reader ??= (await import("../../api/_lib/design.js")).createDesignReader();
      return { design: await reader(), preview: false };
    } catch (err) {
      console.error("site design -", (err as Error).message);
      return { design: DEFAULT_DESIGN, preview: false };
    }
  },
);
