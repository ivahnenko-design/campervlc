import { useMemo } from "react";
import { countryCode } from "./CountrySelect";

// Phone as "country code from a list + the number" (owner, 2026-12-04: tapping is
// faster than typing on a phone). Stored as one string: "+34 600112233".

const DIAL: Record<string, string> = {
  ES: "34",
  GB: "44",
  DE: "49",
  FR: "33",
  NL: "31",
  BE: "32",
  IT: "39",
  PT: "351",
  UA: "380",
  IE: "353",
  CH: "41",
  AT: "43",
  PL: "48",
  SE: "46",
  DK: "45",
  NO: "47",
  FI: "358",
  IS: "354",
  LU: "352",
  CZ: "420",
  SK: "421",
  HU: "36",
  RO: "40",
  BG: "359",
  GR: "30",
  HR: "385",
  SI: "386",
  RS: "381",
  LT: "370",
  LV: "371",
  EE: "372",
  MD: "373",
  CY: "357",
  MT: "356",
  AD: "376",
  MC: "377",
  GI: "350",
  TR: "90",
  IL: "972",
  MA: "212",
  US: "1",
  CA: "1",
  MX: "52",
  AR: "54",
  BR: "55",
  CL: "56",
  CO: "57",
  PE: "51",
  VE: "58",
  UY: "598",
  AU: "61",
  NZ: "64",
  JP: "81",
  CN: "86",
  IN: "91",
  ZA: "27",
  AE: "971",
  GE: "995",
  AM: "374",
  AZ: "994",
  KZ: "7",
  BY: "375",
  RU: "7",
};

function nameIn(code: string, lang: string) {
  try {
    return new Intl.DisplayNames([lang], { type: "region" }).of(code) || code;
  } catch {
    return code;
  }
}

/** "+34 600 11 22 33" -> ["34", "600112233"]; unknown prefix -> ["", whole]. */
function split(value: string): [string, string] {
  const v = String(value || "").trim();
  if (!v.startsWith("+") && !v.startsWith("00")) return ["", v.replace(/[^\d]/g, "")];
  const digits = v.replace(/^00/, "+").replace(/[^\d]/g, "");
  const codes = [...new Set(Object.values(DIAL))].sort((a, b) => b.length - a.length);
  const c = codes.find((x) => digits.startsWith(x));
  return c ? [c, digits.slice(c.length)] : ["", `+${digits}`];
}

export function PhoneField({
  value,
  onChange,
  lang,
  homeCountry,
  className,
  invalid,
  autoComplete = "off",
}: {
  value: string;
  onChange: (v: string) => void;
  lang: string;
  /** Country of residence: its code is offered first when nothing is chosen yet. */
  homeCountry?: string;
  className?: string;
  invalid?: boolean;
  /** "tel" where the guest fills in their own number on their own phone. */
  autoComplete?: string;
}) {
  const [code, number] = split(value);
  const fallback = DIAL[countryCode(homeCountry)] || "34";
  const dial = code || (number.startsWith("+") ? "" : fallback);
  const options = useMemo(() => {
    const collator = new Intl.Collator(lang);
    return Object.entries(DIAL)
      .map(([c, d]) => [c, d, nameIn(c, lang)] as const)
      .sort((a, b) => collator.compare(a[2], b[2]));
  }, [lang]);
  const emit = (d: string, n: string) => {
    // Contacts often keep the number as "0034 600...": the same as "+34 600...".
    const digits = n.replace(/^\s*00/, "+").replace(/[^\d+]/g, "");
    onChange(!digits ? "" : digits.startsWith("+") || !d ? digits : `+${d} ${digits}`);
  };
  return (
    <div className="flex gap-2">
      <select
        aria-label="+"
        className={`${className || ""} !w-28 shrink-0 ${invalid ? "border-destructive" : ""}`}
        value={dial}
        onChange={(e) => emit(e.target.value, number)}
      >
        <option value="">+…</option>
        {options.map(([c, d, n]) => (
          <option key={c} value={d}>
            +{d} {n}
          </option>
        ))}
      </select>
      <input
        className={`${className || ""} min-w-0 flex-1 ${invalid ? "border-destructive" : ""}`}
        type="tel"
        inputMode="tel"
        autoComplete={autoComplete}
        value={number}
        onChange={(e) => emit(dial, e.target.value)}
      />
    </div>
  );
}
