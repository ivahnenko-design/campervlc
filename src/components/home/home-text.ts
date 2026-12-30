// Words of the three designs that the translation files do not have.
import { DEFAULT_LANGUAGE, normalizeLanguage, type LanguageCode } from "@/i18n/language";

interface HomeText {
  /** The two lines of the title when the guest picks Alicante; for Valencia they are in the translation files. */
  alicante: { keyword: string; question: string };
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
  /** What the price of a route covers. */
  nights: string;
  kmIncluded: string;
  festivalNote: string;
  km: string;
  photo: string;
}

const TEXT: Record<LanguageCode, HomeText> = {
  es: {
    alicante: {
      keyword: "Alquiler de autocaravanas en Alicante",
      question: "¿A dónde vamos desde Alicante?",
    },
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
    chooseRoute: "Elige una ruta y mira el viaje día a día: paradas, kilómetros y precio.",
    dayByDay: "Así es una ruta",
    priceNote:
      "Precio en temporada baja por las noches indicadas, con limpieza e IVA. Los kilómetros que superen los incluidos se pagan aparte.",
    nights: "{n} noches",
    kmIncluded: "{km} km incluidos",
    festivalNote: "4 noches a finales de abril, con suplemento de festival, limpieza e IVA",
    km: "km",
    photo: "Foto",
  },
  en: {
    alicante: {
      keyword: "Campervan & motorhome hire in Alicante",
      question: "Where to from Alicante?",
    },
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
    chooseRoute: "Choose a route and see the trip day by day: stops, kilometres and price.",
    dayByDay: "What a route looks like",
    priceNote:
      "Low-season price for the nights shown, cleaning and VAT included. Kilometres beyond those included cost extra.",
    nights: "{n} nights",
    kmIncluded: "{km} km included",
    festivalNote: "4 nights at the end of April, with the festival fee, cleaning and VAT",
    km: "km",
    photo: "Photo",
  },
  de: {
    alicante: { keyword: "Wohnmobil mieten in Alicante", question: "Wohin geht's ab Alicante?" },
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
      "Wähle eine Route und sieh dir die Reise Tag für Tag an: Stopps, Kilometer und Preis.",
    dayByDay: "So sieht eine Route aus",
    priceNote:
      "Preis in der Nebensaison für die angegebenen Nächte, mit Reinigung und MwSt. Mehrkilometer kosten extra.",
    nights: "{n} Nächte",
    kmIncluded: "{km} km inklusive",
    festivalNote: "4 Nächte Ende April, mit Festivalzuschlag, Reinigung und MwSt.",
    km: "km",
    photo: "Foto",
  },
  it: {
    alicante: { keyword: "Noleggio camper ad Alicante", question: "Dove andiamo da Alicante?" },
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
      "Scegli un itinerario e guarda il viaggio giorno per giorno: tappe, chilometri e prezzo.",
    dayByDay: "Ecco com'è un itinerario",
    priceNote:
      "Prezzo in bassa stagione per le notti indicate, con pulizia e IVA. I chilometri oltre quelli inclusi si pagano a parte.",
    nights: "{n} notti",
    kmIncluded: "{km} km inclusi",
    festivalNote: "4 notti a fine aprile, con supplemento festival, pulizia e IVA",
    km: "km",
    photo: "Foto",
  },
  nl: {
    alicante: { keyword: "Camper huren in Alicante", question: "Waarheen vanuit Alicante?" },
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
    chooseRoute: "Kies een route en bekijk de reis dag voor dag: stops, kilometers en prijs.",
    dayByDay: "Zo ziet een route eruit",
    priceNote:
      "Prijs in het laagseizoen voor de vermelde nachten, met schoonmaak en btw. Extra kilometers betaal je apart.",
    nights: "{n} nachten",
    kmIncluded: "{km} km inbegrepen",
    festivalNote: "4 nachten eind april, met festivaltoeslag, schoonmaak en btw",
    km: "km",
    photo: "Foto",
  },
  pl: {
    alicante: {
      keyword: "Wynajem kamperów w Alicante",
      question: "Dokąd jedziemy z Alicante?",
    },
    wake: "Obudź się nad morzem",
    campers: "Dwa kampery, dwa miasta",
    included: "Wrzuć walizki i ruszaj",
    gas: "Gaz",
    capsules: "Kapsułki do WC",
    parking: "Bezpłatny parking dla Twojego samochodu",
    pickup: "Miejsce odbioru",
    start: "Odbiór",
    end: "Zwrot",
    pickDay: "Wybierz dzień",
    seeDates: "Zobacz daty i cenę",
    allRoutes: "Zobacz wszystkie trasy ({n})",
    allReviews: "Przeczytaj wszystkie opinie ({n})",
    fewer: "Pokaż mniej",
    moreRoutes: "Więcej tras",
    night: "od {p} za noc, z VAT",
    pickupIn: "Odbiór: {city}",
    departures: "Wyjazdy z Walencji i Alicante",
    chooseRoute: "Wybierz trasę i zobacz podróż dzień po dniu: postoje, kilometry i cenę.",
    dayByDay: "Tak wygląda trasa",
    priceNote:
      "Cena w niskim sezonie za podaną liczbę nocy, ze sprzątaniem i VAT. Kilometry ponad limit w cenie są płatne osobno.",
    nights: "Liczba nocy: {n}",
    kmIncluded: "{km} km w cenie",
    festivalNote: "4 noce pod koniec kwietnia, z dopłatą festiwalową, sprzątaniem i VAT",
    km: "km",
    photo: "Zdjęcie",
  },
  fr: {
    alicante: {
      keyword: "Location de camping-car à Alicante",
      question: "Où partir depuis Alicante ?",
    },
    wake: "Se réveiller au bord de la mer",
    campers: "Deux camping-cars, deux villes",
    included: "Chargez vos valises et partez",
    gas: "Gaz",
    capsules: "Capsules pour les WC",
    parking: "Stationnement gratuit pour votre voiture",
    pickup: "Prise en charge à",
    start: "Prise en charge",
    end: "Restitution",
    pickDay: "Choisissez le jour",
    seeDates: "Voir les dates et le prix",
    allRoutes: "Voir les {n} itinéraires",
    allReviews: "Lire les {n} avis",
    fewer: "Afficher moins",
    moreRoutes: "Plus d'itinéraires",
    night: "dès {p} la nuit, TVA incluse",
    pickupIn: "Prise en charge à {city}",
    departures: "Départs de Valence et d'Alicante",
    chooseRoute: "Choisissez un itinéraire et regardez le voyage jour par jour : étapes, kilomètres et prix.",
    dayByDay: "Voici un itinéraire",
    priceNote:
      "Prix en basse saison pour les nuits indiquées, avec ménage et TVA. Les kilomètres au-delà du forfait inclus se paient à part.",
    nights: "{n} nuits",
    kmIncluded: "{km} km inclus",
    festivalNote: "4 nuits fin avril, avec supplément festival, ménage et TVA",
    km: "km",
    photo: "Photo",
  },
  ru: {
    alicante: { keyword: "Аренда автодома в Аликанте", question: "Куда поедем из Аликанте?" },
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
    chooseRoute: "Выберите маршрут и посмотрите поездку по дням: остановки, километры и цена.",
    dayByDay: "Как выглядит маршрут",
    priceNote:
      "Цена в низкий сезон за указанное число ночей, с уборкой и НДС. Километры сверх включенных оплачиваются отдельно.",
    nights: "Ночей: {n}",
    kmIncluded: "{km} км включено",
    festivalNote: "4 ночи в конце апреля, с фестивальным сбором, уборкой и НДС",
    km: "км",
    photo: "Фото",
  },
  uk: {
    alicante: { keyword: "Оренда автобудинку в Аліканте", question: "Куди поїдемо з Аліканте?" },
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
    chooseRoute: "Оберіть маршрут і подивіться подорож по днях: зупинки, кілометри та ціна.",
    dayByDay: "Який вигляд має маршрут",
    priceNote:
      "Ціна в низький сезон за вказану кількість ночей, з прибиранням і ПДВ. Кілометри понад включені оплачуються окремо.",
    nights: "Ночей: {n}",
    kmIncluded: "{km} км включено",
    festivalNote: "4 ночі наприкінці квітня, з фестивальним збором, прибиранням і ПДВ",
    km: "км",
    photo: "Фото",
  },
};

export const homeText = (language: string | undefined): HomeText =>
  TEXT[normalizeLanguage(language) ?? DEFAULT_LANGUAGE];
