// Other spellings of the towns in service-places.json, for the search on /mapa: the Spanish
// name where the list has the Valencian one, and the Russian and Ukrainian names.
// A key is matched as a part of the place's town.
import type { ServicePlace, Zone } from "./service-places.ts";

const ZONE_NAMES: Record<Zone, string> = {
  valencia: "Valencia València Валенсия Валенсія",
  alicante: "Alicante Alacant Аликанте Аліканте Costa Blanca Коста-Бланка",
};

const TOWN_NAMES: Record<string, string> = {
  "València": "Valencia Валенсия Валенсія",
  "El Saler": "Эль-Салер Ель-Салер",
  "Pinedo": "Пинедо Пінедо",
  "Sagunt": "Sagunto Сагунто",
  "Castelló": "Castellón Кастельон",
  "Gandia": "Gandía Гандия Гандія",
  "Oliva": "Олива Оліва",
  "Cullera": "Кульера",
  "Pego": "Пего",
  "Bétera": "Бетера",
  "Manises": "Манисес Манісес",
  "Requena": "Рекена",
  "Utiel": "Утьель Утьєль",
  "Burriana": "Borriana Буррьяна Бурріана",
  "Benicàssim": "Benicasim Беникасим Бенікасім",
  "Moncofa": "Moncófar Монкофа",
  "Almenara": "Альменара",
  "Montán": "Montanejos Монтанехос",
  "Onda": "Онда",
  "Xeraco": "Jaraco Харако",
  "Xilxes": "Chilches Чильчес",
  "La Vall d'Uixó": "Vall de Uxó Валь-де-Ушо",
  "Sueca": "Суэка Суека",
  "El Perelló": "Perello Перельо",
  "Tavernes": "Tabernes Тавернес",
  "La Pobla de Farnals": "Puebla de Farnals Побла",
  "El Campello": "Эль-Кампельо Ель-Кампельо Кампельо Muchavista Мучависта Мучавіста",
  "Dénia": "Denia Дения Денія",
  "Jávea": "Xàbia Хавеа Хавея Хавия Хавія",
  "Calp": "Calpe Кальпе Кальп",
  "Altea": "Алтея Альтеа",
  "Benidorm": "Бенидорм Бенідорм",
  "L'Alfàs del Pi": "Alfaz del Pi Альфас",
  "La Vila Joiosa": "Villajoyosa Вильяхойоса Вільяхойоса",
  "Finestrat": "Финестрат Фінестрат",
  "Polop": "Полоп",
  "Guadalest": "Гуадалест",
  "Benissa": "Benisa Бенисса Бениса Беніса",
  "Xaló": "Jalón Халон",
  "Tàrbena": "Tárbena Тарбена",
  "Torrevieja": "Торревьеха Торрев'єха",
  "Santa Pola": "Санта-Пола",
  "Elche": "Elx Эльче Ельче",
  "La Marina": "Ла-Марина Ла-Маріна",
  "Guardamar": "Гвардамар Гуардамар",
  "San Fulgencio": "Сан-Фульхенсио Сан-Фульхенсіо",
  "Rojales": "Рохалес",
  "Dolores": "Долорес",
  "Pilar de la Horadada": "Пилар-де-ла-Орадада Пілар",
  "Crevillent": "Crevillente Кревильенте Кревільєнте",
  "Castalla": "Кастальа Кастальї",
  "Onil": "Ониль Оніль",
  "Biar": "Биар Біар",
  "Salinas": "Салинас Салінас",
  "Alfafara": "Альфафара",
  "Benigembla": "Бенихембла Бенігембла",
  "La Vall de Laguar": "Валь-де-Лагуар",
  "Beniarbeig": "Бениарбейг Беніарбейг",
};

/** Extra words a place is found by: its province city and other spellings of its town. */
export function searchNames(p: Pick<ServicePlace, "town" | "zone">): string {
  const towns = Object.keys(TOWN_NAMES).filter((k) => p.town.includes(k));
  return [ZONE_NAMES[p.zone] ?? "", ...towns.map((k) => TOWN_NAMES[k])].join(" ");
}
