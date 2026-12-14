import type { RouteContent } from "./routes-content";

// Valencia - Cuenca - Madrid - Toledo - Consuegra - Valencia, 5 days, ~900 km (OSRM:
// 200 + 170 + 85 + 64 + 328 = 847, plus ~50 for La Ciudad Encantada). Planned route, the byline says so. Facts checked on
// 2026-12-14: Madrid ZBE (label C drives everywhere except ZBEDEP Distrito Centro,
// fine 200 EUR), Camping Osuna and Camping El Greco open all year, Camping Caravaning
// Cuenca open March-October, no public service area in Cuenca, La Peraleda opened for
// motorhomes in peak periods. McLouis environmental label C confirmed by the owner.
// La Ciudad Encantada (day 2, owner brief 2026-12-14): ~27 km from Cuenca, ~1.5 h walk, paid entry,
// free car park, motorhomes park there; +~50 km and +1 h (OSRM Cuenca-Madrid 167 km vs 219 km via it).
// Mileage tip: 4 nights x 100 km included; km_200 plan (shared/pricing.js) gives 800 km,
// ~100 km over at 0.30 EUR/km = ~30 EUR (conditions 3.1). The map data is src/data/route-maps/valencia-madrid.json.
const WIKI = (id: number) => `https://commons.wikimedia.org/w/index.php?curid=${id}`;

