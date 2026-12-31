// What the guest reads on the Stripe payment page, in the language chosen on the
// site. One place for the three payments: booking, date change, balance by link.

const T = {
  es: {
    deposit: "señal (50 %)",
    full: "pago completo",
    change: "cambio de la reserva",
    balance: "importe pendiente de la reserva",
    nights: "Noches",
    due: "Pendiente en la recogida",
    nothingDue: "Al recoger no queda nada por pagar",
    difference: "Diferencia respecto a lo ya pagado",
    cardSaved:
      "Guardamos tu tarjeta para cobrar después del alquiler los daños, suplementos, multas y demás importes que debas según el apdo. 5.6 de las condiciones. Antes de cada cargo recibirás un email con la justificación.",
  },
  en: {
    deposit: "deposit (50%)",
    full: "full payment",
    change: "booking change",
    balance: "balance of booking",
    nights: "Nights",
    due: "Balance due on pickup",
    nothingDue: "Nothing left to pay at pickup",
    difference: "Difference to the amount already paid",
    cardSaved:
      "We save your card to charge, after the rental, any damage, surcharges, fines and other amounts you owe under section 5.6 of the rental conditions. Before each charge you get an email with proof.",
  },
  de: {
    deposit: "Anzahlung (50 %)",
    full: "Gesamtzahlung",
    change: "Änderung der Buchung",
    balance: "Restbetrag der Buchung",
    nights: "Nächte",
    due: "Restbetrag bei Abholung",
    nothingDue: "Bei der Abholung ist nichts mehr offen",
    difference: "Differenz zum bereits gezahlten Betrag",
    cardSaved:
      "Wir speichern deine Karte, um nach der Miete Beträge für Schäden, Zuschläge, Bußgelder und Sonstiges abzubuchen, die du nach Ziffer 5.6 der Mietbedingungen schuldest. Vor jeder Abbuchung bekommst du eine E-Mail mit den Nachweisen.",
  },
  it: {
    deposit: "acconto (50%)",
    full: "pagamento completo",
    change: "modifica della prenotazione",
    balance: "saldo della prenotazione",
    nights: "Notti",
    due: "Saldo al ritiro",
    nothingDue: "Al ritiro non resta nulla da pagare",
    difference: "Differenza rispetto a quanto già pagato",
    cardSaved:
      "Salviamo la tua carta per addebitare, dopo il noleggio, i danni, i supplementi, le multe e gli altri importi a tuo carico secondo il punto 5.6 delle condizioni. Prima di ogni addebito ricevi un'email con la giustificazione dell'importo.",
  },
  nl: {
    deposit: "aanbetaling (50%)",
    full: "volledige betaling",
    change: "wijziging van boeking",
    balance: "restbedrag van boeking",
    nights: "Nachten",
    due: "Restbedrag bij ophalen",
    nothingDue: "Bij het ophalen hoef je niets meer te betalen",
    difference: "Verschil met het al betaalde bedrag",
    cardSaved:
      "We bewaren je kaart om na de huur bedragen af te schrijven voor schade, toeslagen, boetes en andere kosten die je volgens artikel 5.6 van de voorwaarden moet betalen. Voor elke afschrijving krijg je een e-mail met de onderbouwing.",
  },
  pl: {
    deposit: "przedpłata (50 %)",
    full: "płatność całości",
    change: "zmiana rezerwacji",
    balance: "pozostała kwota za rezerwację",
    nights: "Liczba nocy",
    due: "Do zapłaty przy odbiorze",
    nothingDue: "Przy odbiorze nie trzeba już nic płacić",
    difference: "Różnica względem już zapłaconej kwoty",
    cardSaved:
      "Zapisujemy Twoją kartę, aby po zakończeniu najmu pobrać należne kwoty za szkody, dopłaty, mandaty i inne opłaty zgodnie z pkt 5.6 warunków. Przed każdym obciążeniem otrzymasz e-mail z uzasadnieniem kwoty.",
  },
  fr: {
    deposit: "acompte (50 %)",
    full: "paiement complet",
    change: "modification de la réservation",
    balance: "solde de la réservation",
    nights: "Nuits",
    due: "À payer à la prise en charge",
    nothingDue: "Il ne reste rien à payer à la prise en charge",
    difference: "Différence par rapport au montant déjà payé",
    cardSaved:
      "Nous enregistrons votre carte pour débiter, après la location, les montants dus pour dommages, suppléments, amendes et autres frais selon l'article 5.6 des conditions. Avant chaque débit, vous recevez un e-mail avec les justificatifs.",
  },
  ru: {
    deposit: "задаток (50%)",
    full: "полная оплата",
    change: "изменение брони",
    balance: "остаток по брони",
    nights: "Ночей",
    due: "Остаток при получении",
    nothingDue: "При получении платить ничего не нужно",
    difference: "Разница с уже оплаченной суммой",
    cardSaved:
      "Мы сохраняем вашу карту, чтобы после аренды списать с неё суммы за ущерб, доплаты, штрафы и другие расходы, которые вы должны оплатить по пункту 5.6 условий. Перед каждым списанием вы получите письмо с обоснованием суммы.",
  },
  uk: {
    deposit: "завдаток (50%)",
    full: "повна оплата",
    change: "зміна бронювання",
    balance: "залишок за бронюванням",
    nights: "Ночей",
    due: "Залишок під час отримання",
    nothingDue: "Під час отримання платити нічого не потрібно",
    difference: "Різниця з уже сплаченою сумою",
    cardSaved:
      "Ми зберігаємо вашу картку, щоб після оренди списати з неї суми за збитки, доплати, штрафи та інші витрати, які ви маєте сплатити за пунктом 5.6 умов. Перед кожним списанням ви отримаєте лист з обґрунтуванням суми.",
  },
};

