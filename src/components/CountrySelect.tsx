import { useMemo } from "react";
import { ISO3, toIso3 } from "../../shared/iso3.js";

// Country fields (nationality, country of residence, licence country) as a list
// instead of free text (owner, 2026-12-04). Shown in the guest's language, stored
// as the Spanish name ("España", "Alemania"): the contract is in Spanish and
// shared/iso3.js turns it into the ministry's alpha-3 code.

/** The usual guests' countries first, then all the others alphabetically. */
const TOP = [
  "ES",
  "GB",
  "DE",
  "FR",
  "NL",
  "BE",
  "IT",
  "PT",
  "UA",
  "IE",
  "CH",
  "AT",
  "PL",
  "SE",
  "DK",
  "NO",
  "US",
];
const SKIP = new Set(["AQ", "BV", "HM", "TF", "UM", "GS", "IO"]);

const A3_A2: Record<string, string> = Object.fromEntries(
  Object.entries(ISO3).map(([a2, a3]) => [a3, a2]),
);

function nameIn(code: string, lang: string) {
  try {
    return new Intl.DisplayNames([lang], { type: "region" }).of(code) || code;
  } catch {
    return code;
  }
}

/** Spanish name to store for a code. */
export const storedCountry = (code: string) => nameIn(code, "es");

/** ISO alpha-2 of a typed or stored country ("España", "Espana", "ESP") or "". */
export function countryCode(value: string | undefined | null) {
  const a3 = toIso3(value || "");
  return a3 ? A3_A2[a3] || "" : "";
}

export function CountrySelect({
  value,
  onChange,
  lang,
  className,
  placeholder,
  id,
  autoComplete,
}: {
  value: string;
  onChange: (stored: string) => void;
  lang: string;
  className?: string;
  placeholder: string;
  id?: string;
  autoComplete?: string;
}) {
  const options = useMemo(() => {
    const collator = new Intl.Collator(lang);
    const rest = Object.keys(ISO3)
      .filter((c) => !TOP.includes(c) && !SKIP.has(c))
      .map((c) => [c, nameIn(c, lang)] as const)
      .sort((a, b) => collator.compare(a[1], b[1]));
    return { top: TOP.map((c) => [c, nameIn(c, lang)] as const), rest };
  }, [lang]);
  const code = countryCode(value);
  // A value the list does not know (old free text) stays visible until changed.
  const unknown = !!value && !code;
  return (
    <select
      id={id}
      autoComplete={autoComplete}
      className={className}
      value={unknown ? "__raw" : code}
      onChange={(e) => onChange(e.target.value ? storedCountry(e.target.value) : "")}
    >
      <option value="">{placeholder}</option>
      {unknown && <option value="__raw">{value}</option>}
      {options.top.map(([c, n]) => (
        <option key={c} value={c}>
          {n}
        </option>
      ))}
      <option disabled>──────────</option>
      {options.rest.map(([c, n]) => (
        <option key={c} value={c}>
          {n}
        </option>
      ))}
    </select>
  );
}

export const COUNTRY_KEYS = new Set([
  "nationality",
  "country",
  "licenseCountry",
  "extraDriverNationality",
  "extraDriverCountry",
  "extraDriverLicCountry",
]);
