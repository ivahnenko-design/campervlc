// The routes as the home page shows them: map stops, card photo, price of the whole trip.
// The articles themselves live in routes-content.ts.
import {
  EXTRAS,
  MIN_NIGHTS,
  calculateQuote,
  longStayDiscountPct,
  parseIsoDate,
  pricesFor,
  withIva,
} from "@/utils/pricing";
import { DEFAULT_VEHICLE_ID } from "../../shared/vehicles.js";

/** dy: vertical label nudge in map px, for stops that sit almost on top of each other. */
type Stop = { name: string; lat: number; lng: number; side?: "l" | "r"; dy?: number };
export type HeroRoute = {
  id:
    | "r1"
    | "r2"
    | "r3"
    | "r4"
    | "r5"
    | "r6"
    | "r7"
    | "r8"
    | "r9"
    | "r10"
    | "r11"
    | "r12"
    | "r13"
    | "r14"
    | "r15";
  slug: string;
  /** Nights used for the "whole trip from" price; null = no fixed trip (festivals). */
  nights: number | null;
  /** Camper the trip starts with, for its price; the default one is handed over in Valencia. */
  vehicleId?: string;
  /** Draw a line through the stops (false = separate venues). */
  path: boolean;
  /** Photo from the route article (src/data/routes-content.ts), shown in a free corner of the map. */
  photo?: string;
  /** Author · licence for photos that need attribution. */
  photoCredit?: string;
  stops: Stop[];
};

