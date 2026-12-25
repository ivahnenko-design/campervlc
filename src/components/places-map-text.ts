// Texts of the /mapa page that the checked list under the guides does not have already
// (those stay in service-places-text.ts).
import type { LanguageCode } from "@/i18n/language";
import type { Origin } from "@/lib/places-map";

export interface PlacesMapText {
  nav: string;
  anchor: string;
  title: (areas: string) => string;
  description: (count: number, areas: string) => string;
  intro: (count: number, areas: string) => string;
  areas: Record<Origin, string>;
  and: string;
  filtersLabel: string;
  search: string;
  nearMe: string;
  nearFail: string;
  from: string;
  fromBase: (city: string) => string;
  sights: string;
  sightsTitle: string;
  sight: string;
  more: string;
  saved: string;
  clear: string;
  savedEmpty: string;
  count: (n: number) => string;
  expand: string;
  collapse: string;
  close: string;
  save: string;
  isSaved: string;
  share: string;
  copied: string;
  copyFail: string;
  loading: string;
  mapFail: string;
  satellite: string;
  map: string;
  mapLabel: string;
  yes: string;
  no: string;
  unknown: string;
  price: string;
  priceNight: string;
  priceService: string;
  stayDay: string;
  stayNo: string;
  stayUnknown: string;
  sources: string;
}

