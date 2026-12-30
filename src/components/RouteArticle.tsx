// One route as visitors see it: the page /rutas/<slug> and the preview in the admin.
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, MapPin, Lightbulb, ChevronLeft, BadgeCheck, ClipboardCheck } from "lucide-react";
import { Img } from "@/components/Img";
import { LinkedText } from "@/components/LinkedText";
import { RouteMap, hasRouteMap } from "@/components/RouteMap";
import type { Lang, RouteContent } from "@/data/routes-content";
import { hrefWithLanguage } from "@/i18n/language";
import { useDesign } from "@/lib/design";
import { RouteHero, RouteDays } from "@/components/RouteFresh";

// Anchor text of the link back to the home page: the rental query people search in each language.
const HOME_ANCHOR: Record<Lang, string> = {
  es: "Alquiler de autocaravanas en Valencia",
  en: "Campervan and motorhome hire in Valencia",
  de: "Wohnmobil mieten in Valencia",
  it: "Noleggio camper a Valencia",
  nl: "Camper huren in Valencia",
  pl: "Wynajem kamperów w Walencji",
  fr: "Location de camping-car à Valence",
  ru: "Аренда автодома в Валенсии",
  uk: "Оренда автодома у Валенсії",
};

// Routes that start in Alicante, where the Knaus is handed over: the place name, the booking
// link and the last block speak about Alicante instead of Valencia.
const FROM_ALICANTE = new Set(["provincia-alicante", "alicante-cabo-de-gata"]);
const ALICANTE_CTA: Record<Lang, { line: string; anchor: string }> = {
  es: { line: "Elige tus fechas y recoge la camper en Alicante.", anchor: "Alquiler de autocaravanas en Alicante" },
  en: { line: "Choose your dates and pick up the campervan in Alicante.", anchor: "Motorhome and campervan hire in Alicante" },
  de: { line: "Wähle deine Termine und hol den Camper in Alicante ab.", anchor: "Wohnmobil mieten in Alicante" },
  it: { line: "Scegli le date e ritira il camper ad Alicante.", anchor: "Noleggio camper ad Alicante" },
  nl: { line: "Kies je data en haal de camper op in Alicante.", anchor: "Camper huren in Alicante" },
  pl: { line: "Wybierz daty i odbierz kampera w Alicante.", anchor: "Wynajem kamperów w Alicante" },
  fr: { line: "Choisissez vos dates et prenez le camping-car à Alicante.", anchor: "Location de camping-car à Alicante" },
  ru: { line: "Выберите даты и заберите кемпер в Аликанте.", anchor: "Аренда автодома в Аликанте" },
  uk: { line: "Оберіть дати й заберіть кемпер в Аліканте.", anchor: "Оренда автодома в Аліканте" },
};

