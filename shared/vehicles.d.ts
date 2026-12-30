// Hand-written types for ./vehicles.js (plain ESM shared with api/).
// Keep in sync with the exports there.

export type Lang = "es" | "en" | "de" | "it" | "nl" | "pl" | "fr" | "ru" | "uk";

export interface Vehicle {
  availableFrom?: string;
  /** Test window: the site ignores Yescapa feed days before this date. */
  yescapaIgnoreBefore?: string;
  id: string;
  active: boolean;
  city: Record<Lang, string> & { slug: string };
  pickupAddress: string;
  coords: { lat: number; lng: number } | null;
  /** Normalised: "1022MPG". Empty while unknown. */
  plate: string;
  /** As written on the car: "1022 MPG". */
  plateDisplay: string;
  brand: string;
  model: string;
  /** Chassis number (bastidor); "" while unknown. */
  vin: string;
  /** Colour as on the technical sheet, in Spanish; "" while unknown. */
  color: string;
  /** Outside size in metres, to compare with height and length limits on the way. */
  heightM: number;
  lengthM: number;
  /** Brand code of the Interior Ministry table (SES.HOSPEDAJES). */
  sesBrand: string;
  /** Pickup/return address for the ministry, with the INE town code; null while unknown. */
  sesPickup: { provincia: string; municipio: string; direccion: string; codigoMunicipio: string; codigoPostal: string } | null;
  name: string;
  capacity: number;
  ownerKey: "owner" | "partner" | string;
  yescapaIcalEnv: string | null;
  contractPdfPath: string;
  /** Outline drawing for damage marks in the handover report (acta); null = none yet. */
  diagram: VehicleDiagram | null;
}

export interface VehicleDiagram {
  /** Public path of the PNG, e.g. "/images/acta/vlc-yearling.png". */
  path: string;
  width: number;
  height: number;
}

export const VEHICLES: Vehicle[];
export const DEFAULT_VEHICLE_ID: string;
export const OWNER_EMAIL_ENV: Record<string, string>;

export function getVehicle(id: string): Vehicle | null;
export function activeVehicles(): Vehicle[];
export function isActiveVehicleId(id: unknown): boolean;
export function defaultVehicle(): Vehicle;
export function vehicleOf(record: { vehicleId?: unknown } | null | undefined): string;
export function normalizePlate(value: unknown): string;
export function vehicleByPlate(plate: unknown): Vehicle | null;
export function vehicleByCity(slug: unknown): Vehicle | null;
export function cityName(vehicle: Vehicle | string, lang?: string): string;
export function vehicleLabel(vehicle: Vehicle | string): string;

export function daysBeforeAvailable(vehicleId?: string | null): string[];
export function yescapaDays(vehicleId: string | null | undefined, days: Iterable<string>): string[];
