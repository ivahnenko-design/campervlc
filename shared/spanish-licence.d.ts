export function isSpain(country: string | undefined | null): boolean;
export function licenceNumberOf(d?: {
  licenseNumber?: string;
  licenseCountry?: string;
  docType?: string | null;
  docNumber?: string;
}): string;
export function extraLicenceNumberOf(d?: Record<string, string | undefined>): string;