export const valenciaMadrid: RouteContent = {
  slug: "valencia-madrid",
  heroImage: "/images/routes/valencia-madrid-hero.jpg",
  heroImageCredit: "Diliff · CC BY 2.5 · Wikimedia Commons",
  heroImageCreditUrl: WIKI(1583924),

  metaTitle: {
    es: "Valencia–Madrid en autocaravana: Cuenca, Madrid y Toledo en 5 días",
    en: "Valencia–Madrid by campervan: Cuenca, Madrid and Toledo in 5 days",
    de: "Valencia–Madrid mit dem Wohnmobil: Cuenca, Madrid und Toledo in 5 Tagen",
    it: "Valencia–Madrid in camper: Cuenca, Madrid e Toledo in 5 giorni",
    nl: "Valencia–Madrid met de camper: Cuenca, Madrid en Toledo in 5 dagen",
    ru: "Валенсия–Мадрид на автодоме: Куэнка, Мадрид и Толедо за 5 дней",
    uk: "Валенсія–Мадрид на автодомі: Куенка, Мадрид і Толедо за 5 днів",
  },

  metaDescription: {
    es: "Ruta en autocaravana de Valencia a Madrid en 5 días: Cuenca, Madrid, Toledo y los molinos de Consuegra. Dónde dormir, zona de bajas emisiones y consejos.",
    en: "Campervan route from Valencia to Madrid in 5 days: Cuenca, Madrid, Toledo and the windmills of Consuegra. Where to sleep, the low-emission zone and tips.",
    de: "Wohnmobil-Route von Valencia nach Madrid in 5 Tagen: Cuenca, Madrid, Toledo und die Windmühlen von Consuegra. Übernachtung, Umweltzone und Tipps.",
    it: "Itinerario in camper da Valencia a Madrid in 5 giorni: Cuenca, Madrid, Toledo e i mulini di Consuegra. Dove dormire, zona a basse emissioni e consigli.",
    nl: "Camperroute van Valencia naar Madrid in 5 dagen: Cuenca, Madrid, Toledo en de windmolens van Consuegra. Overnachten, de milieuzone en tips.",
    ru: "Маршрут на автодоме из Валенсии в Мадрид за 5 дней: Куэнка, Мадрид, Толедо и мельницы Консуэгры. Где ночевать, зона низких выбросов и советы.",
    uk: "Маршрут на автодомі з Валенсії до Мадрида за 5 днів: Куенка, Мадрид, Толедо і млини Консуегри. Де ночувати, зона низьких викидів і поради.",
  },

  heroTitle: {
    es: "Ruta en autocaravana Valencia–Madrid: Cuenca, Madrid, Toledo y Consuegra en 5 días",
    en: "Valencia to Madrid by Campervan: Cuenca, Madrid, Toledo and Consuegra in 5 Days",
    de: "Wohnmobil-Route Valencia–Madrid: Cuenca, Madrid, Toledo und Consuegra in 5 Tagen",
    it: "Itinerario in camper Valencia–Madrid: Cuenca, Madrid, Toledo e Consuegra in 5 giorni",
    nl: "Camperroute Valencia–Madrid: Cuenca, Madrid, Toledo en Consuegra in 5 dagen",
    ru: "Из Валенсии в Мадрид на автодоме: Куэнка, Мадрид, Толедо и Консуэгра за 5 дней",
    uk: "З Валенсії до Мадрида на автодомі: Куенка, Мадрид, Толедо і Консуегра за 5 днів",
  },

  heroSubtitle: {
    es: "Casas colgadas sobre una hoz, dos noches en la capital, Toledo desde el mirador y doce molinos de La Mancha. Vas por Cuenca y vuelves por Toledo, sin repetir carretera.",
    en: "Houses hanging over a gorge, two nights in the capital, Toledo from the viewpoint and twelve windmills in La Mancha. Out via Cuenca, back via Toledo, never the same road twice.",
    de: "Hängende Häuser über einer Schlucht, zwei Nächte in der Hauptstadt, Toledo vom Aussichtspunkt und zwölf Windmühlen in La Mancha. Hin über Cuenca, zurück über Toledo, keine Straße doppelt.",
    it: "Case sospese su una gola, due notti nella capitale, Toledo dal belvedere e dodici mulini della Mancia. Andata per Cuenca e ritorno per Toledo, senza ripetere strada.",
    nl: "Huizen die boven een kloof hangen, twee nachten in de hoofdstad, Toledo vanaf het uitzichtpunt en twaalf windmolens in La Mancha. Heen via Cuenca, terug via Toledo, geen weg twee keer.",
    ru: "Висячие дома над ущельем, две ночи в столице, Толедо со смотровой площадки и двенадцать мельниц Ла-Манчи. Туда через Куэнку, обратно через Толедо, ни одна дорога не повторяется.",
    uk: "Висячі будинки над ущелиною, дві ночі в столиці, Толедо з оглядового майданчика і дванадцять млинів Ла-Манчі. Туди через Куенку, назад через Толедо, жодна дорога не повторюється.",
  },

  byline: {
    es: "Ruta preparada por el equipo de Camper Retreat VLC. Datos de pernocta, campings y zona de bajas emisiones comprobados en diciembre de 2026 · Actualizado: diciembre de 2026",
    en: "Route prepared by the Camper Retreat VLC team. Overnight rules, campsites and the low-emission zone checked in December 2026 · Updated: December 2026",
    de: "Route vom Team von Camper Retreat VLC zusammengestellt. Übernachtungsregeln, Campingplätze und Umweltzone im Dezember 2026 geprüft · Aktualisiert: Dezember 2026",
    it: "Itinerario preparato dal team di Camper Retreat VLC. Regole di sosta, campeggi e zona a basse emissioni verificati a dicembre 2026 · Aggiornato: dicembre 2026",
    nl: "Route samengesteld door het team van Camper Retreat VLC. Overnachtingsregels, campings en milieuzone gecontroleerd in december 2026 · Bijgewerkt: december 2026",
    ru: "Маршрут составлен командой Camper Retreat VLC. Правила ночёвки, кемпинги и зона низких выбросов проверены в декабре 2026 · Обновлено: декабрь 2026",
    uk: "Маршрут склала команда Camper Retreat VLC. Правила ночівлі, кемпінги та зону низьких викидів перевірено у грудні 2026 · Оновлено: грудень 2026",
  },

  intro: {
    es: "Esta ruta es un círculo: sales hacia el interior por Cuenca, pasas dos noches en Madrid, bajas a Toledo y vuelves a Valencia por La Mancha. Son unos 900 km en 5 días, con etapas de una a cuatro horas al volante. Lo que más hay que planificar es Madrid: tiene zona de bajas emisiones y el centro está cerrado a los vehículos de fuera, así que te contamos dónde dejar la autocaravana y cómo moverte en metro. La ruta funciona todo el año. En primavera y otoño hace el mejor tiempo. En diciembre tienes el mercado de Navidad de la Plaza Mayor, pero las noches en Cuenca y en la meseta suelen bajar de cero.",
    en: "This route is a loop: you head inland via Cuenca, spend two nights in Madrid, drop down to Toledo and return to Valencia across La Mancha. It is about 900 km in 5 days, with one to four hours at the wheel each day. Madrid needs the most planning: it has a low-emission zone and the centre is closed to outside vehicles, so we tell you where to leave the campervan and how to get around by metro. The route works all year. Spring and autumn have the best weather. In December there is the Christmas market in the Plaza Mayor, but nights in Cuenca and on the plateau usually drop below zero.",
    de: "Diese Route ist eine Runde: Über Cuenca geht es ins Landesinnere, dann zwei Nächte in Madrid, weiter nach Toledo und durch La Mancha zurück nach Valencia. Das sind rund 900 km in 5 Tagen, mit einer bis vier Stunden am Steuer pro Tag. Am meisten Planung braucht Madrid: Die Stadt hat eine Umweltzone und das Zentrum ist für auswärtige Fahrzeuge gesperrt. Wir erklären, wo du das Wohnmobil abstellst und wie du mit der Metro fährst. Die Route geht das ganze Jahr. Das beste Wetter gibt es im Frühling und Herbst. Im Dezember steht der Weihnachtsmarkt auf der Plaza Mayor, aber die Nächte in Cuenca und auf der Hochebene liegen meist unter null.",
    it: "Questo itinerario è un anello: entri nell'interno passando per Cuenca, dormi due notti a Madrid, scendi a Toledo e torni a Valencia attraverso la Mancia. Sono circa 900 km in 5 giorni, con tappe da una a quattro ore di guida. Quella da pianificare meglio è Madrid: ha una zona a basse emissioni e il centro è chiuso ai veicoli da fuori, quindi ti spieghiamo dove lasciare il camper e come muoverti in metro. L'itinerario va bene tutto l'anno. Primavera e autunno hanno il clima migliore. A dicembre c'è il mercatino di Natale in Plaza Mayor, ma di notte a Cuenca e sull'altopiano si scende spesso sotto zero.",
    nl: "Deze route is een rondrit: je rijdt via Cuenca het binnenland in, slaapt twee nachten in Madrid, gaat naar Toledo en keert door La Mancha terug naar Valencia. Het is ongeveer 900 km in 5 dagen, met één tot vier uur rijden per dag. Madrid vraagt de meeste planning: de stad heeft een milieuzone en het centrum is gesloten voor voertuigen van buiten. Daarom vertellen we waar je de camper laat staan en hoe je met de metro reist. De route kan het hele jaar. In het voorjaar en het najaar is het weer het best. In december is er de kerstmarkt op de Plaza Mayor, maar 's nachts vriest het meestal in Cuenca en op de hoogvlakte.",
    ru: "Маршрут идёт по кругу: через Куэнку вглубь страны, две ночи в Мадриде, потом Толедо и возвращение в Валенсию через Ла-Манчу. Около 900 км за 5 дней, в день от одного до четырёх часов за рулём. Больше всего подготовки требует Мадрид: там зона низких выбросов, а центр закрыт для приезжих машин. Ниже рассказываем, где оставить автодом и как ездить на метро. Ехать можно в любое время года. Лучшая погода весной и осенью. В декабре на Пласа-Майор работает рождественская ярмарка, но ночью в Куэнке и на плоскогорье обычно минус.",
    uk: "Маршрут іде по колу: через Куенку вглиб країни, дві ночі в Мадриді, потім Толедо і повернення до Валенсії через Ла-Манчу. Близько 900 км за 5 днів, щодня від однієї до чотирьох годин за кермом. Найбільше підготовки потребує Мадрид: там зона низьких викидів, а центр закритий для чужих машин. Нижче розповідаємо, де залишити автодом і як їздити метро. Їхати можна будь-якої пори року. Найкраща погода навесні й восени. У грудні на Пласа-Майор працює різдвяний ярмарок, але вночі в Куенці та на плоскогір'ї зазвичай мінус.",
  },

  days: [
    {
      photoSlot: "madrid-dia-1-cuenca",
      image: "/images/routes/madrid-dia-1-cuenca.jpg",
      imageCredit: "Edmundo Sáez · CC BY-SA 4.0 · Wikimedia Commons",
      imageCreditUrl: WIKI(52472449),
      title: {
        es: "Día 1: Valencia → Cuenca (200 km)",
        en: "Day 1: Valencia → Cuenca (200 km)",
        de: "Tag 1: Valencia → Cuenca (200 km)",
        it: "Giorno 1: Valencia → Cuenca (200 km)",
        nl: "Dag 1: Valencia → Cuenca (200 km)",
        ru: "День 1: Валенсия → Куэнка (200 км)",
        uk: "День 1: Валенсія → Куенка (200 км)",
      },
      text: {
        es: "Unas dos horas y media por la A-3 y la N-320. Cuenca está sobre una roca entre dos ríos, el Júcar y el Huécar, y las Casas Colgadas se asoman a la hoz del Huécar. Dentro de una de ellas está el Museo de Arte Abstracto Español, con entrada gratuita y ventanas que dan al barranco. Cruza el Puente de San Pablo, una pasarela peatonal de hierro, para ver las casas desde enfrente. Después sube por la Plaza Mayor hasta la catedral y las ruinas del castillo, donde está el mirador más alto. No subas al casco antiguo con la autocaravana: las calles son estrechas y pasan bajo arcos, y la nuestra mide 7,48 m de largo y 3,30 m de alto. Déjala en la parte nueva de la ciudad y sube a pie. Noche: Cuenca no tiene área pública con agua y vaciado, y las normas para autocaravanas han cambiado varias veces. Antes de elegir sitio, lee en Park4Night los comentarios más recientes. El Camping Caravaning Cuenca solo abre de marzo a octubre.",
        en: "About two and a half hours on the A-3 and the N-320. Cuenca sits on a rock between two rivers, the Júcar and the Huécar, and its Hanging Houses lean out over the Huécar gorge. One of them holds the Museum of Spanish Abstract Art, with free entry and windows onto the ravine. Cross the Puente de San Pablo, an iron footbridge, to see the houses from the other side. Then walk up through the Plaza Mayor to the cathedral and the castle ruins, where the highest viewpoint is. Do not drive the campervan into the old town: the streets are narrow and pass under arches, and ours is 7.48 m long and 3.30 m high. Leave it in the newer part of town and walk up. Overnight: Cuenca has no public service area with water and waste disposal, and the motorhome rules have changed several times. Before you choose a spot, read the latest comments on Park4Night. Camping Caravaning Cuenca is only open from March to October.",
        de: "Etwa zweieinhalb Stunden über die A-3 und die N-320. Cuenca liegt auf einem Felsen zwischen zwei Flüssen, dem Júcar und dem Huécar, und die Hängenden Häuser ragen über die Schlucht des Huécar. In einem von ihnen ist das Museum für abstrakte spanische Kunst, mit freiem Eintritt und Fenstern zur Schlucht. Geh über die Puente de San Pablo, eine eiserne Fußgängerbrücke, um die Häuser von gegenüber zu sehen. Danach über die Plaza Mayor hinauf zur Kathedrale und zur Burgruine, wo der höchste Aussichtspunkt liegt. Fahr mit dem Wohnmobil nicht in die Altstadt: Die Gassen sind eng und führen unter Bögen hindurch, und unseres ist 7,48 m lang und 3,30 m hoch. Lass es in der Neustadt stehen und geh zu Fuß hinauf. Übernachtung: Cuenca hat keinen öffentlichen Platz mit Wasser und Entsorgung, und die Regeln für Wohnmobile haben sich mehrmals geändert. Lies vor der Wahl des Platzes die neuesten Kommentare auf Park4Night. Der Camping Caravaning Cuenca hat nur von März bis Oktober geöffnet.",
        it: "Circa due ore e mezza sulla A-3 e la N-320. Cuenca sta su una rupe tra due fiumi, il Júcar e l'Huécar, e le Case Sospese si affacciano sulla gola dell'Huécar. In una di esse c'è il Museo di Arte Astratta Spagnola, con ingresso gratuito e finestre sul burrone. Attraversa il Puente de San Pablo, una passerella pedonale in ferro, per vedere le case di fronte. Poi sali per la Plaza Mayor fino alla cattedrale e alle rovine del castello, dove c'è il belvedere più alto. Non entrare nel centro storico con il camper: le vie sono strette e passano sotto archi, e il nostro è lungo 7,48 m e alto 3,30 m. Lascialo nella parte nuova della città e sali a piedi. Notte: Cuenca non ha un'area pubblica con acqua e scarico, e le regole per i camper sono cambiate più volte. Prima di scegliere dove fermarti, leggi i commenti più recenti su Park4Night. Il Camping Caravaning Cuenca è aperto solo da marzo a ottobre.",
        nl: "Ongeveer tweeënhalf uur over de A-3 en de N-320. Cuenca ligt op een rots tussen twee rivieren, de Júcar en de Huécar, en de Hangende Huizen steken uit boven de kloof van de Huécar. In een ervan zit het Museum voor Spaanse Abstracte Kunst, met gratis toegang en ramen die uitkijken op het ravijn. Loop over de Puente de San Pablo, een ijzeren voetgangersbrug, om de huizen van de overkant te zien. Ga daarna via de Plaza Mayor omhoog naar de kathedraal en de kasteelruïne, waar het hoogste uitzichtpunt is. Rijd met de camper niet de oude stad in: de straten zijn smal en lopen onder bogen door, en de onze is 7,48 m lang en 3,30 m hoog. Laat hem in het nieuwe deel van de stad staan en loop naar boven. Overnachten: Cuenca heeft geen openbare plek met water en lozing, en de regels voor campers zijn al een paar keer veranderd. Lees vóór je een plek kiest de nieuwste reacties op Park4Night. Camping Caravaning Cuenca is alleen van maart tot oktober open.",
        ru: "Около двух с половиной часов по A-3 и N-320. Куэнка стоит на скале между двумя реками, Хукаром и Уэкаром, а её висячие дома нависают прямо над ущельем Уэкара. В одном из них Музей испанского абстрактного искусства: вход бесплатный, из окон видно обрыв. Перейдите пешеходный железный мост Сан-Пабло, чтобы посмотреть на дома с другой стороны. Потом поднимитесь через Пласа-Майор к собору и руинам замка, там самая высокая смотровая точка. В старый город на автодоме не заезжайте: улицы узкие и проходят под арками, а наш автодом длиной 7,48 м и высотой 3,30 м. Оставьте его в новой части города и поднимайтесь пешком. Ночёвка: в Куэнке нет муниципальной площадки с водой и сливом, а правила для автодомов несколько раз менялись. Перед тем как выбрать место, прочитайте свежие отзывы в Park4Night. Кемпинг Caravaning Cuenca работает только с марта по октябрь.",
        uk: "Близько двох з половиною годин по A-3 та N-320. Куенка стоїть на скелі між двома річками, Хукаром і Уекаром, а її висячі будинки нависають просто над ущелиною Уекара. В одному з них Музей іспанського абстрактного мистецтва: вхід безкоштовний, з вікон видно урвище. Перейдіть пішохідний залізний міст Сан-Пабло, щоб подивитися на будинки з іншого боку. Потім підніміться через Пласа-Майор до собору й руїн замку, там найвища оглядова точка. У старе місто автодомом не заїжджайте: вулиці вузькі й проходять під арками, а наш автодом завдовжки 7,48 м і заввишки 3,30 м. Залиште його в новій частині міста й підіймайтеся пішки. Ночівля: у Куенці немає муніципального майданчика з водою та зливом, а правила для автодомів кілька разів змінювалися. Перш ніж обрати місце, прочитайте свіжі відгуки в Park4Night. Кемпінг Caravaning Cuenca працює лише з березня по жовтень.",
      },
    },
    {
      photoSlot: "madrid-dia-2-palacio-real",
      image: "/images/routes/madrid-dia-2-palacio-real.jpg",
      imageCredit: "Diego Delso · CC BY-SA 4.0 · Wikimedia Commons",
      imageCreditUrl: WIKI(136809989),
      title: {
        es: "Día 2: Cuenca → Ciudad Encantada → Madrid (220 km)",
        en: "Day 2: Cuenca → Ciudad Encantada → Madrid (220 km)",
        de: "Tag 2: Cuenca → Ciudad Encantada → Madrid (220 km)",
        it: "Giorno 2: Cuenca → Ciudad Encantada → Madrid (220 km)",
        nl: "Dag 2: Cuenca → Ciudad Encantada → Madrid (220 km)",
        ru: "День 2: Куэнка → Ciudad Encantada → Мадрид (220 км)",
        uk: "День 2: Куенка → Ciudad Encantada → Мадрид (220 км)",
      },
      text: {
        es: "Antes de salir hacia Madrid, sube a la Ciudad Encantada de Cuenca, a 27 km de la ciudad. Es un bosque de pinos con rocas que el agua y el viento han tallado en forma de seta, de barco o de puente. El sendero marcado se hace en una hora y media. La entrada es de pago y el aparcamiento de la puerta es gratuito y cabe una autocaravana. La parada suma unos 50 km y una hora al volante. Desde allí a Madrid quedan unas dos horas y media por la A-40 y la A-3. Para dormir en Madrid, lo más práctico es el Camping Osuna, el único camping del municipio: abre todo el año, está junto al parque de El Capricho y a pocos minutos a pie del metro, y desde allí al centro hay unos 20 minutos. Llega a primera hora de la tarde y vete al centro: la Plaza de Oriente y el Palacio Real, el atardecer en el Templo de Debod y la cena en La Latina. Sobre la zona de bajas emisiones: con etiqueta C, como la de nuestra autocaravana, puedes circular por todo Madrid, pero no entrar en Distrito Centro, donde la multa es de 200 €. Con el camping y el metro no te hace falta acercarte al centro al volante.",
        en: "Before leaving for Madrid, go up to the Ciudad Encantada de Cuenca, 27 km from the city. It is a pine forest with rocks that water and wind have carved into the shape of a mushroom, a ship or a bridge. The marked trail takes an hour and a half. Entry is paid, and the parking at the gate is free and has room for a campervan. The stop adds about 50 km and an hour at the wheel. From there it is about two and a half hours to Madrid on the A-40 and the A-3. The easiest place to sleep in Madrid is Camping Osuna, the only campsite in the city: it is open all year, next to El Capricho park and a few minutes' walk from the metro, and the centre is about 20 minutes away. Arrive in the early afternoon and go into town: the Plaza de Oriente and the Royal Palace, sunset at the Temple of Debod and dinner in La Latina. About the low-emission zone: with a C label, like our campervan has, you can drive anywhere in Madrid except Distrito Centro, where the fine is 200 €. With the campsite and the metro there is no need to drive into the centre.",
        de: "Bevor du nach Madrid weiterfährst, fahr zur Ciudad Encantada de Cuenca, 27 km von der Stadt entfernt. Es ist ein Kiefernwald mit Felsen, die Wasser und Wind in Formen wie Pilz, Schiff oder Brücke geschliffen haben. Der markierte Pfad dauert anderthalb Stunden. Der Eintritt ist kostenpflichtig, der Parkplatz am Eingang ist kostenlos und bietet Platz für ein Wohnmobil. Der Halt bedeutet rund 50 km und eine Stunde am Steuer mehr. Von dort sind es etwa zweieinhalb Stunden über die A-40 und die A-3 nach Madrid. Am praktischsten übernachtest du in Madrid auf dem Camping Osuna, dem einzigen Campingplatz im Stadtgebiet: ganzjährig geöffnet, neben dem Park El Capricho und wenige Gehminuten von der Metro, von dort rund 20 Minuten ins Zentrum. Komm am frühen Nachmittag an und fahr in die Stadt: Plaza de Oriente und Königspalast, Sonnenuntergang am Templo de Debod und Abendessen in La Latina. Zur Umweltzone: Mit der Plakette C, wie sie unser Wohnmobil hat, darfst du überall in Madrid fahren, aber nicht in den Distrito Centro, dort kostet es 200 € Bußgeld. Mit Campingplatz und Metro musst du gar nicht mit dem Fahrzeug ins Zentrum.",
        it: "Prima di partire per Madrid, sali alla Ciudad Encantada de Cuenca, a 27 km dalla città. È un bosco di pini con rocce che l'acqua e il vento hanno scolpito a forma di fungo, di nave o di ponte. Il sentiero segnalato si percorre in un'ora e mezza. L'ingresso è a pagamento e il parcheggio all'ingresso è gratuito e ha posto per un camper. La sosta aggiunge circa 50 km e un'ora di guida. Da lì a Madrid sono circa due ore e mezza sulla A-40 e la A-3. Per dormire a Madrid la soluzione più comoda è il Camping Osuna, l'unico campeggio del comune: aperto tutto l'anno, accanto al parco El Capricho e a pochi minuti a piedi dalla metro, da lì al centro sono circa 20 minuti. Arriva nel primo pomeriggio e vai in centro: Plaza de Oriente e Palazzo Reale, il tramonto al Tempio di Debod e la cena alla Latina. Sulla zona a basse emissioni: con il bollino C, come quello del nostro camper, puoi circolare in tutta Madrid tranne che nel Distrito Centro, dove la multa è di 200 €. Con campeggio e metro non serve avvicinarsi al centro in camper.",
        nl: "Voordat je naar Madrid vertrekt, ga je naar de Ciudad Encantada de Cuenca, 27 km van de stad. Het is een dennenbos met rotsen die water en wind hebben gevormd tot een paddenstoel, een schip of een brug. Het gemarkeerde pad loop je in anderhalf uur. De toegang is betaald, en de parkeerplaats bij de ingang is gratis en heeft ruimte voor een camper. Deze stop kost ongeveer 50 km en een uur rijden extra. Vanaf daar is het ongeveer tweeënhalf uur naar Madrid over de A-40 en de A-3. Het handigst slaap je in Madrid op Camping Osuna, de enige camping binnen de gemeente: het hele jaar open, naast het park El Capricho en een paar minuten lopen van de metro, en van daar ben je in ongeveer 20 minuten in het centrum. Kom vroeg in de middag aan en ga de stad in: de Plaza de Oriente en het Koninklijk Paleis, zonsondergang bij de Tempel van Debod en eten in La Latina. Over de milieuzone: met een C-sticker, zoals onze camper heeft, mag je overal in Madrid rijden behalve in Distrito Centro, waar de boete 200 € is. Met de camping en de metro hoef je niet met de camper naar het centrum.",
        ru: "Перед выездом в Мадрид поднимитесь в Ciudad Encantada de Cuenca, в 27 км от города. Это сосновый лес со скалами, которые вода и ветер вытесали в форме гриба, корабля или моста. Размеченная тропа занимает полтора часа. Вход платный, парковка у входа бесплатная, автодому там место есть. Остановка добавляет около 50 км и час за рулём. Оттуда до Мадрида около двух с половиной часов по A-40 и A-3. Ночевать в Мадриде удобнее всего в кемпинге Osuna, единственном кемпинге в черте города: работает круглый год, стоит рядом с парком Эль-Каприччо, до метро несколько минут пешком, до центра около 20 минут на метро. Приезжайте после обеда и езжайте в центр: Пласа-де-Орьенте и Королевский дворец, закат у храма Дебод, ужин в районе Ла-Латина. Про зону низких выбросов: с экологической наклейкой C, как у нашего автодома, можно ездить по всему Мадриду, но не в округ Centro, там штраф 200 €. Раз есть кемпинг и метро, ехать в центр за рулём незачем.",
        uk: "Перед виїздом до Мадрида підніміться до Ciudad Encantada de Cuenca, за 27 км від міста. Це сосновий ліс зі скелями, які вода й вітер витесали у формі гриба, корабля чи моста. Розмічена стежка займає півтори години. Вхід платний, парковка біля входу безкоштовна, автодому там місце є. Зупинка додає близько 50 км і годину за кермом. Звідти до Мадрида близько двох із половиною годин по A-40 та A-3. Ночувати в Мадриді найзручніше в кемпінгу Osuna, єдиному кемпінгу в межах міста: працює цілий рік, поруч із парком Ель-Капріччо, до метро кілька хвилин пішки, до центру близько 20 хвилин метро. Приїжджайте після обіду й їдьте в центр: Пласа-де-Орьєнте і Королівський палац, захід сонця біля храму Дебод, вечеря в районі Ла-Латина. Про зону низьких викидів: з екологічною наліпкою C, як у нашого автодома, можна їздити всім Мадридом, але не в округ Centro, там штраф 200 €. Коли є кемпінг і метро, їхати в центр за кермом немає потреби.",
      },
    },
    {
      photoSlot: "madrid-dia-3-plaza-mayor",
      image: "/images/routes/madrid-dia-3-plaza-mayor.jpg",
      imageCredit: "Javier Pérez Montes · CC BY-SA 4.0 · Wikimedia Commons",
      imageCreditUrl: WIKI(182000738),
      title: {
        es: "Día 3: Madrid",
        en: "Day 3: Madrid",
        de: "Tag 3: Madrid",
        it: "Giorno 3: Madrid",
        nl: "Dag 3: Madrid",
        ru: "День 3: Мадрид",
        uk: "День 3: Мадрид",
      },
      text: {
        es: "Hoy la autocaravana se queda en el camping. Por la mañana, el Museo del Prado: las dos últimas horas de cada día la entrada es gratuita, aunque entonces hay cola. Después, el Parque del Retiro. Por la tarde, la Puerta del Sol, la Plaza Mayor y la Gran Vía. En diciembre la Plaza Mayor tiene mercado de Navidad y el centro se ilumina. Para moverte, compra la Tarjeta Multi en cualquier estación de metro: se carga con viajes y vale para el metro y los autobuses de la EMT.",
        en: "Today the campervan stays at the campsite. In the morning, the Prado Museum: entry is free for the last two hours of each day, though there is a queue then. Afterwards, Retiro Park. In the afternoon, the Puerta del Sol, the Plaza Mayor and the Gran Vía. In December the Plaza Mayor has a Christmas market and the centre is lit up. To get around, buy the Tarjeta Multi at any metro station: you load it with journeys and it works on the metro and EMT buses.",
        de: "Heute bleibt das Wohnmobil auf dem Campingplatz. Am Vormittag der Prado: In den letzten zwei Stunden jedes Tages ist der Eintritt frei, dann gibt es allerdings eine Schlange. Danach der Retiro-Park. Am Nachmittag Puerta del Sol, Plaza Mayor und Gran Vía. Im Dezember gibt es auf der Plaza Mayor einen Weihnachtsmarkt und das Zentrum ist beleuchtet. Kauf für die Fahrten die Tarjeta Multi an jeder Metrostation: Man lädt Fahrten darauf, sie gilt für Metro und EMT-Busse.",
        it: "Oggi il camper resta in campeggio. Al mattino il Museo del Prado: nelle ultime due ore di ogni giorno l'ingresso è gratuito, anche se a quell'ora c'è la coda. Poi il Parco del Retiro. Nel pomeriggio Puerta del Sol, Plaza Mayor e Gran Vía. A dicembre in Plaza Mayor c'è il mercatino di Natale e il centro è illuminato. Per muoverti compra la Tarjeta Multi in qualsiasi stazione della metro: si ricarica con i viaggi e vale per metro e autobus EMT.",
        nl: "Vandaag blijft de camper op de camping. 's Ochtends het Prado: de laatste twee uur van elke dag is de toegang gratis, al staat er dan een rij. Daarna het Retiropark. 's Middags de Puerta del Sol, de Plaza Mayor en de Gran Vía. In december is er een kerstmarkt op de Plaza Mayor en is het centrum verlicht. Koop voor het reizen de Tarjeta Multi op een metrostation: je zet er ritten op en hij geldt voor de metro en de EMT-bussen.",
        ru: "Сегодня автодом стоит в кемпинге. Утром музей Прадо: последние два часа каждого дня вход бесплатный, но в это время очередь. Потом парк Ретиро. Вечером Пуэрта-дель-Соль, Пласа-Майор и Гран-Виа. В декабре на Пласа-Майор рождественская ярмарка, а центр в огнях. Для поездок купите карту Tarjeta Multi в любой станции метро: на неё кладут поездки, действует в метро и автобусах EMT.",
        uk: "Сьогодні автодом стоїть у кемпінгу. Зранку музей Прадо: останні дві години кожного дня вхід безкоштовний, але тоді черга. Потім парк Ретіро. Увечері Пуерта-дель-Соль, Пласа-Майор і Гран-Віа. У грудні на Пласа-Майор різдвяний ярмарок, а центр у вогнях. Для поїздок купіть картку Tarjeta Multi на будь-якій станції метро: на неї кладуть поїздки, діє в метро й автобусах EMT.",
      },
    },
    {
      photoSlot: "madrid-dia-4-toledo",
      image: "/images/routes/madrid-dia-4-toledo.jpg",
      imageCredit: "Misburg3014 · CC BY-SA 3.0 · Wikimedia Commons",
      imageCreditUrl: WIKI(132293980),
      title: {
        es: "Día 4: Madrid → Toledo (85 km)",
        en: "Day 4: Madrid → Toledo (85 km)",
        de: "Tag 4: Madrid → Toledo (85 km)",
        it: "Giorno 4: Madrid → Toledo (85 km)",
        nl: "Dag 4: Madrid → Toledo (85 km)",
        ru: "День 4: Мадрид → Толедо (85 км)",
        uk: "День 4: Мадрид → Толедо (85 км)",
      },
      text: {
        es: "Una hora por la A-42. Antes de aparcar, rodea la ciudad por la carretera de circunvalación, al otro lado del Tajo, y para en el Mirador del Valle: desde allí ves Toledo entero sobre su colina, con la catedral y el Alcázar. Noche: Camping El Greco, abierto todo el año, con agua y vaciado para sus clientes. En fechas de mucha gente, como Semana Santa, el ayuntamiento habilita el aparcamiento de La Peraleda para autocaravanas, con autobús hasta la plaza de Zocodover. Para subir al casco antiguo sin la cuesta están las escaleras mecánicas de Recaredo. Qué ver: la catedral, la sinagoga de Santa María la Blanca, el Puente de San Martín y las calles de la judería. De postre, mazapán de Toledo.",
        en: "One hour on the A-42. Before parking, drive round the city on the ring road on the far side of the Tagus and stop at the Mirador del Valle: from there you see all of Toledo on its hill, with the cathedral and the Alcázar. Overnight: Camping El Greco, open all year, with water and waste disposal for its guests. On busy dates such as Easter week, the town hall opens the La Peraleda car park to motorhomes, with a bus to the Plaza de Zocodover. To reach the old town without the climb, take the Recaredo escalators. What to see: the cathedral, the Santa María la Blanca synagogue, the San Martín bridge and the streets of the Jewish quarter. For dessert, Toledo marzipan.",
        de: "Eine Stunde über die A-42. Bevor du parkst, fahr auf der Umgehungsstraße auf der anderen Seite des Tajo um die Stadt und halte am Mirador del Valle: Von dort siehst du ganz Toledo auf seinem Hügel, mit Kathedrale und Alcázar. Übernachtung: Camping El Greco, ganzjährig geöffnet, mit Wasser und Entsorgung für seine Gäste. An vollen Tagen wie in der Karwoche öffnet die Stadt den Parkplatz La Peraleda für Wohnmobile, mit Bus zur Plaza de Zocodover. Ohne den steilen Aufstieg kommst du mit den Rolltreppen von Recaredo in die Altstadt. Sehenswert: die Kathedrale, die Synagoge Santa María la Blanca, die Brücke San Martín und die Gassen des jüdischen Viertels. Zum Nachtisch Marzipan aus Toledo.",
        it: "Un'ora sulla A-42. Prima di parcheggiare, gira intorno alla città sulla circonvallazione dall'altra parte del Tago e fermati al Mirador del Valle: da lì vedi tutta Toledo sulla sua collina, con la cattedrale e l'Alcázar. Notte: Camping El Greco, aperto tutto l'anno, con acqua e scarico per i clienti. Nei periodi più affollati, come la Settimana Santa, il comune apre ai camper il parcheggio di La Peraleda, con autobus fino a Plaza de Zocodover. Per salire al centro storico senza la salita ci sono le scale mobili di Recaredo. Cosa vedere: la cattedrale, la sinagoga di Santa María la Blanca, il Ponte di San Martín e le vie del quartiere ebraico. Come dolce, il marzapane di Toledo.",
        nl: "Een uur over de A-42. Rijd vóór het parkeren over de ringweg aan de overkant van de Taag om de stad heen en stop bij de Mirador del Valle: van daar zie je heel Toledo op zijn heuvel, met de kathedraal en het Alcázar. Overnachten: Camping El Greco, het hele jaar open, met water en lozing voor gasten. Op drukke dagen, zoals in de Goede Week, stelt de gemeente parkeerterrein La Peraleda open voor campers, met een bus naar de Plaza de Zocodover. Zonder de steile klim kom je in de oude stad met de roltrappen van Recaredo. Bezienswaardig: de kathedraal, de synagoge Santa María la Blanca, de brug van San Martín en de straatjes van de Joodse wijk. Als toetje marsepein uit Toledo.",
        ru: "Час по A-42. Прежде чем парковаться, объезжайте город по объездной дороге на другом берегу Тахо и остановитесь у смотровой площадки Mirador del Valle: оттуда виден весь Толедо на холме, с собором и Алькасаром. Ночёвка: кемпинг El Greco, работает круглый год, вода и слив для гостей кемпинга. В дни наплыва туристов, например на Страстной неделе, мэрия открывает для автодомов стоянку La Peraleda с автобусом до площади Сокодовер. Подняться в старый город без крутого подъёма помогают эскалаторы Recaredo. Что посмотреть: собор, синагогу Санта-Мария-ла-Бланка, мост Сан-Мартин и улицы еврейского квартала. На десерт марципан, им Толедо славится.",
        uk: "Година по A-42. Перш ніж паркуватися, об'їдьте місто об'їзною дорогою на іншому березі Тахо і зупиніться біля оглядового майданчика Mirador del Valle: звідти видно все Толедо на пагорбі, із собором і Алькасаром. Ночівля: кемпінг El Greco, працює цілий рік, вода та злив для гостей кемпінгу. У дні напливу туристів, наприклад на Страсному тижні, мерія відкриває для автодомів стоянку La Peraleda з автобусом до площі Сокодовер. Піднятися в старе місто без крутого підйому допомагають ескалатори Recaredo. Що подивитися: собор, синагогу Санта-Марія-ла-Бланка, міст Сан-Мартін і вулиці єврейського кварталу. На десерт марципан, ним Толедо славиться.",
      },
    },
    {
      photoSlot: "madrid-dia-5-consuegra",
      image: "/images/routes/madrid-dia-5-consuegra.jpg",
      imageCredit: "Jebulon · CC BY-SA 3.0 · Wikimedia Commons",
      imageCreditUrl: WIKI(9563123),
      title: {
        es: "Día 5: Toledo → Consuegra → Valencia (390 km)",
        en: "Day 5: Toledo → Consuegra → Valencia (390 km)",
        de: "Tag 5: Toledo → Consuegra → Valencia (390 km)",
        it: "Giorno 5: Toledo → Consuegra → Valencia (390 km)",
        nl: "Dag 5: Toledo → Consuegra → Valencia (390 km)",
        ru: "День 5: Толедо → Консуэгра → Валенсия (390 км)",
        uk: "День 5: Толедо → Консуегра → Валенсія (390 км)",
      },
      text: {
        es: "Una hora hasta Consuegra. En lo alto del cerro Calderico hay doce molinos blancos y el castillo de la Muela, con vistas sobre la llanura de La Mancha en todas direcciones. Hay un aparcamiento de grava para autocaravanas al pie del castillo. Uno de los molinos es la oficina de turismo. Después quedan unas cuatro horas de autovía hasta Valencia, así que sal de Consuegra antes de comer si quieres llegar con luz.",
        en: "One hour to Consuegra. On top of the Calderico hill stand twelve white windmills and the castle of La Muela, with views over the plain of La Mancha in every direction. There is a gravel car park for motorhomes at the foot of the castle. One of the windmills is the tourist office. After that it is about four hours of motorway to Valencia, so leave Consuegra before lunch if you want to arrive in daylight.",
        de: "Eine Stunde bis Consuegra. Oben auf dem Hügel Calderico stehen zwölf weiße Windmühlen und die Burg La Muela, mit Blick über die Ebene von La Mancha in alle Richtungen. Am Fuß der Burg gibt es einen Schotterparkplatz für Wohnmobile. In einer der Mühlen ist die Touristeninformation. Danach sind es rund vier Stunden Autobahn bis Valencia. Fahr also vor dem Mittagessen in Consuegra los, wenn du bei Tageslicht ankommen willst.",
        it: "Un'ora fino a Consuegra. In cima al colle Calderico ci sono dodici mulini bianchi e il castello de La Muela, con vista sulla pianura della Mancia in ogni direzione. Ai piedi del castello c'è un parcheggio sterrato per camper. Uno dei mulini ospita l'ufficio turistico. Poi restano circa quattro ore di autostrada fino a Valencia, quindi riparti da Consuegra prima di pranzo se vuoi arrivare con la luce.",
        nl: "Een uur naar Consuegra. Boven op de heuvel Calderico staan twaalf witte windmolens en het kasteel van La Muela, met uitzicht over de vlakte van La Mancha in alle richtingen. Aan de voet van het kasteel ligt een grindparkeerplaats voor campers. In een van de molens zit het toeristenbureau. Daarna is het nog ongeveer vier uur snelweg naar Valencia, dus vertrek vóór de lunch uit Consuegra als je bij daglicht wilt aankomen.",
        ru: "Час до Консуэгры. На вершине холма Кальдерико стоят двенадцать белых мельниц и замок Ла-Муэла, оттуда равнину Ла-Манчи видно во все стороны. У подножия замка есть гравийная стоянка для автодомов. В одной из мельниц туристический офис. Дальше около четырёх часов по автомагистралям до Валенсии, так что выезжайте из Консуэгры до обеда, если хотите приехать засветло.",
        uk: "Година до Консуегри. На вершині пагорба Кальдеріко стоять дванадцять білих млинів і замок Ла-Муела, звідти рівнину Ла-Манчі видно на всі боки. Біля підніжжя замку є гравійна стоянка для автодомів. В одному з млинів туристичний офіс. Далі близько чотирьох годин автомагістралями до Валенсії, тож виїжджайте з Консуегри до обіду, якщо хочете приїхати завидна.",
      },
    },
  ],

  tips: [
    {
      tip: {
        es: "Presupuesto: 4 noches desde 99 € + IVA la noche, más gasóleo (unos 115 € para 900 km) y campings. La tarifa incluye 100 km por noche, es decir, 400 km. Con el plan de 200 km por noche (20 € + IVA por noche) tienes 800 km, y los unos 100 km que faltan se pagan a 0,30 €/km: unos 30 €.",
        en: "Budget: 4 nights from 99 € + VAT a night, plus diesel (about 115 € for 900 km) and campsites. The rate includes 100 km a night, so 400 km. With the 200 km a night plan (20 € + VAT a night) you get 800 km, and the remaining 100 km or so cost 0.30 €/km, about 30 €.",
        de: "Budget: 4 Nächte ab 99 € + MwSt. pro Nacht, dazu Diesel (rund 115 € für 900 km) und Campingplätze. Im Preis sind 100 km pro Nacht enthalten, also 400 km. Mit dem Paket 200 km pro Nacht (20 € + MwSt. pro Nacht) hast du 800 km, die restlichen rund 100 km kosten 0,30 €/km, zusammen etwa 30 €.",
        it: "Budget: 4 notti da 99 € + IVA a notte, più gasolio (circa 115 € per 900 km) e campeggi. La tariffa include 100 km a notte, cioè 400 km. Con il piano da 200 km a notte (20 € + IVA a notte) hai 800 km, e i circa 100 km che mancano costano 0,30 €/km, circa 30 € in tutto.",
        nl: "Budget: 4 nachten vanaf 99 € + btw per nacht, plus diesel (ongeveer 115 € voor 900 km) en campings. Het tarief bevat 100 km per nacht, dus 400 km. Met het pakket van 200 km per nacht (20 € + btw per nacht) heb je 800 km, en de ongeveer 100 km die overblijven kosten 0,30 €/km, samen ongeveer 30 €.",
        ru: "Бюджет: 4 ночи от 99 € + НДС за ночь, плюс дизель (около 115 € на 900 км) и кемпинги. В тариф входит 100 км за ночь, то есть 400 км. С опцией 200 км за ночь (20 € + НДС за ночь) получается 800 км, а недостающие примерно 100 км оплачиваются по 0,30 €/км, это около 30 €.",
        uk: "Бюджет: 4 ночі від 99 € + ПДВ за ніч, плюс дизель (близько 115 € на 900 км) і кемпінги. У тариф входить 100 км за ніч, тобто 400 км. З опцією 200 км за ніч (20 € + ПДВ за ніч) виходить 800 км, а решту приблизно 100 км оплачують по 0,30 €/км, це близько 30 €.",
      },
    },
    {
      tip: {
        es: "Aparcamientos: los subterráneos de Madrid y Toledo no admiten 3,30 m de altura. No cuentes con aparcar la autocaravana en el centro de ninguna de las dos ciudades.",
        en: "Parking: underground car parks in Madrid and Toledo do not take a height of 3.30 m. Do not count on parking the campervan in the centre of either city.",
        de: "Parken: Die Tiefgaragen in Madrid und Toledo sind für 3,30 m Höhe nicht geeignet. Rechne nicht damit, das Wohnmobil im Zentrum einer der beiden Städte abzustellen.",
        it: "Parcheggi: quelli sotterranei di Madrid e Toledo non accettano 3,30 m di altezza. Non contare di parcheggiare il camper nel centro di nessuna delle due città.",
        nl: "Parkeren: de ondergrondse garages in Madrid en Toledo zijn niet geschikt voor 3,30 m hoogte. Reken er niet op dat je de camper in het centrum van een van beide steden kunt parkeren.",
        ru: "Парковки: подземные парковки Мадрида и Толедо не пускают машины высотой 3,30 м. Не рассчитывайте поставить автодом в центре ни одного из этих городов.",
        uk: "Парковки: підземні парковки Мадрида й Толедо не пускають машини заввишки 3,30 м. Не розраховуйте поставити автодом у центрі жодного з цих міст.",
      },
    },
    {
      tip: {
        es: "Agua y vaciado: ni Cuenca ni Madrid tienen área pública con servicios. Llena el depósito de 100 litros en Valencia y vacía en el Camping Osuna o en el Camping El Greco.",
        en: "Water and waste: neither Cuenca nor Madrid has a public service area. Fill the 100-litre tank in Valencia and empty at Camping Osuna or Camping El Greco.",
        de: "Wasser und Entsorgung: Weder Cuenca noch Madrid haben einen öffentlichen Ver- und Entsorgungsplatz. Füll den 100-Liter-Tank in Valencia und entsorge auf dem Camping Osuna oder dem Camping El Greco.",
        it: "Acqua e scarico: né Cuenca né Madrid hanno un'area pubblica con servizi. Riempi il serbatoio da 100 litri a Valencia e scarica al Camping Osuna o al Camping El Greco.",
        nl: "Water en lozen: Cuenca en Madrid hebben geen openbare serviceplek. Vul de tank van 100 liter in Valencia en loos op Camping Osuna of Camping El Greco.",
        ru: "Вода и слив: ни в Куэнке, ни в Мадриде нет муниципальных площадок с сервисом. Залейте 100-литровый бак в Валенсии, сливайте в кемпингах Osuna или El Greco.",
        uk: "Вода та злив: ні в Куенці, ні в Мадриді немає муніципальних майданчиків із сервісом. Залийте 100-літровий бак у Валенсії, зливайте в кемпінгах Osuna або El Greco.",
      },
    },
    {
      tip: {
        es: "Invierno: de diciembre a febrero hiela por la noche en Cuenca y en la meseta. La calefacción de gas funciona sin conectarte a la corriente; lleva ropa de abrigo para los miradores.",
        en: "Winter: from December to February it freezes at night in Cuenca and on the plateau. The gas heating works without a hook-up; bring warm clothes for the viewpoints.",
        de: "Winter: Von Dezember bis Februar friert es nachts in Cuenca und auf der Hochebene. Die Gasheizung läuft ohne Stromanschluss; nimm für die Aussichtspunkte warme Kleidung mit.",
        it: "Inverno: da dicembre a febbraio di notte gela a Cuenca e sull'altopiano. Il riscaldamento a gas funziona senza allaccio alla corrente; porta vestiti caldi per i belvedere.",
        nl: "Winter: van december tot februari vriest het 's nachts in Cuenca en op de hoogvlakte. De gaskachel werkt zonder stroomaansluiting; neem warme kleren mee voor de uitzichtpunten.",
        ru: "Зима: с декабря по февраль ночью в Куэнке и на плоскогорье заморозки. Газовое отопление работает без подключения к электричеству; на смотровые площадки берите тёплую одежду.",
        uk: "Зима: з грудня по лютий уночі в Куенці та на плоскогір'ї заморозки. Газове опалення працює без підключення до електрики; на оглядові майданчики беріть теплий одяг.",
      },
    },
    {
      tip: {
        es: "Apps: en Park4Night están todos los sitios de esta ruta, con comentarios recientes. En Cuenca y Toledo, mira los de la última semana: las normas para autocaravanas cambian.",
        en: "Apps: every place on this route is on Park4Night, with recent comments. In Cuenca and Toledo, read the ones from the last week: the motorhome rules change.",
        de: "Apps: Alle Orte dieser Route stehen auf Park4Night, mit aktuellen Kommentaren. In Cuenca und Toledo lies die der letzten Woche: Die Regeln für Wohnmobile ändern sich.",
        it: "App: su Park4Night ci sono tutti i posti di questo itinerario, con commenti recenti. A Cuenca e Toledo guarda quelli dell'ultima settimana: le regole per i camper cambiano.",
        nl: "Apps: alle plekken van deze route staan op Park4Night, met recente reacties. Kijk in Cuenca en Toledo naar die van de afgelopen week: de regels voor campers veranderen.",
        ru: "Приложения: в Park4Night есть все места маршрута со свежими отзывами. В Куэнке и Толедо смотрите отзывы за последнюю неделю: правила для автодомов меняются.",
        uk: "Застосунки: у Park4Night є всі місця маршруту зі свіжими відгуками. У Куенці й Толедо дивіться відгуки за останній тиждень: правила для автодомів змінюються.",
      },
    },
  ],

  ctaText: {
    es: "Nuestro McLouis Yearling 89G va bien en esta ruta: diésel con etiqueta C para Madrid, calefacción de gas para las noches de la meseta, cocina completa y cama fija de 190 × 150 cm.",
    en: "Our McLouis Yearling 89G suits this route: a diesel with the C label for Madrid, gas heating for nights on the plateau, a full kitchen and a fixed 190 × 150 cm bed.",
    de: "Unser McLouis Yearling 89G passt gut zu dieser Route: Diesel mit Plakette C für Madrid, Gasheizung für die Nächte auf der Hochebene, komplette Küche und ein festes Bett mit 190 × 150 cm.",
    it: "Il nostro McLouis Yearling 89G va bene per questo itinerario: diesel con bollino C per Madrid, riscaldamento a gas per le notti sull'altopiano, cucina completa e letto fisso da 190 × 150 cm.",
    nl: "Onze McLouis Yearling 89G past goed bij deze route: diesel met C-sticker voor Madrid, gaskachel voor de nachten op de hoogvlakte, volledige keuken en een vast bed van 190 × 150 cm.",
    ru: "Наш McLouis Yearling 89G подходит для этого маршрута: дизель с наклейкой C для Мадрида, газовое отопление для холодных ночей на плоскогорье, полноценная кухня и стационарная кровать 190 × 150 см.",
    uk: "Наш McLouis Yearling 89G підходить для цього маршруту: дизель із наліпкою C для Мадрида, газове опалення для холодних ночей на плоскогір'ї, повноцінна кухня і стаціонарне ліжко 190 × 150 см.",
  },

  ctaButton: {
    es: "Reservar fechas",
    en: "Book your dates",
    de: "Termine buchen",
    it: "Prenota le date",
    nl: "Data boeken",
    ru: "Забронировать даты",
    uk: "Забронювати дати",
  },
};