/** Unknown or missing (old bookings) = Spanish, as in the booking itself. */
export function checkoutLang(value) {
  const base = String(value || "").trim().toLowerCase().split(/[-_]/)[0];
  return Object.hasOwn(T, base) ? base : "es";
}

/** Languages Stripe Checkout does not have: the page then follows the browser. */
const NOT_IN_STRIPE = new Set(["uk"]);

/** The page in the guest's language, the price in euros only (no converted price with a fee on top). */
export function checkoutPage(language) {
  const lang = checkoutLang(language);
  return { locale: NOT_IN_STRIPE.has(lang) ? "auto" : lang, adaptive_pricing: { enabled: false } };
}

/** Under the pay button of a new booking: the card is kept for the later charges of clause 5.6. */
export function cardSavedNote(language) {
  return T[checkoutLang(language)].cardSaved;
}

function day(iso, lang) {
  const at = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(at.getTime())) return String(iso);
  return new Intl.DateTimeFormat(lang === "en" ? "en-GB" : lang, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(at);
}

const period = (b, lang) =>
  `${[day(b.startDate, lang), b.pickupTime].filter(Boolean).join(" ")} → ${[day(b.endDate, lang), b.returnTime].filter(Boolean).join(" ")}`;

/** New booking. `camper` = "McLouis Yearling 89G (Valencia)", or empty with one camper. */
export function bookingProduct(language, { full, nights, remaining, camper, ...dates }) {
  const lang = checkoutLang(language);
  const t = T[lang];
  return {
    name: `Camper Retreat VLC: ${full ? t.full : t.deposit}`,
    description: [
      period(dates, lang),
      `${t.nights}: ${nights}`,
      full ? t.nothingDue : `${t.due}: ${remaining} €`,
      camper,
    ].filter(Boolean).join(" · "),
  };
}

export function changeProduct(language, bookingRef, { nights, ...dates }) {
  const lang = checkoutLang(language);
  const t = T[lang];
  return {
    name: `Camper Retreat VLC: ${t.change} ${bookingRef}`,
    description: `${period(dates, lang)} · ${t.nights}: ${nights} · ${t.difference}`,
  };
}

export function balanceProduct(language, booking) {
  const lang = checkoutLang(language);
  return {
    name: `Camper Retreat VLC: ${T[lang].balance} ${booking.bookingRef}`,
    description: period({ startDate: booking.startDate, endDate: booking.endDate }, lang),
  };
}
