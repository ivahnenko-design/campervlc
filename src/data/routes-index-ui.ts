// Labels for the /rutas index page and the cross-links between routes and guides.
import type { LanguageCode } from "@/i18n/language";

export interface RoutesUi {
  label: string;
  indexTitle: string;
  indexDescription: string;
  otherRoutes: string;
  allRoutes: string;
  beforeYouGo: string;
}

export const ROUTES_UI: Record<LanguageCode, RoutesUi> = {
  es: {
    label: "Rutas",
    indexTitle: "Rutas en autocaravana desde Valencia",
    indexDescription: "Rutas que salen de Valencia: Costa Blanca, Andalucía, Portugal, Andorra, el norte de España y los festivales de 2027. Días, paradas y dónde dormir.",
    otherRoutes: "Otras rutas desde Valencia",
    allRoutes: "Todas las rutas",
    beforeYouGo: "Antes de salir",
  },
  en: {
    label: "Routes",
    indexTitle: "Motorhome routes from Valencia",
    indexDescription: "Routes starting in Valencia: Costa Blanca, Andalusia, Portugal, Andorra, northern Spain and the 2027 festivals. Days, stops and where to sleep.",
    otherRoutes: "More routes from Valencia",
    allRoutes: "All routes",
    beforeYouGo: "Before you go",
  },
  de: {
    label: "Routen",
    indexTitle: "Wohnmobil-Routen ab Valencia",
    indexDescription: "Routen ab Valencia: Costa Blanca, Andalusien, Portugal, Andorra, Nordspanien und die Festivals 2027. Tage, Stopps und Übernachtungsplätze.",
    otherRoutes: "Weitere Routen ab Valencia",
    allRoutes: "Alle Routen",
    beforeYouGo: "Vor der Abfahrt",
  },
  it: {
    label: "Itinerari",
    indexTitle: "Itinerari in camper da Valencia",
    indexDescription: "Itinerari che partono da Valencia: Costa Blanca, Andalusia, Portogallo, Andorra, il nord della Spagna e i festival 2027. Giorni, tappe e dove dormire.",
    otherRoutes: "Altri itinerari da Valencia",
    allRoutes: "Tutti gli itinerari",
    beforeYouGo: "Prima di partire",
  },
  nl: {
    label: "Routes",
    indexTitle: "Camperroutes vanuit Valencia",
    indexDescription: "Routes vanuit Valencia: Costa Blanca, Andalusië, Portugal, Andorra, Noord-Spanje en de festivals van 2027. Dagen, stops en waar je slaapt.",
    otherRoutes: "Meer routes vanuit Valencia",
    allRoutes: "Alle routes",
    beforeYouGo: "Voor vertrek",
  },
  pl: {
    label: "Trasy",
    indexTitle: "Trasy kamperem z Walencji",
    indexDescription: "Trasy z Walencji: Costa Blanca, Andaluzja, Portugalia, Andora, północ Hiszpanii i festiwale 2027. Liczba dni, postoje i gdzie spać.",
    otherRoutes: "Inne trasy z Walencji",
    allRoutes: "Wszystkie trasy",
    beforeYouGo: "Przed wyjazdem",
  },
  fr: {
    label: "Itinéraires",
    indexTitle: "Itinéraires en camping-car depuis Valence",
    indexDescription: "Itinéraires au départ de Valence : Costa Blanca, Andalousie, Portugal, Andorre, nord de l'Espagne et festivals 2027. Jours, étapes et où dormir.",
    otherRoutes: "Autres itinéraires depuis Valence",
    allRoutes: "Tous les itinéraires",
    beforeYouGo: "Avant de partir",
  },
  ru: {
    label: "Маршруты",
    indexTitle: "Маршруты на автодоме из Валенсии",
    indexDescription: "Маршруты из Валенсии: Коста-Бланка, Андалусия, Португалия, Андорра, север Испании и фестивали 2027 года. Дни, остановки и где ночевать.",
    otherRoutes: "Другие маршруты из Валенсии",
    allRoutes: "Все маршруты",
    beforeYouGo: "Перед поездкой",
  },
  uk: {
    label: "Маршрути",
    indexTitle: "Маршрути на автобудинку з Валенсії",
    indexDescription: "Маршрути з Валенсії: Коста-Бланка, Андалусія, Португалія, Андорра, північ Іспанії та фестивалі 2027 року. Дні, зупинки й де ночувати.",
    otherRoutes: "Інші маршрути з Валенсії",
    allRoutes: "Усі маршрути",
    beforeYouGo: "Перед поїздкою",
  },
};

export const routesUi = (lang: LanguageCode): RoutesUi => ROUTES_UI[lang] ?? ROUTES_UI.es;

/** Short link texts for the practical guides linked from the footer and from every route. */
export const PRACTICAL_GUIDES: { slug: string; text: Record<LanguageCode, string> }[] = [
  {
    slug: "pernoctar-autocaravana-normas",
    text: { es: "Dónde se puede pernoctar", en: "Overnight parking rules", de: "Übernachten: die Regeln", it: "Dove si può dormire", nl: "Overnachten: de regels", pl: "Gdzie wolno nocować", fr: "Où l'on peut passer la nuit", ru: "Где можно ночевать", uk: "Де можна ночувати" },
  },
  {
    slug: "vaciar-aguas-autocaravana-valencia",
    text: { es: "Dónde vaciar aguas", en: "Where to empty waste water", de: "Wo man entsorgen kann", it: "Dove scaricare le acque", nl: "Waar je kunt lozen", pl: "Gdzie zrzucić ścieki", fr: "Où vidanger", ru: "Где слить воду", uk: "Де злити воду" },
  },
  {
    slug: "alquiler-autocaravanas-alicante",
    text: { es: "Alquiler para Alicante", en: "Motorhome hire for Alicante", de: "Wohnmobil für Alicante", it: "Camper per Alicante", nl: "Camper voor Alicante", pl: "Wynajem w Alicante", fr: "Location pour Alicante", ru: "Автодом для Аликанте", uk: "Автобудинок для Аліканте" },
  },
];