// Stops follow the order of the day-by-day guides in src/data/routes-content.ts.
export const ROUTES: HeroRoute[] = [
  {
    id: "r1",
    slug: "costa-blanca",
    nights: 3,
    path: true,
    photo: "/images/routes/costa-blanca-hero-map.jpg",
    stops: [
      { name: "Cullera", lat: 39.16, lng: -0.25 },
      { name: "Gandía", lat: 38.97, lng: -0.18 },
      { name: "Jávea", lat: 38.79, lng: 0.17 },
      { name: "Calpe", lat: 38.64, lng: 0.05 },
      { name: "Altea", lat: 38.6, lng: -0.05 },
      { name: "Villajoyosa", lat: 38.51, lng: -0.23 },
      { name: "Alicante", lat: 38.35, lng: -0.48 },
    ],
  },
  {
    id: "r13",
    slug: "provincia-alicante",
    nights: 5,
    vehicleId: "alc-partner",
    path: true,
    photo: "/images/routes/provincia-alicante-hero-map.jpg",
    photoCredit: "Diego Delso · CC BY-SA 4.0",
    stops: [
      { name: "Alicante", lat: 38.35, lng: -0.48 },
      { name: "Guadalest", lat: 38.68, lng: -0.2 },
      { name: "Jávea", lat: 38.79, lng: 0.17 },
      { name: "Bocairent", lat: 38.77, lng: -0.61, side: "l" },
      { name: "Villena", lat: 38.63, lng: -0.86, side: "l" },
    ],
  },
  {
    id: "r14",
    slug: "alicante-cabo-de-gata",
    nights: 7,
    vehicleId: "alc-partner",
    path: true,
    photo: "/images/routes/alicante-cabo-de-gata-hero-map.jpg",
    stops: [
      { name: "Alicante", lat: 38.35, lng: -0.48 },
      { name: "Cartagena", lat: 37.6, lng: -0.98 },
      { name: "Águilas", lat: 37.41, lng: -1.58, side: "l" },
      { name: "Mojácar", lat: 37.14, lng: -1.85, side: "l" },
      { name: "Cabo de Gata", lat: 36.72, lng: -2.19, side: "l" },
    ],
  },
  {
    id: "r15",
    slug: "valencia-interior",
    nights: 4,
    path: true,
    photo: "/images/routes/valencia-interior-hero-map.jpg",
    photoCredit: "Falconaumanni · CC BY-SA 3.0",
    stops: [
      { name: "Valencia", lat: 39.47, lng: -0.38 },
      { name: "La Vall d'Uixó", lat: 39.82, lng: -0.23 },
      { name: "Chelva", lat: 39.75, lng: -1.0, side: "l" },
      { name: "Cofrentes", lat: 39.23, lng: -1.06, side: "l" },
      { name: "Xàtiva", lat: 38.99, lng: -0.52 },
    ],
  },
  {
    id: "r4",
    slug: "valencia-barcelona",
    nights: 4,
    path: true,
    photo: "/images/routes/hero-valencia-barcelona-map.jpg",
    photoCredit: "Juan Emilio Prades Bel · CC BY 4.0",
    stops: [
      { name: "Benicàssim", lat: 40.05, lng: 0.07 },
      { name: "Peñíscola", lat: 40.36, lng: 0.41 },
      { name: "Delta de l'Ebre", lat: 40.72, lng: 0.8 },
      { name: "Tarragona", lat: 41.12, lng: 1.25 },
      { name: "Sitges", lat: 41.24, lng: 1.81 },
      { name: "Barcelona", lat: 41.39, lng: 2.17 },
    ],
  },
  {
    id: "r10",
    slug: "valencia-madrid",
    nights: 4,
    path: true,
    photo: "/images/routes/valencia-madrid-hero-map.jpg",
    photoCredit: "Diliff · CC BY 2.5",
    stops: [
      { name: "Cuenca", lat: 40.07, lng: -2.13 },
      { name: "Madrid", lat: 40.42, lng: -3.7 },
      { name: "Toledo", lat: 39.86, lng: -4.02 },
      { name: "Consuegra", lat: 39.46, lng: -3.61 },
    ],
  },
  {
    id: "r2",
    slug: "pais-vasco",
    nights: 10,
    path: true,
    photo: "/images/routes/hero-pais-vasco-map.jpg",
    photoCredit: "Juanedc · CC BY 2.0",
    stops: [
      { name: "Teruel", lat: 40.34, lng: -1.11 },
      { name: "Zaragoza", lat: 41.65, lng: -0.88 },
      { name: "Pamplona", lat: 42.81, lng: -1.64 },
      { name: "San Sebastián", lat: 43.32, lng: -1.98 },
      { name: "Bilbao", lat: 43.26, lng: -2.93 },
      { name: "La Rioja", lat: 42.47, lng: -2.45 },
    ],
  },
  {
    id: "r11",
    slug: "cordoba-sevilla-granada",
    nights: 6,
    path: true,
    photo: "/images/routes/cordoba-sevilla-granada-hero-map.jpg",
    photoCredit: "Øyvind Holmstad · CC BY-SA 4.0",
    stops: [
      { name: "Córdoba", lat: 37.89, lng: -4.78 },
      { name: "Sevilla", lat: 37.39, lng: -5.98, side: "l" },
      { name: "Granada", lat: 37.18, lng: -3.6 },
      { name: "Sierra Nevada", lat: 37.09, lng: -3.4 },
    ],
  },
  {
    id: "r12",
    slug: "toledo-avila-segovia",
    nights: 5,
    path: true,
    photo: "/images/routes/toledo-avila-segovia-hero-map.jpg",
    photoCredit: "Ángel Sanz de Andrés · CC BY-SA 4.0",
    stops: [
      { name: "Toledo", lat: 39.86, lng: -4.03, side: "l" },
      { name: "Ávila", lat: 40.66, lng: -4.7, side: "l" },
      { name: "Segovia", lat: 40.95, lng: -4.12 },
      { name: "Sigüenza", lat: 41.07, lng: -2.64 },
    ],
  },
  {
    id: "r3",
    slug: "andalucia",
    nights: 10,
    path: true,
    photo: "/images/routes/hero-andalucia-map.jpg",
    stops: [
      { name: "Granada", lat: 37.18, lng: -3.6 },
      { name: "Ronda", lat: 36.74, lng: -5.17, side: "l" },
      { name: "Málaga", lat: 36.72, lng: -4.42 },
      { name: "Cabo de Gata", lat: 36.72, lng: -2.19 },
      { name: "Cartagena", lat: 37.6, lng: -0.99 },
    ],
  },
  {
    id: "r8",
    slug: "costa-cantabrica",
    nights: 6,
    path: true,
    photo: "/images/routes/costa-cantabrica-hero-map.jpg",
    // Castro Urdiales, Liencres and Llanes sit too close to these at this zoom to label legibly.
    stops: [
      { name: "Bilbao", lat: 43.26, lng: -2.93, side: "r", dy: 4 },
      { name: "Gaztelugatxe", lat: 43.45, lng: -2.78, side: "r", dy: -8 },
      { name: "Santander", lat: 43.46, lng: -3.81, side: "l" },
      { name: "Cabezón de la Sal", lat: 43.31, lng: -4.24, side: "l", dy: 6 },
      { name: "Oviedo", lat: 43.36, lng: -5.84, side: "l" },
    ],
  },
  {
    id: "r6",
    slug: "portugal-norte",
    nights: 10,
    path: true,
    photo: "/images/routes/portugal-norte-hero-map.jpg",
    stops: [
      { name: "Salamanca", lat: 40.97, lng: -5.66 },
      { name: "Douro (Pinhão)", lat: 41.19, lng: -7.55 },
      { name: "Porto", lat: 41.15, lng: -8.61, side: "l" },
      { name: "Aveiro", lat: 40.64, lng: -8.65, side: "l" },
      { name: "Nazaré", lat: 39.6, lng: -9.07, side: "l" },
      { name: "Sintra", lat: 38.8, lng: -9.39, side: "l", dy: -7 },
      { name: "Lisboa", lat: 38.72, lng: -9.14, side: "l", dy: 9 },
      { name: "Évora", lat: 38.57, lng: -7.91 },
      { name: "Mérida", lat: 38.92, lng: -6.34 },
    ],
  },
  {
    id: "r7",
    slug: "portugal-sur",
    nights: 7,
    path: true,
    photo: "/images/routes/portugal-sur-hero-map.jpg",
    photoCredit: "Tobi 87 · CC BY-SA 3.0",
    stops: [
      { name: "Córdoba", lat: 37.88, lng: -4.78 },
      { name: "Sevilla", lat: 37.39, lng: -5.98 },
      { name: "Tavira", lat: 37.13, lng: -7.65, side: "r", dy: -16 },
      { name: "Benagil", lat: 37.09, lng: -8.43, side: "r", dy: 16 },
      { name: "Lagos", lat: 37.1, lng: -8.67, side: "r", dy: -16 },
      { name: "Sagres", lat: 37.01, lng: -8.94, side: "l" },
      { name: "Évora", lat: 38.57, lng: -7.91 },
    ],
  },
  {
    id: "r9",
    slug: "andorra-francia",
    nights: 7,
    path: true,
    stops: [
      { name: "Cardona", lat: 41.91, lng: 1.68, side: "l" },
      { name: "Andorra", lat: 42.51, lng: 1.52, side: "l" },
      { name: "Foix", lat: 42.97, lng: 1.61, side: "l" },
      { name: "Carcassonne", lat: 43.21, lng: 2.36 },
      { name: "Collioure", lat: 42.53, lng: 3.07 },
      { name: "Tarragona", lat: 41.12, lng: 1.25 },
    ],
  },
  {
    id: "r5",
    slug: "festivales-2027",
    nights: null,
    path: false,
    photo: "/images/routes/festivales-2027-hero-map.jpg",
    stops: [
      { name: "FIB · Rototom", lat: 40.05, lng: 0.07 },
      { name: "Arenal Sound", lat: 39.89, lng: -0.08 },
      { name: "Medusa", lat: 39.16, lng: -0.25 },
      { name: "Low", lat: 38.54, lng: -0.13 },
    ],
  },
];

