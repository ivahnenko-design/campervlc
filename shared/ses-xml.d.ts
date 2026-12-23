export function splitName(
  fullName: string,
  surname?: string,
  bookingName?: string,
  bookingSurname?: string,
): { given: string; first: string; second: string; guessed: boolean };
export function buildSesRentalXml(p: {
  contract: {
    id: string;
    number?: string;
    startDate: string;
    endDate: string;
    pickupTime?: string;
    returnTime?: string;
    email?: string;
    phone?: string;
    guestName?: string;
    guestSurname?: string;
    source?: string;
    signedAt?: number | null;
    guestSignedAt?: number | null;
  };
  data: Record<string, string> | null;
  vehicle: unknown;
  kmPickup: number | null;
  kmReturn?: number | null;
  guestIne?: string;
  extraIne?: string;
}): { xml: string; problems: string[] };
