/**
 * An amount typed by hand: "1200", "1 200", "1.200" (Spanish thousands), "1.234,50", "799.9".
 * NaN when it can be read in two ways or is not an amount.
 */
export function parseAmount(text) {
  const s = String(text ?? "").replace(/\s/g, "");
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) return Number(s.replace(/\./g, "").replace(",", "."));
  return /^\d+([.,]\d{1,2})?$/.test(s) ? Number(s.replace(",", ".")) : NaN;
}
