// The look the page wears, read once by the root route (src/routes/__root.tsx).
import { useRouterState } from "@tanstack/react-router";
import {
  DEFAULT_DESIGN,
  PREVIEW_COOKIE,
  keepsDefault,
  type SiteDesign,
} from "../../shared/site-design.js";
import type { DesignState } from "./design.functions";

/** What the root route loaded, for loaders and heads that get the matches. */
export const designOfRoot = (data: unknown): SiteDesign =>
  (data as DesignState | undefined)?.design ?? DEFAULT_DESIGN;

/** Staff screens and the contract always get "actual", also while the site wears another look. */
export function useDesign(): SiteDesign {
  return useRouterState({
    select: (s) =>
      keepsDefault(s.location.pathname) ? DEFAULT_DESIGN : designOfRoot(s.matches[0]?.loaderData),
  });
}

/** Whether the owner is looking at a look the guests do not see. */
export const useDesignPreview = () =>
  useRouterState({
    select: (s) =>
      !keepsDefault(s.location.pathname) &&
      !!(s.matches[0]?.loaderData as DesignState | undefined)?.preview,
  });

/** Null ends the preview. An hour is enough to look around. */
export function setDesignPreview(design: SiteDesign | null) {
  document.cookie = `${PREVIEW_COOKIE}=${design ?? ""}; path=/; max-age=${design ? 3600 : 0}; samesite=lax`;
}