// Extra links to related pages, shown next to the home link on selected routes.
const RELATED_LINKS: Partial<Record<string, { path: string; text: Record<Lang, string> }[]>> = {
  "costa-blanca": [{
    path: "/guias/3-dias-autocaravana-valencia",
    text: {
      es: "¿Solo tienes 3 días? Mira el plan corto desde Valencia, con noches y precio.",
      en: "Only have 3 days? See the short plan from Valencia, with overnight stops and price.",
      de: "Nur 3 Tage Zeit? Sieh dir den kurzen Plan ab Valencia mit Übernachtungen und Preis an.",
      it: "Hai solo 3 giorni? Guarda il piano breve da Valencia, con soste notturne e prezzo.",
      nl: "Maar 3 dagen? Bekijk het korte plan vanuit Valencia, met slaapplekken en prijs.",
      pl: "Masz tylko 3 dni? Zobacz krótki plan z Walencji, z noclegami i ceną.",
      fr: "Vous n'avez que 3 jours ? Regardez le plan court depuis Valence, avec nuits et prix.",
      ru: "Есть только 3 дня? Посмотрите короткий план из Валенсии с ночёвками и ценой.",
      uk: "Є лише 3 дні? Подивіться короткий план з Валенсії з ночівлями та ціною.",
    },
  }, {
    path: "/guias/alquiler-autocaravanas-alicante",
    text: {
      es: "¿Vives en Alicante o quieres empezar por allí? Lee cómo alquilar una autocaravana para Alicante y la Costa Blanca.",
      en: "Do you live in Alicante or want to start your trip there? Read how to rent a motorhome for Alicante and the Costa Blanca.",
      de: "Wohnst du in Alicante oder möchtest du dort starten? Lies, wie du ein Wohnmobil für Alicante und die Costa Blanca mietest.",
      it: "Vivi ad Alicante o vuoi iniziare da lì? Leggi come noleggiare un camper per Alicante e la Costa Blanca.",
      nl: "Woon je in Alicante of wil je daar beginnen? Lees hoe je een camper huurt voor Alicante en de Costa Blanca.",
      pl: "Mieszkasz w Alicante albo chcesz tam zacząć? Przeczytaj, jak wynająć kampera w Alicante i na Costa Blanca.",
      fr: "Vous habitez Alicante ou voulez partir de là ? Lisez comment louer un camping-car pour Alicante et la Costa Blanca.",
      ru: "Живёте в Аликанте или хотите начать поездку оттуда? Прочитайте, как арендовать автодом для Аликанте и Коста-Бланки.",
      uk: "Живете в Аліканте або хочете почати подорож звідти? Прочитайте, як орендувати автобудинок для Аліканте та Коста-Бланки.",
    },
  }, {
    path: "/rutas/provincia-alicante",
    text: {
      es: "¿Sales de Alicante? Mira la ruta de 6 días por la costa y la Sierra de Mariola.",
      en: "Starting in Alicante? See the 6-day route along the coast and through the Sierra de Mariola.",
      de: "Du startest in Alicante? Sieh dir die 6-Tage-Route an der Küste und durch die Sierra de Mariola an.",
      it: "Parti da Alicante? Guarda l'itinerario di 6 giorni tra la costa e la Sierra de Mariola.",
      nl: "Start je in Alicante? Bekijk de route van 6 dagen langs de kust en door de Sierra de Mariola.",
      pl: "Ruszasz z Alicante? Zobacz 6-dniową trasę wybrzeżem i przez Sierra de Mariola.",
      fr: "Vous partez d'Alicante ? Regardez l'itinéraire de 6 jours par la côte et la Sierra de Mariola.",
      ru: "Выезжаете из Аликанте? Посмотрите маршрут на 6 дней вдоль моря и через Сьерра-де-Мариола.",
      uk: "Вирушаєте з Аліканте? Подивіться маршрут на 6 днів уздовж моря та через Сьєрра-де-Маріола.",
    },
  }, {
    path: "/rutas/valencia-interior",
    text: {
      es: "¿Prefieres montaña? Mira la ruta de 5 días por el interior de Valencia.",
      en: "Prefer the mountains? See the 5-day route through inland Valencia.",
      de: "Lieber Berge? Sieh dir die 5-Tage-Route durchs Hinterland von Valencia an.",
      it: "Preferisci la montagna? Guarda l'itinerario di 5 giorni nell'entroterra di Valencia.",
      nl: "Liever de bergen in? Bekijk de route van 5 dagen door het binnenland van Valencia.",
      pl: "Wolisz góry? Zobacz 5-dniową trasę w głąb regionu Walencji.",
      fr: "Vous préférez la montagne ? Regardez l'itinéraire de 5 jours dans l'intérieur de la province de Valence.",
      ru: "Больше нравятся горы? Посмотрите маршрут на 5 дней по внутренней Валенсии.",
      uk: "Більше подобаються гори? Подивіться маршрут на 5 днів внутрішньою Валенсією.",
    },
  }],
  "valencia-interior": [{
    path: "/rutas/costa-blanca",
    text: {
      es: "¿Prefieres mar? Mira la ruta por la Costa Blanca desde Valencia.",
      en: "Prefer the sea? See the Costa Blanca route from Valencia.",
      de: "Lieber ans Meer? Sieh dir die Route an der Costa Blanca ab Valencia an.",
      it: "Preferisci il mare? Guarda l'itinerario sulla Costa Blanca da Valencia.",
      nl: "Liever naar zee? Bekijk de route langs de Costa Blanca vanuit Valencia.",
      pl: "Wolisz morze? Zobacz trasę z Walencji wzdłuż Costa Blanca.",
      fr: "Vous préférez la mer ? Regardez l'itinéraire sur la Costa Blanca depuis Valence.",
      ru: "Больше нравится море? Посмотрите маршрут по Коста-Бланке из Валенсии.",
      uk: "Більше подобається море? Подивіться маршрут Коста-Бланкою з Валенсії.",
    },
  }, {
    path: "/guias/pernoctar-autocaravana-normas",
    text: {
      es: "Antes de salir, lee las normas para pernoctar en autocaravana en España.",
      en: "Before you leave, read the rules for overnight stays in a motorhome in Spain.",
      de: "Lies vor der Abfahrt die Regeln für das Übernachten im Wohnmobil in Spanien.",
      it: "Prima di partire, leggi le regole per pernottare in camper in Spagna.",
      nl: "Lees voor vertrek de regels voor overnachten met de camper in Spanje.",
      pl: "Przed wyjazdem przeczytaj zasady nocowania kamperem w Hiszpanii.",
      fr: "Avant de partir, lisez les règles pour passer la nuit en camping-car en Espagne.",
      ru: "Перед поездкой прочитайте правила ночёвки на автодоме в Испании.",
      uk: "Перед поїздкою прочитайте правила ночівлі на автодомі в Іспанії.",
    },
  }],
  "provincia-alicante": [{
    path: "/guias/3-dias-autocaravana-alicante",
    text: {
      es: "¿Solo tienes 3 días? Mira el plan corto desde Alicante, con noches y precio.",
      en: "Only have 3 days? See the short plan from Alicante, with overnight stops and price.",
      de: "Nur 3 Tage Zeit? Sieh dir den kurzen Plan ab Alicante mit Übernachtungen und Preis an.",
      it: "Hai solo 3 giorni? Guarda il piano breve da Alicante, con soste notturne e prezzo.",
      nl: "Maar 3 dagen? Bekijk het korte plan vanuit Alicante, met slaapplekken en prijs.",
      pl: "Masz tylko 3 dni? Zobacz krótki plan z Alicante, z noclegami i ceną.",
      fr: "Vous n'avez que 3 jours ? Regardez le plan court depuis Alicante, avec nuits et prix.",
      ru: "Есть только 3 дня? Посмотрите короткий план из Аликанте с ночёвками и ценой.",
      uk: "Є лише 3 дні? Подивіться короткий план з Аліканте з ночівлями та ціною.",
    },
  }, {
    path: "/rutas/alicante-cabo-de-gata",
    text: {
      es: "¿Sales de Alicante con más días? Mira la ruta de 8 días a Cabo de Gata por Cartagena y Águilas.",
      en: "Starting in Alicante with more days? See the 8-day route to Cabo de Gata via Cartagena and Águilas.",
      de: "Du startest in Alicante und hast mehr Tage? Sieh dir die 8-Tage-Route nach Cabo de Gata über Cartagena und Águilas an.",
      it: "Parti da Alicante e hai più giorni? Guarda l'itinerario di 8 giorni fino a Cabo de Gata passando per Cartagena e Águilas.",
      nl: "Start je in Alicante en heb je meer dagen? Bekijk de route van 8 dagen naar Cabo de Gata via Cartagena en Águilas.",
      pl: "Ruszasz z Alicante i masz więcej dni? Zobacz 8-dniową trasę do Cabo de Gata przez Kartagenę i Águilas.",
      fr: "Vous partez d'Alicante avec plus de jours ? Regardez l'itinéraire de 8 jours vers Cabo de Gata par Carthagène et Águilas.",
      ru: "Выезжаете из Аликанте и есть больше дней? Посмотрите маршрут на 8 дней до Кабо-де-Гата через Картахену и Агилас.",
      uk: "Вирушаєте з Аліканте й маєте більше днів? Подивіться маршрут на 8 днів до Кабо-де-Гата через Картахену й Агілас.",
    },
  }],
  "alicante-cabo-de-gata": [{
    path: "/rutas/provincia-alicante",
    text: {
      es: "¿Tienes menos días? Mira la ruta de 6 días por la provincia de Alicante.",
      en: "Fewer days? See the 6-day route around Alicante province.",
      de: "Weniger Tage? Sieh dir die 6-Tage-Route durch die Provinz Alicante an.",
      it: "Hai meno giorni? Guarda l'itinerario di 6 giorni nella provincia di Alicante.",
      nl: "Minder dagen? Bekijk de route van 6 dagen door de provincie Alicante.",
      pl: "Masz mniej dni? Zobacz 6-dniową trasę po prowincji Alicante.",
      fr: "Vous avez moins de jours ? Regardez l'itinéraire de 6 jours dans la province d'Alicante.",
      ru: "Меньше дней? Посмотрите маршрут на 6 дней по провинции Аликанте.",
      uk: "Менше днів? Подивіться маршрут на 6 днів провінцією Аліканте.",
    },
  }, {
    path: "/guias/pernoctar-autocaravana-normas",
    text: {
      es: "Antes de salir, lee las normas para pernoctar en autocaravana en España.",
      en: "Before you leave, read the rules for overnight stays in a motorhome in Spain.",
      de: "Lies vor der Abfahrt die Regeln für das Übernachten im Wohnmobil in Spanien.",
      it: "Prima di partire, leggi le regole per pernottare in camper in Spagna.",
      nl: "Lees voor vertrek de regels voor overnachten met de camper in Spanje.",
      pl: "Przed wyjazdem przeczytaj zasady nocowania kamperem w Hiszpanii.",
      fr: "Avant de partir, lisez les règles pour passer la nuit en camping-car en Espagne.",
      ru: "Перед поездкой прочитайте правила ночёвки на автодоме в Испании.",
      uk: "Перед поїздкою прочитайте правила ночівлі на автодомі в Іспанії.",
    },
  }],
  andalucia: [{
    path: "/rutas/alicante-cabo-de-gata",
    text: {
      es: "¿Solo te interesa Cabo de Gata y la costa de Murcia? Hay una ruta de 8 días desde Alicante.",
      en: "Only interested in Cabo de Gata and the Murcia coast? There is an 8-day route from Alicante.",
      de: "Dich interessieren nur Cabo de Gata und die Küste von Murcia? Es gibt eine 8-Tage-Route ab Alicante.",
      it: "Ti interessano solo Cabo de Gata e la costa di Murcia? C'è un itinerario di 8 giorni da Alicante.",
      nl: "Alleen interesse in Cabo de Gata en de kust van Murcia? Er is een route van 8 dagen vanuit Alicante.",
      pl: "Interesuje Cię tylko Cabo de Gata i wybrzeże Murcji? Mamy 8-dniową trasę z Alicante.",
      fr: "Seuls Cabo de Gata et la côte de Murcie vous intéressent ? Il existe un itinéraire de 8 jours depuis Alicante.",
      ru: "Интересны только Кабо-де-Гата и побережье Мурсии? Есть маршрут на 8 дней из Аликанте.",
      uk: "Цікавлять лише Кабо-де-Гата й узбережжя Мурсії? Є маршрут на 8 днів з Аліканте.",
    },
  }],
};