/** "1095" → "1 095" with a no-break space, the same in every language. */
export const groupThousands = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");

const CLEANING = EXTRAS.find((e) => e.id === "cleaning_fee")?.price ?? 0;

/**
 * Routes, festivals and the "from" line are trips from Valencia: they are priced
 * with the McLouis, never with another camper's cheaper rate.
 */
const LOW_NIGHT = pricesFor(DEFAULT_VEHICLE_ID).low;

/** Whole trip at the low-season rate: nights, long-stay discount, cleaning, IVA. */
export function tripPrice(nights: number, vehicleId: string = DEFAULT_VEHICLE_ID) {
  const subtotal = pricesFor(vehicleId).low * nights;
  const discounted = subtotal - Math.round(subtotal * (longStayDiscountPct(nights) / 100));
  return withIva(discounted + CLEANING);
}

/**
 * Festival card: the cheapest festival stay of the guide that can be booked, 4 nights around
 * Rocanrola (Apr 28 - May 2, 2027: from the 29th the minimum is 4 nights at the high rate) with the festival pack, cleaning and IVA,
 * priced by the calculator itself.
 */
export const FESTIVAL_FROM = calculateQuote({
  start: parseIsoDate("2027-04-28")!,
  end: parseIsoDate("2027-05-02")!,
  extraIds: ["festival"],
  vehicleId: DEFAULT_VEHICLE_ID,
}).finalTotalWithIva;
/** Nights of that stay. */
export const FESTIVAL_NIGHTS = 4;

