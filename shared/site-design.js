// The looks of the public site the owner switches between in the admin («Дизайн»).
// "actual" is the site as it always was: with it nothing on the page changes.
export const DESIGNS = ["actual", "noche", "dia", "carretera"];
export const DEFAULT_DESIGN = "actual";
/** The admin's «Посмотреть» sets it in the owner's own browser: only that browser sees the look. */
export const PREVIEW_COOKIE = "design-preview";

export const isDesign = (value) => typeof value === "string" && DESIGNS.includes(value);

/** Staff screens and the contract the guest signs keep one look, whatever the site wears. */
export const keepsDefault = (pathname) => /^\/(admin|gestor|sign)(\/|$)/.test(pathname || "");
