// The additional driver: the same data as the main driver, because the
// Interior Ministry asks it for every driver (Real Decreto 933/2021, annex II:
// "Datos del segundo conductor — los mismos que el anterior") and the insurer's
// conditions (age, licence B held 2 years) apply to every driver.
// [form key, the main driver's key it mirrors, input type, max length]

export const EXTRA_FIELDS = [
  ["extraDriverName", "fullName", "text", 120],
  ["extraDriverSex", "sex", "sex", 1],
  ["extraDriverDocType", "docType", "docType", 10],
  ["extraDriverDoc", "docNumber", "text", 40],
  ["extraDriverDocExpiry", "docExpiry", "date", 10],
  ["extraDriverBirthDate", "birthDate", "date", 10],
  ["extraDriverNationality", "nationality", "text", 60],
  ["extraDriverStreet", "street", "text", 160],
  ["extraDriverCity", "city", "text", 80],
  ["extraDriverPostalCode", "postalCode", "text", 20],
  ["extraDriverCountry", "country", "text", 60],
  ["extraDriverPhone", "phone", "tel", 40],
  ["extraDriverLicense", "licenseNumber", "text", 40],
  ["extraDriverLicCountry", "licenseCountry", "text", 60],
  ["extraDriverBSince", "licenseBSince", "date", 10],
  ["extraDriverLicExpiry", "licenseExpiry", "date", 10],
];
export const EXTRA_KEYS = EXTRA_FIELDS.map((f) => f[0]);
export const EXTRA_TO_MAIN = Object.fromEntries(EXTRA_FIELDS.map(([k, m]) => [k, m]));
export const MAIN_TO_EXTRA = Object.fromEntries(EXTRA_FIELDS.map(([k, m]) => [m, k]));

/** Like the main driver, the licence number may stay empty. */
export const OPTIONAL_EXTRA = new Set(["extraDriverLicense"]);

export const hasExtraDriver = (data) => !!String(data?.extraDriverName || "").trim();

/** The additional driver's data under the main driver's keys (for the shared rules). */
export function extraAsMain(data) {
  return Object.fromEntries(EXTRA_FIELDS.map(([k, m]) => [m, String(data?.[k] || "").trim()]));
}

/** Keys still empty for an additional driver that was started. */
export function missingExtra(data) {
  if (!hasExtraDriver(data)) return [];
  return EXTRA_KEYS.filter((k) => !OPTIONAL_EXTRA.has(k) && !String(data?.[k] || "").trim());
}