/** "desde 120 € la noche, IVA incluido · mínimo 3 noches": low-season night with IVA, rounded to the euro. */
export const FROM_NIGHT = { price: withIva(LOW_NIGHT), n: MIN_NIGHTS.low };

/** Photo of each route card (the hero photo of its article). */
export const CARD_PHOTO: Record<HeroRoute["id"], string> = {
  r1: "/images/routes/costa-blanca-hero.jpg",
  r2: "/images/routes/hero-pais-vasco.jpg",
  r3: "/images/routes/hero-andalucia.jpg",
  r4: "/images/routes/hero-valencia-barcelona.jpg",
  r5: "/images/routes/festivales-2027-hero.jpg",
  r6: "/images/routes/portugal-norte-hero.jpg",
  r7: "/images/routes/portugal-sur-hero.jpg",
  r8: "/images/routes/costa-cantabrica-hero.jpg",
  r9: "/images/routes/andorra-hero.jpg",
  r10: "/images/routes/valencia-madrid-hero.jpg",
  r11: "/images/routes/cordoba-sevilla-granada-hero.jpg",
  r12: "/images/routes/toledo-avila-segovia-hero.jpg",
  r13: "/images/routes/provincia-alicante-hero.jpg",
  r14: "/images/routes/alicante-cabo-de-gata-hero.jpg",
  r15: "/images/routes/valencia-interior-hero.jpg",
};

/** Whole trip in km, as the article of the route says; the festivals are not one trip. */
export const ROUTE_KM: Partial<Record<string, number>> = {
  "costa-blanca": 380,
  "provincia-alicante": 350,
  "alicante-cabo-de-gata": 750,
  "valencia-interior": 515,
  "valencia-barcelona": 750,
  "valencia-madrid": 900,
  "toledo-avila-segovia": 1080,
  "pais-vasco": 1500,
  andalucia: 1600,
  "cordoba-sevilla-granada": 1470,
  "costa-cantabrica": 1800,
  "portugal-norte": 2300,
  "portugal-sur": 2050,
  "andorra-francia": 1400,
};

/** Author and licence of the card photos that ask for it (heroImageCredit of the article). */
export const CARD_CREDIT: Partial<Record<string, string>> = {
  "provincia-alicante": "Diego Delso · CC BY-SA 4.0",
  "valencia-interior": "Falconaumanni · CC BY-SA 3.0",
  "valencia-barcelona": "Juan Emilio Prades Bel · CC BY 4.0",
  "valencia-madrid": "Diliff · CC BY 2.5",
  "toledo-avila-segovia": "Ángel Sanz de Andrés · CC BY-SA 4.0",
  "pais-vasco": "Juanedc · CC BY 2.0",
  "cordoba-sevilla-granada": "Øyvind Holmstad · CC BY-SA 4.0",
  "portugal-sur": "Tobi 87 · CC BY-SA 3.0",
  "andorra-francia": "Carlos Delgado · CC BY-SA 3.0",
};

/** "from" price of the whole trip, as on the cards. */
export const tripFrom = (r: HeroRoute) =>
  r.nights ? tripPrice(r.nights, r.vehicleId) : FESTIVAL_FROM;
export const routeCard = (slug: string) => ROUTES.find((r) => r.slug === slug) ?? null;
