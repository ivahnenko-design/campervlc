// Words of the three designs that the translation files do not have.
import { DEFAULT_LANGUAGE, normalizeLanguage, type LanguageCode } from "@/i18n/language";

interface HomeText {
  /** Title of the design «Дневной»; the search phrase stands above it. */
  wake: string;
  campers: string;
  included: string;
  gas: string;
  capsules: string;
  parking: string;
  pickup: string;
  start: string;
  end: string;
  pickDay: string;
  seeDates: string;
  /** {n} = how many. */
  allRoutes: string;
  allReviews: string;
  fewer: string;
  moreRoutes: string;
  /** {p} = price. */
  night: string;
  pickupIn: string;
  departures: string;
  chooseRoute: string;
  dayByDay: string;
  priceNote: string;
  km: string;
  photo: string;
}

const TEXT: Record<LanguageCode, HomeText> = {
  es: {
    wake: "Despierta junto al mar",
    campers: "Dos autocaravanas, dos ciudades",
    included: "Sube tus maletas y arranca",
    gas: "Gas",
    capsules: "Cápsulas para el WC",
    parking: "Aparcamiento gratis para tu coche",
    pickup: "Recoger en",
    start: "Recogida",
    end: "Devolución",
    pickDay: "Elige el día",
    seeDates: "Ver fechas y precio",
    allRoutes: "Ver las {n} rutas",
    allReviews: "Leer las {n} opiniones",
    fewer: "Mostrar menos",
    moreRoutes: "Más rutas",
    night: "desde {p} la noche, IVA incluido",
    pickupIn: "Recogida en {city}",
    departures: "Salidas desde Valencia y Alicante",
    chooseRoute: "Elige una ruta y mira el viaje día a día, con las paradas y el precio completo.",
    dayByDay: "Así es una ruta",
    priceNote: "Precio en temporada baja, con limpieza e IVA",
    km: "km",
    photo: "Foto",
  },
  en: {
    wake: "Wake up by the sea",
    campers: "Two motorhomes, two cities",
    included: "Load your bags and go",
    gas: "Gas",
    capsules: "Toilet capsules",
    parking: "Free parking for your car",
    pickup: "Pick up in",
    start: "Pick-up",
    end: "Return",
    pickDay: "Choose the day",
    seeDates: "See dates and price",
    allRoutes: "See all {n} routes",
    allReviews: "Read all {n} reviews",
    fewer: "Show less",
    moreRoutes: "More routes",
    night: "from {p} a night, VAT included",
    pickupIn: "Pick-up in {city}",
    departures: "Departures from Valencia and Alicante",
    chooseRoute: "Choose a route and see the trip day by day, with its stops and the full price.",
    dayByDay: "What a route looks like",
    priceNote: "Low-season price, cleaning and VAT included",
    km: "km",
    photo: "Photo",
  },
  de: {
    wake: "Aufwachen am Meer",
    campers: "Zwei Wohnmobile, zwei Städte",
    included: "Koffer einladen und losfahren",
    gas: "Gas",
    capsules: "WC-Kapseln",
    parking: "Kostenloser Parkplatz für dein Auto",
    pickup: "Abholung in",
    start: "Abholung",
    end: "Rückgabe",
    pickDay: "Tag wählen",
    seeDates: "Termine und Preis ansehen",
    allRoutes: "Alle {n} Routen ansehen",
    allReviews: "Alle {n} Bewertungen lesen",
    fewer: "Weniger anzeigen",
    moreRoutes: "Weitere Routen",
    night: "ab {p} pro Nacht, inkl. MwSt.",
    pickupIn: "Abholung in {city}",
    departures: "Abfahrten ab Valencia und Alicante",
    chooseRoute:
      "Wähle eine Route und sieh dir die Reise Tag für Tag an, mit Stopps und Gesamtpreis.",
    dayByDay: "So sieht eine Route aus",
    priceNote: "Preis in der Nebensaison, mit Reinigung und MwSt.",
    km: "km",
    photo: "Foto",
  },
  it: {
    wake: "Svegliati in riva al mare",
    campers: "Due camper, due città",
    included: "Carica le valigie e parti",
    gas: "Gas",
    capsules: "Capsule per il WC",
    parking: "Parcheggio gratuito per la tua auto",
    pickup: "Ritiro a",
    start: "Ritiro",
    end: "Riconsegna",
    pickDay: "Scegli il giorno",
    seeDates: "Vedi date e prezzo",
    allRoutes: "Vedi tutti i {n} itinerari",
    allReviews: "Leggi tutte le {n} recensioni",
    fewer: "Mostra meno",
    moreRoutes: "Altri itinerari",
    night: "da {p} a notte, IVA inclusa",
    pickupIn: "Ritiro a {city}",
    departures: "Partenze da Valencia e Alicante",
    chooseRoute:
      "Scegli un itinerario e guarda il viaggio giorno per giorno, con le tappe e il prezzo completo.",
    dayByDay: "Ecco com'è un itinerario",
    priceNote: "Prezzo in bassa stagione, con pulizia e IVA",
    km: "km",
    photo: "Foto",
  },
  nl: {
    wake: "Word wakker aan zee",
    campers: "Twee campers, twee steden",
    included: "Laad je koffers in en vertrek",
    gas: "Gas",
    capsules: "Toiletcapsules",
    parking: "Gratis parkeerplaats voor je auto",
    pickup: "Ophalen in",
    start: "Ophalen",
    end: "Terugbrengen",
    pickDay: "Kies de dag",
    seeDates: "Bekijk data en prijs",
    allRoutes: "Bekijk alle {n} routes",
    allReviews: "Lees alle {n} reviews",
    fewer: "Minder tonen",
    moreRoutes: "Meer routes",
    night: "vanaf {p} per nacht, incl. btw",
    pickupIn: "Ophalen in {city}",
    departures: "Vertrek vanuit Valencia en Alicante",
    chooseRoute: "Kies een route en bekijk de reis dag voor dag, met de stops en de totaalprijs.",
    dayByDay: "Zo ziet een route eruit",
    priceNote: "Prijs in het laagseizoen, met schoonmaak en btw",
    km: "km",
    photo: "Foto",
  },
  ru: {
    wake: "Просыпайтесь у моря",
    campers: "Два автодома, два города",
    included: "Загрузите чемоданы и поезжайте",
    gas: "Газ",
    capsules: "Капсулы для туалета",
    parking: "Бесплатная парковка для вашей машины",
    pickup: "Где забрать",
    start: "Выдача",
    end: "Возврат",
    pickDay: "Выберите день",
    seeDates: "Смотреть даты и цену",
    allRoutes: "Все маршруты: {n}",
    allReviews: "Все отзывы: {n}",
    fewer: "Свернуть",
    moreRoutes: "Другие маршруты",
    night: "от {p} за ночь с НДС",
    pickupIn: "Выдача: {city}",
    departures: "Выезд из Валенсии и Аликанте",
    chooseRoute: "Выберите маршрут и посмотрите поездку по дням: остановки и цена целиком.",
    dayByDay: "Как выглядит маршрут",
    priceNote: "Цена в низкий сезон, с уборкой и НДС",
    km: "км",
    photo: "Фото",
  },
  uk: {
    wake: "Прокидайтеся біля моря",
    campers: "Два автобудинки, два міста",
    included: "Завантажте валізи та вирушайте",
    gas: "Газ",
    capsules: "Капсули для туалету",
    parking: "Безкоштовна парковка для вашого авто",
    pickup: "Де забрати",
    start: "Видача",
    end: "Повернення",
    pickDay: "Оберіть день",
    seeDates: "Дивитися дати й ціну",
    allRoutes: "Усі маршрути: {n}",
    allReviews: "Усі відгуки: {n}",
    fewer: "Згорнути",
    moreRoutes: "Інші маршрути",
    night: "від {p} за ніч з ПДВ",
    pickupIn: "Видача: {city}",
    departures: "Виїзд із Валенсії та Аліканте",
    chooseRoute: "Оберіть маршрут і подивіться подорож по днях: зупинки та ціна повністю.",
    dayByDay: "Який вигляд має маршрут",
    priceNote: "Ціна в низький сезон, з прибиранням і ПДВ",
    km: "км",
    photo: "Фото",
  },
};

export const homeText = (language: string | undefined): HomeText =>
  TEXT[normalizeLanguage(language) ?? DEFAULT_LANGUAGE];