export const PLACES_MAP_TEXT: Record<LanguageCode, PlacesMapText> = {
  es: {
    nav: "Mapa",
    anchor: "Mapa de áreas de autocaravanas",
    title: (a) => `Mapa de áreas de autocaravanas en ${a}`,
    description: (n, a) =>
      `${n} lugares comprobados en ${a} y alrededores: agua potable, vaciado de grises y WC químico, pernocta, aparcamiento de día y campings.`,
    intro: (n, a) =>
      `Lugares comprobados en ${a} y alrededores: ${n}. Dónde llenar agua, vaciar grises y WC químico, dormir o aparcar de día. Cada ficha tiene fuente y fecha.`,
    areas: { valencia: "Valencia", alicante: "Alicante" },
    and: "y",
    filtersLabel: "Filtros",
    search: "Pueblo o nombre",
    nearMe: "Cerca de mí",
    nearFail: "Sin acceso a tu ubicación. El orden no cambia.",
    from: "Distancia desde",
    fromBase: (c) => `km desde nuestra base (${c})`,
    sights: "Qué ver",
    sightsTitle: "Qué ver cerca",
    sight: "Lugar de interés",
    more: "Más información",
    saved: "Guardados",
    clear: "Quitar filtros",
    savedEmpty: "Aún no has guardado ningún lugar.",
    count: (n) => `Lugares: ${n}`,
    expand: "Ampliar la lista",
    collapse: "Ver más mapa",
    close: "Cerrar",
    save: "Guardar",
    isSaved: "Guardado",
    share: "Compartir",
    copied: "Enlace copiado",
    copyFail: "Copia este enlace:",
    loading: "Cargando el mapa…",
    mapFail: "El mapa no se ha cargado. La lista y los filtros funcionan igual.",
    satellite: "Satélite",
    map: "Mapa",
    mapLabel: "Mapa de los lugares",
    yes: "Sí",
    no: "No",
    unknown: "Desconocido",
    price: "Precio",
    priceNight: "Noche",
    priceService: "Servicio sin pernoctar",
    stayDay: "Solo de día: aquí no se puede pasar la noche.",
    stayNo: "Aquí no se puede pasar la noche.",
    stayUnknown: "No sabemos si se puede pasar la noche. Mira las señales antes de quedarte.",
    sources: "Fuentes",
  },
  en: {
    nav: "Map",
    anchor: "Motorhome stopover map",
    title: (a) => `Motorhome stopover map: ${a}`,
    description: (n, a) =>
      `${n} checked places in and around ${a}: drinking water, grey water and toilet cassette disposal, overnight stays, daytime parking and campsites.`,
    intro: (n, a) =>
      `Checked places in and around ${a}: ${n}. Where to fill water, empty grey water and the toilet cassette, sleep or park by day. Every card has a source and a date.`,
    areas: { valencia: "Valencia", alicante: "Alicante" },
    and: "and",
    filtersLabel: "Filters",
    search: "Town or name",
    nearMe: "Near me",
    nearFail: "No access to your location. The order stays the same.",
    from: "Distance from",
    fromBase: (c) => `km from our base (${c})`,
    sights: "Sights",
    sightsTitle: "Sights nearby",
    sight: "Sight",
    more: "More information",
    saved: "Saved",
    clear: "Clear filters",
    savedEmpty: "You have not saved any place yet.",
    count: (n) => `Places: ${n}`,
    expand: "Show more of the list",
    collapse: "Show more of the map",
    close: "Close",
    save: "Save",
    isSaved: "Saved",
    share: "Share",
    copied: "Link copied",
    copyFail: "Copy this link:",
    loading: "Loading the map…",
    mapFail: "The map did not load. The list and the filters still work.",
    satellite: "Satellite",
    map: "Map",
    mapLabel: "Map of the places",
    yes: "Yes",
    no: "No",
    unknown: "Unknown",
    price: "Price",
    priceNight: "Night",
    priceService: "Service without staying",
    stayDay: "Daytime only: you cannot stay overnight here.",
    stayNo: "You cannot stay overnight here.",
    stayUnknown: "We do not know if you can stay overnight. Check the signs before you stay.",
    sources: "Sources",
  },
  de: {
    nav: "Karte",
    anchor: "Stellplatzkarte für Wohnmobile",
    title: (a) => `Stellplatzkarte für Wohnmobile: ${a}`,
    description: (n, a) =>
      `${n} geprüfte Orte in und um ${a}: Trinkwasser, Entsorgung von Grauwasser und Toilettenkassette, Übernachten, Parken am Tag und Campingplätze.`,
    intro: (n, a) =>
      `Geprüfte Orte in und um ${a}: ${n}. Wo du Wasser tankst, Grauwasser und Toilettenkassette leerst, übernachtest oder tagsüber parkst. Jeder Eintrag hat Quelle und Datum.`,
    areas: { valencia: "Valencia", alicante: "Alicante" },
    and: "und",
    filtersLabel: "Filter",
    search: "Ort oder Name",
    nearMe: "In der Nähe",
    nearFail: "Kein Zugriff auf deinen Standort. Die Reihenfolge bleibt.",
    from: "Entfernung ab",
    fromBase: (c) => `km ab unserer Station (${c})`,
    sights: "Sehenswertes",
    sightsTitle: "Sehenswertes in der Nähe",
    sight: "Sehenswürdigkeit",
    more: "Mehr Informationen",
    saved: "Gemerkt",
    clear: "Filter entfernen",
    savedEmpty: "Du hast noch keinen Ort gemerkt.",
    count: (n) => `Orte: ${n}`,
    expand: "Mehr von der Liste zeigen",
    collapse: "Mehr von der Karte zeigen",
    close: "Schließen",
    save: "Merken",
    isSaved: "Gemerkt",
    share: "Teilen",
    copied: "Link kopiert",
    copyFail: "Kopiere diesen Link:",
    loading: "Karte wird geladen…",
    mapFail: "Die Karte wurde nicht geladen. Liste und Filter funktionieren trotzdem.",
    satellite: "Satellit",
    map: "Karte",
    mapLabel: "Karte der Orte",
    yes: "Ja",
    no: "Nein",
    unknown: "Unbekannt",
    price: "Preis",
    priceNight: "Nacht",
    priceService: "Ver- und Entsorgung ohne Übernachtung",
    stayDay: "Nur tagsüber: Übernachten ist hier nicht erlaubt.",
    stayNo: "Übernachten ist hier nicht erlaubt.",
    stayUnknown: "Wir wissen nicht, ob Übernachten erlaubt ist. Prüfe vorher die Beschilderung.",
    sources: "Quellen",
  },
  it: {
    nav: "Mappa",
    anchor: "Mappa delle aree di sosta camper",
    title: (a) => `Mappa delle aree di sosta camper: ${a}`,
    description: (n, a) =>
      `${n} luoghi verificati a ${a} e dintorni: acqua potabile, scarico di acque grigie e cassetta WC, notte, parcheggio diurno e campeggi.`,
    intro: (n, a) =>
      `Luoghi verificati a ${a} e dintorni: ${n}. Dove caricare acqua, scaricare le grigie e la cassetta WC, dormire o parcheggiare di giorno. Ogni scheda ha fonte e data.`,
    areas: { valencia: "Valencia", alicante: "Alicante" },
    and: "e",
    filtersLabel: "Filtri",
    search: "Paese o nome",
    nearMe: "Vicino a me",
    nearFail: "Nessun accesso alla tua posizione. L'ordine non cambia.",
    from: "Distanza da",
    fromBase: (c) => `km dalla nostra base (${c})`,
    sights: "Da vedere",
    sightsTitle: "Da vedere nei dintorni",
    sight: "Luogo di interesse",
    more: "Più informazioni",
    saved: "Salvati",
    clear: "Togli i filtri",
    savedEmpty: "Non hai ancora salvato nessun luogo.",
    count: (n) => `Luoghi: ${n}`,
    expand: "Mostra più elenco",
    collapse: "Mostra più mappa",
    close: "Chiudi",
    save: "Salva",
    isSaved: "Salvato",
    share: "Condividi",
    copied: "Link copiato",
    copyFail: "Copia questo link:",
    loading: "Caricamento della mappa…",
    mapFail: "La mappa non si è caricata. Elenco e filtri funzionano lo stesso.",
    satellite: "Satellite",
    map: "Mappa",
    mapLabel: "Mappa dei luoghi",
    yes: "Sì",
    no: "No",
    unknown: "Non noto",
    price: "Prezzo",
    priceNight: "Notte",
    priceService: "Carico e scarico senza pernottare",
    stayDay: "Solo di giorno: qui non si può passare la notte.",
    stayNo: "Qui non si può passare la notte.",
    stayUnknown: "Non sappiamo se si può passare la notte. Controlla i cartelli prima di fermarti.",
    sources: "Fonti",
  },
  nl: {
    nav: "Kaart",
    anchor: "Kaart met camperplaatsen",
    title: (a) => `Kaart met camperplaatsen: ${a}`,
    description: (n, a) =>
      `${n} gecontroleerde plekken in en rond ${a}: drinkwater, grijswater en toiletcassette lozen, overnachten, overdag parkeren en campings.`,
    intro: (n, a) =>
      `Gecontroleerde plekken in en rond ${a}: ${n}. Waar je water tankt, grijswater en de toiletcassette leegt, overnacht of overdag parkeert. Elke plek heeft een bron en datum.`,
    areas: { valencia: "Valencia", alicante: "Alicante" },
    and: "en",
    filtersLabel: "Filters",
    search: "Plaats of naam",
    nearMe: "Dichtbij",
    nearFail: "Geen toegang tot je locatie. De volgorde blijft gelijk.",
    from: "Afstand vanaf",
    fromBase: (c) => `km vanaf onze basis (${c})`,
    sights: "Bezienswaardig",
    sightsTitle: "Bezienswaardig in de buurt",
    sight: "Bezienswaardigheid",
    more: "Meer informatie",
    saved: "Bewaard",
    clear: "Filters wissen",
    savedEmpty: "Je hebt nog geen plek bewaard.",
    count: (n) => `Plekken: ${n}`,
    expand: "Meer van de lijst tonen",
    collapse: "Meer van de kaart tonen",
    close: "Sluiten",
    save: "Bewaren",
    isSaved: "Bewaard",
    share: "Delen",
    copied: "Link gekopieerd",
    copyFail: "Kopieer deze link:",
    loading: "Kaart laden…",
    mapFail: "De kaart is niet geladen. De lijst en de filters werken wel.",
    satellite: "Satelliet",
    map: "Kaart",
    mapLabel: "Kaart van de plekken",
    yes: "Ja",
    no: "Nee",
    unknown: "Onbekend",
    price: "Prijs",
    priceNight: "Nacht",
    priceService: "Service zonder overnachting",
    stayDay: "Alleen overdag: je mag hier niet overnachten.",
    stayNo: "Je mag hier niet overnachten.",
    stayUnknown: "We weten niet of overnachten mag. Controleer de borden voor je blijft.",
    sources: "Bronnen",
  },
  ru: {
    nav: "Карта",
    anchor: "Карта стоянок для автодомов",
    title: (a) => `Карта стоянок для автодомов: ${a}`,
    description: (n, a) =>
      `Проверенные места (${n}), ${a} и окрестности: питьевая вода, слив серой воды и химического туалета, ночёвка, стоянка днём и кемпинги.`,
    intro: (n, a) =>
      `${a} и окрестности, проверенных мест: ${n}. Где залить воду, слить серую воду и туалет, переночевать или встать днём. У каждого места есть источник и дата.`,
    areas: { valencia: "Валенсия", alicante: "Аликанте" },
    and: "и",
    filtersLabel: "Фильтры",
    search: "Город или название",
    nearMe: "Рядом",
    nearFail: "Нет доступа к местоположению. Порядок не изменился.",
    from: "Расстояние от",
    fromBase: (c) => `км от нашей стоянки (${c})`,
    sights: "Достопримечательности",
    sightsTitle: "Что посмотреть рядом",
    sight: "Достопримечательность",
    more: "Подробнее",
    saved: "Сохранённые",
    clear: "Снять фильтры",
    savedEmpty: "Вы ещё не сохранили ни одного места.",
    count: (n) => `Мест: ${n}`,
    expand: "Развернуть список",
    collapse: "Показать больше карты",
    close: "Закрыть",
    save: "Сохранить",
    isSaved: "Сохранено",
    share: "Поделиться",
    copied: "Ссылка скопирована",
    copyFail: "Скопируйте ссылку:",
    loading: "Загружаем карту…",
    mapFail: "Карта не загрузилась. Список и фильтры работают и без неё.",
    satellite: "Спутник",
    map: "Карта",
    mapLabel: "Карта мест",
    yes: "Да",
    no: "Нет",
    unknown: "Неизвестно",
    price: "Цена",
    priceNight: "Ночь",
    priceService: "Сервис без ночёвки",
    stayDay: "Только днём: ночевать здесь нельзя.",
    stayNo: "Ночевать здесь нельзя.",
    stayUnknown: "Неизвестно, можно ли здесь ночевать. Проверьте знаки на месте.",
    sources: "Источники",
  },
  uk: {
    nav: "Карта",
    anchor: "Карта стоянок для автодомів",
    title: (a) => `Карта стоянок для автодомів: ${a}`,
    description: (n, a) =>
      `Перевірені місця (${n}), ${a} та околиці: питна вода, злив сірої води й хімічного туалету, ночівля, стоянка вдень і кемпінги.`,
    intro: (n, a) =>
      `${a} та околиці, перевірених місць: ${n}. Де набрати воду, злити сіру воду й туалет, переночувати або стати вдень. Кожне місце має джерело й дату.`,
    areas: { valencia: "Валенсія", alicante: "Аліканте" },
    and: "і",
    filtersLabel: "Фільтри",
    search: "Місто або назва",
    nearMe: "Поруч",
    nearFail: "Немає доступу до місцезнаходження. Порядок не змінився.",
    from: "Відстань від",
    fromBase: (c) => `км від нашої стоянки (${c})`,
    sights: "Визначні місця",
    sightsTitle: "Що подивитися поруч",
    sight: "Визначне місце",
    more: "Докладніше",
    saved: "Збережені",
    clear: "Зняти фільтри",
    savedEmpty: "Ви ще не зберегли жодного місця.",
    count: (n) => `Місць: ${n}`,
    expand: "Розгорнути список",
    collapse: "Показати більше карти",
    close: "Закрити",
    save: "Зберегти",
    isSaved: "Збережено",
    share: "Поділитися",
    copied: "Посилання скопійовано",
    copyFail: "Скопіюйте посилання:",
    loading: "Завантажуємо карту…",
    mapFail: "Карта не завантажилася. Список і фільтри працюють і без неї.",
    satellite: "Супутник",
    map: "Карта",
    mapLabel: "Карта місць",
    yes: "Так",
    no: "Ні",
    unknown: "Невідомо",
    price: "Ціна",
    priceNight: "Ніч",
    priceService: "Сервіс без ночівлі",
    stayDay: "Лише вдень: ночувати тут не можна.",
    stayNo: "Ночувати тут не можна.",
    stayUnknown: "Невідомо, чи можна тут ночувати. Перевірте знаки на місці.",
    sources: "Джерела",
  },
};

/** Names of the covered areas, e.g. "Valencia y Alicante". */
export const areaNames = (t: PlacesMapText, covered: Origin[]) =>
  covered.map((o) => t.areas[o]).join(` ${t.and} `);
