// Reads an EU-format driving licence photo in the browser with Tesseract (free,
// the photo stays on the phone). The card numbers its fields: 4a issue date,
// 4b expiry, 5 licence number; the back has the category table, where row B
// gives the date class B was obtained (column 10). Only what is found is
// returned; the staff check everything against the card anyway.

const DATE = /(\d{2})[.\/\-\s](\d{2})[.\/\-\s](\d{4}|\d{2})/;

function iso(m: RegExpMatchArray | null): string {
  if (!m) return "";
  const [, d, mo, y0] = m;
  let y = y0;
  if (y.length === 2) {
    const n = Number(y);
    y = String(n > 60 ? 1900 + n : 2000 + n);
  }
  const dd = Number(d);
  const mm = Number(mo);
  if (dd < 1 || dd > 31 || mm < 1 || mm > 12) return "";
  return `${y}-${mo}-${d}`;
}

/** Field "4b. 27.12.2029" -> the date after the field number. */
function fieldDate(text: string, field: string): string {
  const re = new RegExp(`(?:^|\\s)${field.replace(".", "\\.?")}[.)\\s:]+([^\\n]{0,24})`, "i");
  const m = text.match(re);
  return m ? iso(m[1].match(DATE)) : "";
}

// Words printed on the card -> the country (Spanish name, as the form stores it).
const ISSUERS: [RegExp, string][] = [
  [/PERMISO DE CONDUC|REINO DE ESPA|DIRECCI[OÓ]N GENERAL DE TR[AÁ]FICO|\bDGT\b/i, "España"],
  [/F[UÜ]HRERSCHEIN|BUNDESREPUBLIK/i, "Alemania"],
  [/PERMIS DE CONDUIRE.*(?:FRAN[CÇ]AISE|FRANCE)|R[EÉ]PUBLIQUE FRAN/i, "Francia"],
  [/PATENTE DI GUIDA|REPUBBLICA ITALIANA/i, "Italia"],
  [/RIJBEWIJS.*NEDERLAND|KONINKRIJK DER NEDERLANDEN/i, "Países Bajos"],
  [/BELGI[EË]|BELGIQUE|ROYAUME DE BELG/i, "Bélgica"],
  [/CARTA DE CONDU[CÇ][AÃ]O|REP[UÚ]BLICA PORTUGUESA/i, "Portugal"],
  [/UNITED KINGDOM|\bDVLA\b|DRIVING LICENCE.*\bUK\b/i, "Reino Unido"],
  [/IRELAND|[EÉ]IRE|CEAD/i, "Irlanda"],
  [/ПОСВІДЧЕННЯ ВОДІЯ|UKRAINE|УКРА[ЇI]НА/i, "Ucrania"],
  [/PRAWO JAZDY|POLSKA/i, "Polonia"],
  [/K[ÖO]RKORT|SVERIGE/i, "Suecia"],
  [/KØREKORT|DANMARK/i, "Dinamarca"],
  [/F[ØO]RERKORT|NORGE/i, "Noruega"],
  [/SCHWEIZ|SUISSE|SVIZZERA/i, "Suiza"],
  [/REPUBLIK [ÖO]STERREICH/i, "Austria"],
];

async function ocr(dataUrl: string, langs: string): Promise<string> {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker(langs);
  try {
    const { data } = await worker.recognize(dataUrl);
    return data.text || "";
  } finally {
    await worker.terminate();
  }
}

export async function readLicence(
  front?: string | null,
  back?: string | null,
): Promise<Record<string, string> | null> {
  const out: Record<string, string> = {};
  if (front) {
    const text = await ocr(front, "eng");
    const issued = fieldDate(text, "4a");
    const expiry = fieldDate(text, "4b");
    if (issued) out.licenseIssued = issued;
    if (expiry) out.licenseExpiry = expiry;
    const num = text.match(/(?:^|\s)5[.)\s:]+([A-Z0-9][A-Z0-9 \-]{4,20})/i);
    if (num) out.licenseNumber = num[1].replace(/\s+/g, "").toUpperCase();
    const issuer = ISSUERS.find(([re]) => re.test(text.replace(/\n/g, " ")));
    if (issuer) out.licenseCountry = issuer[1];
  }
  if (back) {
    const text = await ocr(back, "eng");
    // Row of category B (not BE / B1): "B  28.04.1999  27.12.2029".
    const row = text
      .split("\n")
      .find((l) => /^\W{0,3}B(?![E1A-Z0-9])\W/.test(l.trim()) && DATE.test(l));
    const since = row ? iso(row.match(DATE)) : "";
    if (since) out.licenseBSince = since;
  }
  return Object.keys(out).length ? out : null;
}
