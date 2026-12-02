// Countries where the motorhome may also be driven, with the lessor's written
// authorisation (contract clause 7.2; outside them, Spain only: clause 7.1).
// Stored on the contract data as "countries": ISO codes, comma separated ("FR,PT").
export const ABROAD = ["PT", "FR", "AD", "IT", "DE", "CH", "AT", "BE", "NL", "LU", "GB", "IE", "DK", "SE", "NO", "FI", "IS", "PL", "CZ", "SK", "HU", "SI", "HR", "GR", "CY", "MT", "EE", "LV", "LT"];

/** "FR, pt,XX" -> ["FR", "PT"] (known codes only, contract order kept). */
export function parseCountries(value) {
  const set = new Set(String(value || "").toUpperCase().split(/[\s,;]+/).filter(Boolean));
  return ABROAD.filter((c) => set.has(c));
}

/** Country name in a language ("PT", "es") -> "Portugal". */
export function countryName(code, lang = "es") {
  try {
    return new Intl.DisplayNames([lang], { type: "region" }).of(code) || code;
  } catch {
    return code;
  }
}

/** The authorised territory as the contract prints it. */
export function territoryText(value) {
  const list = parseCountries(value);
  if (!list.length) return "España · Spain (apdo. 7.1 · sec. 7.1)";
  return `España + ${list.map((c) => countryName(c, "es")).join(", ")} (autorizado por el Arrendador, apdo. 7.2 · authorised by the Lessor, sec. 7.2)`;
}
