import { ABROAD, countryName, parseCountries } from "../../shared/countries-abroad";

/**
 * Countries besides Spain, as tick boxes (contract clause 7.2). Value: "FR,PT".
 * Portugal shows the toll rule of clause 7.2 right away.
 */
export function CountryPicker({
  value,
  onChange,
  lang,
  portugalNote,
}: {
  value: string;
  onChange: (v: string) => void;
  lang: string;
  portugalNote: string;
}) {
  const chosen = parseCountries(value);
  const toggle = (c: string) => {
    const next = chosen.includes(c) ? chosen.filter((x) => x !== c) : [...chosen, c];
    onChange(parseCountries(next.join(",")).join(","));
  };
  return (
    <div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-3">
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
      {chosen.includes("PT") && (
        <p className="mt-3 rounded-lg border border-primary/50 bg-primary/10 px-3 py-2 text-sm">
          {portugalNote}
        </p>
      )}
    </div>
  );
}
