import { useState } from "react";
import { ABROAD, countryName, parseCountries } from "../../shared/countries-abroad";

/**
 * "Leaving Spain?" No (default) / Yes; Yes opens the countries of clause 7.2 as
 * tick boxes. Value: "FR,PT"; No clears it. Portugal shows the toll rule of 7.2.
 */
export function CountryPicker({
  value,
  onChange,
  lang,
  portugalNote,
  yesLabel,
  noLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  lang: string;
  portugalNote: string;
  yesLabel: string;
  noLabel: string;
}) {
  const chosen = parseCountries(value);
  const [abroad, setAbroad] = useState(chosen.length > 0);
  const toggle = (c: string) => {
    const next = chosen.includes(c) ? chosen.filter((x) => x !== c) : [...chosen, c];
    onChange(parseCountries(next.join(",")).join(","));
  };
  const pill = (on: boolean) =>
    `flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-medium transition ${
      on ? "border-primary bg-primary/15 text-foreground" : "border-border text-muted-foreground"
    }`;
  return (
    <div>
      <div className="flex gap-2">
        <label className={pill(!abroad)}>
          <input
            type="radio"
            className="h-4 w-4"
            checked={!abroad}
            onChange={() => {
              setAbroad(false);
              onChange("");
            }}
          />
          {noLabel}
        </label>
        <label className={pill(abroad)}>
          <input
            type="radio"
            className="h-4 w-4"
            checked={abroad}
            onChange={() => setAbroad(true)}
          />
          {yesLabel}
        </label>
      </div>
      {abroad && (
        <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-3">
          {ABROAD.map((c) => (
            <label key={c} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="h-5 w-5 shrink-0"
                checked={chosen.includes(c)}
                onChange={() => toggle(c)}
              />
              {countryName(c, lang)}
            </label>
          ))}
        </div>
      )}
      {abroad && chosen.includes("PT") && (
        <p className="mt-3 rounded-lg border border-primary/50 bg-primary/10 px-3 py-2 text-sm">
          {portugalNote}
        </p>
      )}
    </div>
  );
}
