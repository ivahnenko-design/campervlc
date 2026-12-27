import type { SiteDesign } from "../../shared/site-design.js";
export function createDesignReader(): () => Promise<SiteDesign>;
