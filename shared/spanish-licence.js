// A Spanish driving licence carries the holder's DNI/NIE as its number (field 5),
// and has no separate number to ask for (owner, 2026-12-04). When the licence is
// Spanish and the document is a DNI or NIE, the licence number is the document number.

const SPAIN = /^(espa(ñ|n)a|spain|es|esp|spanien|spagna|spanje|espagne|испания|іспанія|reino de espa(ñ|n)a)$/i;

/** "España", "Spain", "ES"… -> true */
export function isSpain(country) {
  return SPAIN.test(String(country || "").trim().replace(/\.$/, ""));
}

/** Licence number to report: the one given, else the DNI/NIE of a Spanish licence holder. */
export function licenceNumberOf({ licenseNumber, licenseCountry, docType, docNumber } = {}) {
  if (String(licenseNumber || "").trim()) return String(licenseNumber).trim();
  if (isSpain(licenseCountry) && (docType === "dni" || docType === "nie")) return String(docNumber || "").trim();
  return "";
}

/** Same for the additional driver (extraDriver* fields). */
export function extraLicenceNumberOf(d = {}) {
  return licenceNumberOf({
    licenseNumber: d.extraDriverLicense,
    licenseCountry: d.extraDriverLicCountry,
    docType: d.extraDriverDocType,
    docNumber: d.extraDriverDoc,
  });
}