// Headings of the "check before you go" block and the questions block (only routes that have them).
const CHECK_BEFORE_TITLE: Record<Lang, string> = {
  es: "Qué comprobar antes de salir",
  en: "What to check before you go",
  de: "Was du vor der Abfahrt prüfen solltest",
  it: "Cosa controllare prima di partire",
  nl: "Wat je voor vertrek moet controleren",
  pl: "Co sprawdzić przed wyjazdem",
  fr: "À vérifier avant de partir",
  ru: "Что проверить перед поездкой",
  uk: "Що перевірити перед поїздкою",
};
const FAQ_TITLE: Record<Lang, string> = {
  es: "Preguntas frecuentes",
  en: "Frequently asked questions",
  de: "Häufige Fragen",
  it: "Domande frequenti",
  nl: "Veelgestelde vragen",
  pl: "Częste pytania",
  fr: "Questions fréquentes",
  ru: "Частые вопросы",
  uk: "Часті запитання",
};

export function RouteArticle({
  route,
  lang,
  byline,
  afterDays,
  children,
}: {
  route: RouteContent;
  lang: Lang;
  byline: string;
  /** A block between the days and the tips. */
  afterDays?: ReactNode;
  /** Links under the article. */
  children?: ReactNode;
}) {
  const t = <T extends Record<Lang, string>>(field: T): string =>
    field[lang] ?? field.es;
  const alicante = FROM_ALICANTE.has(route.slug) ? (ALICANTE_CTA[lang] ?? ALICANTE_CTA.es) : null;
  const design = useDesign();
  const fresh = design !== "actual";
  // The new designs keep the reading column narrow and the map after the days.
  const column = fresh ? "mx-auto max-w-3xl" : "";
  const map = <RouteMap slug={route.slug} lang={lang} />;

  return (
    <>
      {fresh && <RouteHero route={route} lang={lang} byline={byline} />}
      {/* Hero */}
      {!fresh && (
      <section className="relative pt-32 pb-20 sm:pt-40 sm:pb-28 border-b border-border/40">
        <div className="mx-auto w-full px-4 sm:px-6 lg:w-[90%] lg:px-0">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary transition-colors mb-8"
          >
            <ChevronLeft className="h-4 w-4" />
            {lang === "ru" ? "На главную" : lang === "uk" ? "На головну" : lang === "de" ? "Startseite" : lang === "it" ? "Homepage" : lang === "nl" ? "Terug" : lang === "pl" ? "Strona główna" : lang === "fr" ? "Accueil" : lang === "en" ? "Home" : "Inicio"}
          </Link>

          <div className="flex items-center gap-2 text-sm text-primary/80 mb-4">
            <MapPin className="h-4 w-4" />
            <span>{alicante ? "Alicante, España" : "Valencia, España"}</span>
          </div>

          <h1 className="font-display text-3xl sm:text-5xl lg:text-6xl text-foreground leading-tight text-balance">
            {t(route.heroTitle)}
          </h1>
          <p className="mt-5 text-lg text-muted-foreground">{t(route.heroSubtitle)}</p>

          <p className="mt-5 flex items-start gap-1.5 text-xs text-muted-foreground">
            <BadgeCheck className="h-3.5 w-3.5 shrink-0 mt-px text-primary/60" aria-hidden="true" />
            <span>{byline}</span>
          </p>
        </div>
      </section>
      )}

      {/* Hero photo */}
      {fresh ? null : route.heroImage ? (
        <div className="relative w-full aspect-[16/6] overflow-hidden border-b border-border/40">
          <Img
            src={route.heroImage}
            // Phones: a 3x screen takes the 960px copy, not the 1600px one.
            sizes="(min-width: 640px) 100vw, 300px"
            alt={t(route.heroTitle)}
            width={1920}
            height={720}
            loading="eager"
            fetchPriority="high"
            className="w-full h-full object-cover"
          />
          {route.heroImageCredit && <PhotoCredit text={route.heroImageCredit} href={route.heroImageCreditUrl} overlay />}
        </div>
      ) : hasRouteMap(route.slug) ? null : (
        <div
          className="route-photo-placeholder w-full aspect-[16/6] bg-surface border-b border-border/40 flex items-center justify-center text-muted-foreground/30 text-sm"
          data-photo={route.heroPhotoSlot ?? `hero-${route.slug}`}
        >
          [ foto principal ]
        </div>
      )}

      <main className={fresh ? "mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-16 lg:px-8" : "mx-auto w-full px-4 sm:px-6 lg:w-[90%] lg:px-0 py-16 sm:py-24"}>

        {/* Intro */}
        <p className={`text-base sm:text-lg text-muted-foreground leading-relaxed ${fresh ? "mb-12" : "mb-16"} max-w-3xl ${column}`}>
          <LinkedText text={t(route.intro)} lang={lang} />
        </p>

        {/* Interactive map: route line, stops, motorhome areas, water and waste points */}
        {!fresh && map}
        {fresh && <RouteDays route={route} lang={lang} line={design === "carretera"} />}
        {fresh && <div className="dark-island mt-14 overflow-hidden rounded-xl bg-background text-foreground [&>section]:mb-0 [&>section]:p-4 sm:[&>section]:p-6">{map}</div>}

        {/* Day-by-day */}
        {!fresh && <div className="space-y-20">
          {route.days.map((day, i) => (
            <section key={i}>
              <h2 className="font-display text-2xl sm:text-3xl text-foreground mb-4">
                {t(day.title)}
              </h2>
              <p className="text-muted-foreground leading-relaxed mb-6"><LinkedText text={t(day.text)} lang={lang} /></p>
              {day.image ? (
                <figure>
                  <div className="w-full aspect-[16/7] overflow-hidden rounded-2xl border border-border/60">
                    <Img
                      src={day.image}
                      sizes="(min-width: 896px) 832px, 100vw"
                      alt={day.altText ? t(day.altText) : t(day.title)}
                      width={1200}
                      height={525}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  {day.imageCredit && <PhotoCredit text={day.imageCredit} href={day.imageCreditUrl} />}
                </figure>
              ) : hasRouteMap(route.slug) ? null : (
                <div
                  className="route-photo-placeholder w-full aspect-[16/7] rounded-2xl bg-surface border border-border/60 flex items-center justify-center text-muted-foreground/30 text-sm"
                  data-photo={day.photoSlot}
                >
                  [ foto: {day.photoSlot} ]
                </div>
              )}
            </section>
          ))}
        </div>}

        {/* The place badges are drawn for a dark page, like the map above. */}
        {fresh && afterDays ? (
          <div className="dark-island mt-14 rounded-xl bg-background p-4 text-foreground sm:p-6 [&>section]:mt-0">
            {afterDays}
          </div>
        ) : (
          afterDays
        )}

        <div className={column}>
        {/* Tips */}
        {route.tips.length > 0 && (
          <section className="mt-20">
            <h2 className="font-display text-2xl sm:text-3xl text-foreground mb-6 flex items-center gap-2">
              <Lightbulb className="h-6 w-6 text-primary" />
              {lang === "ru" ? "Практические советы" : lang === "uk" ? "Практичні поради" : lang === "de" ? "Praktische Tipps" : lang === "it" ? "Consigli pratici" : lang === "nl" ? "Praktische tips" : lang === "pl" ? "Praktyczne porady" : lang === "fr" ? "Conseils pratiques" : lang === "en" ? "Practical tips" : "Consejos prácticos"}
            </h2>
            <ul className="space-y-3">
              {route.tips.map((item, i) => (
                <li key={i} className="flex items-start gap-3 rounded-xl border border-border/60 bg-surface p-4 text-sm text-muted-foreground">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                    {i + 1}
                  </span>
                  <span><LinkedText text={t(item.tip)} lang={lang} /></span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* What to check before leaving (bookings, opening hours, overnight bans) */}
        {route.checkBefore && (
          <section className="mt-20">
            <h2 className="font-display text-2xl sm:text-3xl text-foreground mb-6 flex items-center gap-2">
              <ClipboardCheck className="h-6 w-6 text-primary" />
              {CHECK_BEFORE_TITLE[lang] ?? CHECK_BEFORE_TITLE.es}
            </h2>
            <p className="rounded-xl border border-border/60 bg-surface p-4 text-sm text-muted-foreground leading-relaxed">
              <LinkedText text={t(route.checkBefore)} lang={lang} />
            </p>
          </section>
        )}

        {/* Frequently asked questions. Plain HTML, no JS: every answer is in the page source.
            The same questions go into the FAQPage JSON-LD (routeHead in src/lib/content.functions.ts). */}
        {route.faq && route.faq.length > 0 && (
          <section className="mt-20">
            <h2 className="font-display text-2xl sm:text-3xl text-foreground mb-6">
              {FAQ_TITLE[lang] ?? FAQ_TITLE.es}
            </h2>
            <div className="divide-y divide-border/50 rounded-2xl border border-border/60 bg-surface">
              {route.faq.map((item, i) => (
                <div key={i} className="px-5 py-4">
                  <h3 className="font-display text-base sm:text-lg text-foreground">{t(item.q)}</h3>
                  <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                    <LinkedText text={t(item.a)} lang={lang} />
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        </div>

        {/* CTA */}
        <div className="mt-20 rounded-2xl border border-primary/30 bg-gradient-to-br from-primary/5 via-surface to-coral/5 p-8 sm:p-12 text-center">
          <h2 className="font-display text-2xl sm:text-3xl text-foreground mb-3">
            {lang === "ru" ? "Готовы к путешествию?" : lang === "uk" ? "Готові до подорожі?" : lang === "de" ? "Bereit für die Reise?" : lang === "it" ? "Pronti per il viaggio?" : lang === "nl" ? "Klaar voor de reis?" : lang === "pl" ? "Gotowi do drogi?" : lang === "fr" ? "Prêts à partir ?" : lang === "en" ? "Ready for your trip?" : "¿Listo para el viaje?"}
          </h2>
          <p className="text-muted-foreground mb-4 max-w-lg mx-auto">
            {alicante ? alicante.line : lang === "ru" ? "Забронируйте свои даты в Валенсии и отправляйтесь в путь." : lang === "uk" ? "Забронюйте свої дати у Валенсії та вирушайте в дорогу." : lang === "de" ? "Buche dein Wohnmobil in Valencia und mach dich auf den Weg." : lang === "it" ? "Prenota il tuo camper a Valencia e mettiti in viaggio." : lang === "nl" ? "Boek je camper in Valencia en ga op pad." : lang === "pl" ? "Zarezerwuj kampera w Walencji i ruszaj w drogę." : lang === "fr" ? "Réservez votre camping-car à Valence et prenez la route." : lang === "en" ? "Book your campervan in Valencia and hit the road." : "Alquiler autocaravana Valencia — reserva tu autocaravana y ponte en ruta."}
          </p>
          <p className="text-muted-foreground mb-8 max-w-xl mx-auto text-sm">
            {t(route.ctaText)}
          </p>
          <p className="mb-8 text-sm">
            <a href={hrefWithLanguage(alicante ? "/guias/alquiler-autocaravanas-alicante" : "/", lang)} className="text-primary underline underline-offset-4 hover:brightness-110">
              {alicante ? alicante.anchor : (HOME_ANCHOR[lang] ?? HOME_ANCHOR.es)}
            </a>
          </p>
          {(RELATED_LINKS[route.slug] ?? []).map((link) => (
            <p key={link.path} className="mb-8 text-sm">
              <a
                href={hrefWithLanguage(link.path, lang)}
                className="text-primary underline underline-offset-4 hover:brightness-110"
              >
                {link.text[lang] ?? link.text.es}
              </a>
            </p>
          ))}
          <a
            href={hrefWithLanguage(alicante ? "/?city=alicante#booking" : "/?city=valencia#booking", lang)}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground glow-amber hover:brightness-110 transition"
          >
            {t(route.ctaButton)} <ArrowRight className="h-4 w-4" />
          </a>
        </div>

        {children}
      </main>
    </>
  );
}

/** Attribution line for CC BY / BY-SA photos. */
export function PhotoCredit({ text, href, overlay }: { text: string; href?: string; overlay?: boolean }) {
  const cls = overlay
    ? "absolute bottom-2 right-3 rounded bg-background/70 px-2 py-0.5 text-[11px] text-foreground/80 backdrop-blur"
    : "mt-2 text-right text-[11px] text-muted-foreground";
  const label = `Foto: ${text}`;
  return href ? (
    <figcaption className={cls}>
      <a href={href} target="_blank" rel="noopener noreferrer license" className="hover:text-primary">{label}</a>
    </figcaption>
  ) : (
    <figcaption className={cls}>{label}</figcaption>
  );
}
