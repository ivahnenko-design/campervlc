// Emails of the signing flow, sent through Resend. Guest emails come in
// es/en/ru/uk/de/it/nl (any other language falls back to English); the staff copy is in Russian.
import { ruDay, ruRange } from "./staff-text.js";
import { postToResend, siteUrl } from "./email.js";
import { vehicleLabel, vehicleOf } from "../../shared/vehicles.js";
import { vehicleView } from "./contracts.js";
import { ownerTo } from "./vehicles.js";
import { hasTranslation, translationPdfPath } from "../../shared/contract-fill-v9.js";

const FROM = "Camper Retreat VLC <info@campervlc.com>";
const REPLY_TO = "info@campervlc.com";

function esc(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const T = {
  en: {
    inviteSubject: "Your rental contract: please send your details before pickup",
    inviteBody: (c, link) =>
      `<p>Hello ${esc(c.guestName)},</p><p>Your Camper Retreat motorhome rental (${esc(c.startDate)} → ${esc(c.endDate)}) is coming up soon. Before pickup, please read and fill in the rental contract. Once filled in and signed by both parties, the contract is the legal document that entitles you to drive the vehicle.</p><p><a href="${esc(link)}">Open the contract and send my details</a></p><p>The link is personal; please do not share it. Questions: just reply to this email or WhatsApp +34 624 038 085.</p>`,
    codeSubject: (c) => `${c} is your code to sign the rental contract`,
    codeBody: (code) =>
      `<p>Your one-time code to sign the rental contract:</p><p style="font-size:26px;letter-spacing:4px"><strong>${esc(code)}</strong></p><p>It is valid for 10 minutes. If you did not request it, ignore this email.</p>`,
    signedSubject: "Your signed rental contract",
    signedBody: (c) =>
      `<p>Hello ${esc(c.guestName)},</p><p>Thank you. Your rental contract is signed and attached as a PDF. Keep it with you during the trip together with your driving licence and ID; you may be asked to show it to the police.</p><p>Camper Retreat VLC</p>`,
  },
  es: {
    inviteSubject: "Tu contrato de alquiler: envía tus datos antes de la recogida",
    inviteBody: (c, link) =>
      `<p>Hola ${esc(c.guestName)},</p><p>Tu alquiler de autocaravana con Camper Retreat (${esc(c.startDate)} → ${esc(c.endDate)}) está muy cerca. Antes de la recogida, lee y rellena el contrato de alquiler. Una vez rellenado y firmado por ambas partes, el contrato es el documento legal que te permite conducir el vehículo.</p><p><a href="${esc(link)}">Abrir el contrato y enviar mis datos</a></p><p>El enlace es personal; no lo compartas. Dudas: responde a este email o escribe por WhatsApp al +34 624 038 085.</p>`,
    codeSubject: (c) => `${c} es tu código para firmar el contrato`,
    codeBody: (code) =>
      `<p>Tu código de un solo uso para firmar el contrato de alquiler:</p><p style="font-size:26px;letter-spacing:4px"><strong>${esc(code)}</strong></p><p>Es válido durante 10 minutos. Si no lo has pedido, ignora este email.</p>`,
    signedSubject: "Tu contrato de alquiler firmado",
    signedBody: (c) =>
      `<p>Hola ${esc(c.guestName)},</p><p>Gracias. Tu contrato de alquiler está firmado y va adjunto en PDF. Llévalo contigo durante el viaje junto con tu permiso de conducir y tu documento de identidad; la policía puede pedírtelo.</p><p>Camper Retreat VLC</p>`,
  },
  ru: {
    inviteSubject: "Договор аренды: отправьте свои данные до получения автодома",
    inviteBody: (c, link) =>
      `<p>Здравствуйте, ${esc(c.guestName)}!</p><p>Ваша аренда автодома в Camper Retreat (${esc(c.startDate)} → ${esc(c.endDate)}) совсем скоро. До получения автодома прочитайте и заполните договор аренды. Заполненный и подписанный обеими сторонами договор будет являться законным документом для управления транспортным средством.</p><p><a href="${esc(link)}">Открыть договор и отправить данные</a></p><p>Ссылка личная, не передавайте её другим. Вопросы: ответьте на это письмо или напишите в WhatsApp +34 624 038 085.</p>`,
    codeSubject: (c) => `${c}: код для подписи договора аренды`,
    codeBody: (code) =>
      `<p>Одноразовый код для подписания договора аренды:</p><p style="font-size:26px;letter-spacing:4px"><strong>${esc(code)}</strong></p><p>Код действует 10 минут. Если вы его не запрашивали, проигнорируйте письмо.</p>`,
    signedSubject: "Ваш подписанный договор аренды",
    signedBody: (c) =>
      `<p>Здравствуйте, ${esc(c.guestName)}!</p><p>Спасибо. Договор аренды подписан и приложен в виде PDF. Возьмите его в поездку вместе с водительскими правами и документом, удостоверяющим личность: полиция может попросить их показать.</p><p>Camper Retreat VLC</p>`,
  },
  uk: {
    inviteSubject: "Договір оренди: надішліть свої дані до отримання автобудинку",
    inviteBody: (c, link) =>
      `<p>Вітаємо, ${esc(c.guestName)}!</p><p>Ваша оренда автобудинку в Camper Retreat (${esc(c.startDate)} → ${esc(c.endDate)}) зовсім скоро. До отримання автобудинку прочитайте й заповніть договір оренди. Заповнений і підписаний обома сторонами договір буде законним документом для керування транспортним засобом.</p><p><a href="${esc(link)}">Відкрити договір і надіслати дані</a></p><p>Посилання особисте, не передавайте його іншим. Питання: дайте відповідь на цей лист або напишіть у WhatsApp +34 624 038 085.</p>`,
    codeSubject: (c) => `${c}: код для підпису договору оренди`,
    codeBody: (code) =>
      `<p>Одноразовий код для підписання договору оренди:</p><p style="font-size:26px;letter-spacing:4px"><strong>${esc(code)}</strong></p><p>Код дійсний 10 хвилин. Якщо ви його не запитували, проігноруйте лист.</p>`,
    signedSubject: "Ваш підписаний договір оренди",
    signedBody: (c) =>
      `<p>Вітаємо, ${esc(c.guestName)}!</p><p>Дякуємо. Договір оренди підписано, він доданий у PDF. Візьміть його в подорож разом з водійським посвідченням і документом, що посвідчує особу: поліція може попросити їх показати.</p><p>Camper Retreat VLC</p>`,
  },
  de: {
    inviteSubject: "Dein Mietvertrag: bitte sende deine Daten vor der Abholung",
    inviteBody: (c, link) =>
      `<p>Hallo ${esc(c.guestName)},</p><p>Deine Wohnmobilmiete bei Camper Retreat (${esc(c.startDate)} → ${esc(c.endDate)}) steht kurz bevor. Bitte lies vor der Abholung den Mietvertrag und fülle ihn aus. Ausgefüllt und von beiden Seiten unterschrieben ist der Vertrag das rechtliche Dokument, mit dem du das Fahrzeug fahren darfst.</p><p><a href="${esc(link)}">Vertrag öffnen und Daten senden</a></p><p>Der Link ist persönlich, bitte gib ihn nicht weiter. Fragen: Antworte einfach auf diese E-Mail oder schreib per WhatsApp an +34 624 038 085.</p>`,
    codeSubject: (c) => `${c} ist dein Code zum Unterschreiben des Mietvertrags`,
    codeBody: (code) =>
      `<p>Dein Einmalcode zum Unterschreiben des Mietvertrags:</p><p style="font-size:26px;letter-spacing:4px"><strong>${esc(code)}</strong></p><p>Er gilt 10 Minuten. Wenn du ihn nicht angefordert hast, ignoriere diese E-Mail.</p>`,
    signedSubject: "Dein unterschriebener Mietvertrag",
    signedBody: (c) =>
      `<p>Hallo ${esc(c.guestName)},</p><p>Danke. Dein Mietvertrag ist unterschrieben und als PDF angehängt. Hab ihn während der Reise zusammen mit Führerschein und Ausweis dabei; die Polizei kann danach fragen.</p><p>Camper Retreat VLC</p>`,
  },
  it: {
    inviteSubject: "Il tuo contratto di noleggio: invia i tuoi dati prima del ritiro",
    inviteBody: (c, link) =>
      `<p>Ciao ${esc(c.guestName)},</p><p>Il tuo noleggio del camper con Camper Retreat (${esc(c.startDate)} → ${esc(c.endDate)}) è ormai vicino. Prima del ritiro leggi e compila il contratto di noleggio. Compilato e firmato da entrambe le parti, il contratto è il documento legale che ti consente di guidare il veicolo.</p><p><a href="${esc(link)}">Apri il contratto e invia i miei dati</a></p><p>Il link è personale, non condividerlo. Domande: rispondi a questa email o scrivici su WhatsApp al +34 624 038 085.</p>`,
    codeSubject: (c) => `${c} è il tuo codice per firmare il contratto`,
    codeBody: (code) =>
      `<p>Il tuo codice monouso per firmare il contratto di noleggio:</p><p style="font-size:26px;letter-spacing:4px"><strong>${esc(code)}</strong></p><p>Vale 10 minuti. Se non l'hai richiesto, ignora questa email.</p>`,
    signedSubject: "Il tuo contratto di noleggio firmato",
    signedBody: (c) =>
      `<p>Ciao ${esc(c.guestName)},</p><p>Grazie. Il contratto di noleggio è firmato e lo trovi in allegato in PDF. Tienilo con te durante il viaggio insieme a patente e documento d'identità; la polizia può chiederlo.</p><p>Camper Retreat VLC</p>`,
  },
  nl: {
    inviteSubject: "Je huurcontract: stuur je gegevens vóór het ophalen",
    inviteBody: (c, link) =>
      `<p>Hallo ${esc(c.guestName)},</p><p>Je camperhuur bij Camper Retreat (${esc(c.startDate)} → ${esc(c.endDate)}) komt er bijna aan. Lees en vul vóór het ophalen het huurcontract in. Ingevuld en door beide partijen ondertekend is het contract het wettelijke document waarmee je het voertuig mag besturen.</p><p><a href="${esc(link)}">Contract openen en gegevens sturen</a></p><p>De link is persoonlijk, deel hem niet. Vragen: beantwoord deze e-mail of stuur een WhatsApp naar +34 624 038 085.</p>`,
    codeSubject: (c) => `${c} is je code om het huurcontract te ondertekenen`,
    codeBody: (code) =>
      `<p>Je eenmalige code om het huurcontract te ondertekenen:</p><p style="font-size:26px;letter-spacing:4px"><strong>${esc(code)}</strong></p><p>Hij is 10 minuten geldig. Heb je hem niet aangevraagd, negeer dan deze e-mail.</p>`,
    signedSubject: "Je ondertekende huurcontract",
    signedBody: (c) =>
      `<p>Hallo ${esc(c.guestName)},</p><p>Bedankt. Je huurcontract is ondertekend en als PDF bijgevoegd. Houd het tijdens de reis bij je, samen met je rijbewijs en identiteitsbewijs; de politie kan erom vragen.</p><p>Camper Retreat VLC</p>`,
  },
  pl: {
    inviteSubject: "Twoja umowa najmu: wyślij swoje dane przed odbiorem",
    inviteBody: (c, link) =>
      `<p>Dzień dobry ${esc(c.guestName)},</p><p>Twój wynajem kampera w Camper Retreat (${esc(c.startDate)} → ${esc(c.endDate)}) zaczyna się już niedługo. Przed odbiorem przeczytaj i wypełnij umowę najmu. Wypełniona i podpisana przez obie strony umowa jest dokumentem prawnym, który pozwala Ci prowadzić pojazd.</p><p><a href="${esc(link)}">Otwórz umowę i wyślij moje dane</a></p><p>Link jest osobisty, nie udostępniaj go. Masz pytania? Odpowiedz na tego e-maila lub napisz na WhatsApp: +34 624 038 085.</p>`,
    codeSubject: (c) => `${c} to Twój kod do podpisania umowy`,
    codeBody: (code) =>
      `<p>Twój jednorazowy kod do podpisania umowy najmu:</p><p style="font-size:26px;letter-spacing:4px"><strong>${esc(code)}</strong></p><p>Jest ważny przez 10 minut. Jeśli to nie Ty prosisz o kod, zignoruj tego e-maila.</p>`,
    signedSubject: "Twoja podpisana umowa najmu",
    signedBody: (c) =>
      `<p>Dzień dobry ${esc(c.guestName)},</p><p>Dziękujemy. Twoja umowa najmu jest podpisana, przesyłamy ją w załączniku w PDF. Miej ją przy sobie w podróży razem z prawem jazdy i dokumentem tożsamości, bo policja może o nią poprosić.</p><p>Camper Retreat VLC</p>`,
  },
  fr: {
    inviteSubject: "Votre contrat de location : envoyez vos données avant la prise en charge",
    inviteBody: (c, link) =>
      `<p>Bonjour ${esc(c.guestName)},</p><p>Votre location de camping-car avec Camper Retreat (${esc(c.startDate)} → ${esc(c.endDate)}) approche. Avant la prise en charge, lisez et remplissez le contrat de location. Une fois rempli et signé par les deux parties, le contrat est le document légal qui vous permet de conduire le véhicule.</p><p><a href="${esc(link)}">Ouvrir le contrat et envoyer mes données</a></p><p>Ce lien est personnel, ne le partagez pas. Une question ? Répondez à cet email ou écrivez-nous par WhatsApp au +34 624 038 085.</p>`,
    codeSubject: (c) => `${c} est votre code pour signer le contrat`,
    codeBody: (code) =>
      `<p>Votre code à usage unique pour signer le contrat de location :</p><p style="font-size:26px;letter-spacing:4px"><strong>${esc(code)}</strong></p><p>Il est valable 10 minutes. Si vous ne l'avez pas demandé, ignorez cet email.</p>`,
    signedSubject: "Votre contrat de location signé",
    signedBody: (c) =>
      `<p>Bonjour ${esc(c.guestName)},</p><p>Merci. Votre contrat de location est signé, vous le trouverez ci-joint en PDF. Gardez-le avec vous pendant le voyage, avec votre permis de conduire et votre pièce d'identité : la police peut vous le demander.</p><p>Camper Retreat VLC</p>`,
  },
};

// ── branded layout ──────────────────────────────────────────────────────────
// Table-based, inline styles only (Gmail, Outlook, ukr.net, phones). Navy +
// amber like the site; the logo is the PNG on the site (SVG is blocked by many
// mail clients).

const NAVY = "#0D1B2A";
const AMBER = "#F4A827";
const INK = "#1F2933";
const MUTED = "#5B6573";
const LINE = "#E6E1D6";
const CREAM = "#FBF8F2";
const WHATSAPP = "+34 624 038 085";

const L = {
  en: {
    cabinet: "My booking",
    pickup: "Pickup",
    ret: "Return",
    camper: "Motorhome",
    ref: "Booking",
    questions: "Questions? Reply to this email or WhatsApp",
  },
  es: {
    cabinet: "Mi reserva",
    pickup: "Recogida",
    ret: "Devolución",
    camper: "Autocaravana",
    ref: "Reserva",
    questions: "¿Dudas? Responde a este email o escríbenos por WhatsApp",
  },
  ru: {
    cabinet: "Моя бронь",
    pickup: "Получение",
    ret: "Возврат",
    camper: "Автодом",
    ref: "Бронь",
    questions: "Вопросы? Ответьте на это письмо или напишите в WhatsApp",
  },
  uk: {
    cabinet: "Моє бронювання",
    pickup: "Отримання",
    ret: "Повернення",
    camper: "Автобудинок",
    ref: "Бронювання",
    questions: "Питання? Дайте відповідь на цей лист або напишіть у WhatsApp",
  },
  de: {
    cabinet: "Meine Buchung",
    pickup: "Abholung",
    ret: "Rückgabe",
    camper: "Wohnmobil",
    ref: "Buchung",
    questions: "Fragen? Antworte auf diese E-Mail oder schreib per WhatsApp",
  },
  it: {
    cabinet: "La mia prenotazione",
    pickup: "Ritiro",
    ret: "Riconsegna",
    camper: "Camper",
    ref: "Prenotazione",
    questions: "Domande? Rispondi a questa email o scrivici su WhatsApp",
  },
  nl: {
    cabinet: "Mijn boeking",
    pickup: "Ophalen",
    ret: "Inleveren",
    camper: "Camper",
    ref: "Boeking",
    questions: "Vragen? Beantwoord deze e-mail of stuur een WhatsApp",
  },
  pl: {
    cabinet: "Moja rezerwacja",
    pickup: "Odbiór",
    ret: "Zwrot",
    camper: "Kamper",
    ref: "Rezerwacja",
    questions: "Masz pytania? Odpowiedz na tego e-maila lub napisz do nas na WhatsApp",
  },
  fr: {
    cabinet: "Ma réservation",
    pickup: "Prise en charge",
    ret: "Restitution",
    camper: "Camping-car",
    ref: "Réservation",
    questions: "Une question ? Répondez à cet email ou écrivez-nous par WhatsApp",
  },
};

const LOCALE = {
  en: "en-GB",
  es: "es-ES",
  ru: "ru-RU",
  uk: "uk-UA",
  de: "de-DE",
  it: "it-IT",
  nl: "nl-NL",
  pl: "pl-PL",
  fr: "fr-FR",
};

export function fmtDay(iso, lang) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso))) return String(iso ?? "");
  try {
    return new Intl.DateTimeFormat(LOCALE[lang] || "en-GB", {
      weekday: "short",
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(`${iso}T12:00:00Z`));
  } catch {
    return iso;
  }
}

// Dark mode of some mail apps (iOS Mail with ukr.net, Gmail) darkens a flat amber to brown;
// a background *image* of the same colour is left alone, so the button keeps the brand amber.
const AMBER_FILL = `background-color:${AMBER};background-image:linear-gradient(${AMBER},${AMBER})`;

function button(href, label) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 8px"><tr><td align="center" bgcolor="${AMBER}" style="border-radius:999px;${AMBER_FILL}">
<a target="_blank" style="display:inline-block;padding:15px 30px;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;color:${NAVY};text-decoration:none;border-radius:999px;${AMBER_FILL}" href="${href}">${label}<span style="white-space:nowrap">&nbsp;&rarr;</span></a>
</td></tr></table>`;
}

function summaryCard(contract, lang) {
  const l = L[lang] || L.en;
  const v = vehicleView(contract);
  const row = (k, val) =>
    `<tr><td style="padding:7px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:${MUTED};width:120px;vertical-align:top">${esc(k)}</td><td style="padding:7px 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:${INK};font-weight:bold">${val}</td></tr>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 4px;background:${CREAM};border:1px solid ${LINE};border-radius:14px"><tr><td style="padding:14px 18px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${row(l.pickup, `${esc(fmtDay(contract.startDate, lang))} · ${esc(contract.pickupTime || "")}`)}
${row(l.ret, `${esc(fmtDay(contract.endDate, lang))} · ${esc(contract.returnTime || "")}`)}
${row(l.camper, esc([v.name, v.plate].filter(Boolean).join(" · ")))}
${contract.bookingRef ? row(l.ref, esc(contract.bookingRef)) : ""}
</table></td></tr></table>`;
}

/**
 * Wraps a message body in the branded shell.
 * @param {{lang: string, title: string, preheader?: string, body: string}} args
 */
export function brandedHtml({ lang, title, preheader = "", body }) {
  const l = L[lang] || L.en;
  const site = siteUrl();
  const wa = WHATSAPP.replace(/\D/g, "");
  // Paragraph styling for the plain <p> of the message texts.
  const content = body
    .replace(
      /<p>/g,
      `<p style="margin:0 0 14px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:${INK}">`,
    )
    .replace(/<a href=/g, `<a style="color:#B7791F;font-weight:bold" href=`);
  return `<!doctype html>
<html lang="${esc(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#EFEBE3">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#EFEBE3"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:#ffffff;border-radius:18px;overflow:hidden">
<tr><td bgcolor="${NAVY}" style="background:${NAVY};padding:22px 28px">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="vertical-align:middle"><a href="${site}" target="_blank"><img src="${site}/email-logo.png" width="48" height="48" alt="Camper Retreat VLC" style="display:block;border:0;border-radius:12px"></a></td>
<td style="vertical-align:middle;padding-left:14px">
<div style="font-family:Arial,Helvetica,sans-serif;font-size:19px;font-weight:bold;color:#ffffff;letter-spacing:.3px">Camper Retreat VLC</div>
<div style="font-family:Arial,Helvetica,sans-serif;font-size:12px;color:${AMBER};letter-spacing:2px;text-transform:uppercase;margin-top:3px">Rent. Retreat. Repeat.</div>
</td></tr></table>
</td></tr>
<tr><td style="height:4px;background:${AMBER};line-height:4px;font-size:0">&nbsp;</td></tr>
<tr><td style="padding:30px 28px 10px">
<h1 style="margin:0 0 18px;font-family:Georgia,'Times New Roman',serif;font-size:24px;line-height:1.25;font-weight:normal;color:${NAVY}">${esc(title)}</h1>
${content}
</td></tr>
${
  body.includes(WHATSAPP)
    ? ""
    : `<tr><td style="padding:6px 28px 26px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ${LINE}"><tr><td style="padding-top:16px;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.6;color:${MUTED}">
${esc(l.questions)}: <a href="https://wa.me/${wa}" style="color:#B7791F;font-weight:bold;text-decoration:none">${esc(WHATSAPP)}</a>
</td></tr></table>
</td></tr>`
}
<tr><td style="height:14px;line-height:14px;font-size:0">&nbsp;</td></tr>
<tr><td bgcolor="${NAVY}" style="background:${NAVY};padding:18px 28px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;color:#A9B4C2">
<a href="${site}" style="color:${AMBER};text-decoration:none;font-weight:bold">campervlc.com</a> · CAMPER RETREAT S.L. · Alicante · Valencia
</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

/** The invite: summary card under the intro, the link as a big button. */
function inviteHtml(contract, link) {
  const lang = T[contract.language] ? contract.language : "en";
  const t = T[lang];
  let body = t.inviteBody(contract, link);
  // "<p><a href=...>Open and sign</a></p>" -> summary card + button
  body = body.replace(
    /<p><a href="([^"]+)">([^<]+)<\/a><\/p>/,
    (_, href, label) => summaryCard(contract, lang) + button(href, label),
  );
  // The dates are in the card; drop the "(2026-11-27 → 2026-11-30)" from the sentence.
  body = body.replace(/\s*\([0-9-]{10} → [0-9-]{10}\)/, "");
  return brandedHtml({
    lang,
    title: t.inviteSubject,
    preheader: `${fmtDay(contract.startDate, lang)} → ${fmtDay(contract.endDate, lang)}`,
    body,
  });
}

function codeHtml(contract, code) {
  const lang = T[contract.language] ? contract.language : "en";
  const t = T[lang];
  const body = t
    .codeBody(code)
    .replace(
      /<p style="font-size:26px;letter-spacing:4px"><strong>([^<]+)<\/strong><\/p>/,
      (_, c) =>
        `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 20px"><tr><td style="background:${CREAM};border:1px dashed ${AMBER};border-radius:12px;padding:14px 26px;font-family:'Courier New',monospace;font-size:32px;font-weight:bold;letter-spacing:8px;color:${NAVY}">${c}</td></tr></table>`,
    );
  return brandedHtml({ lang, title: t.codeSubject(code), preheader: t.codeSubject(code), body });
}

export const TRANSLATED_LANGS = ["ru", "uk", "de", "it", "nl", "pl", "fr"];
const TRANSLATION_NOTE = {
  ru: "Во вложении также информационный перевод договора на русский язык. Юридическую силу имеет подписанный договор; при расхождении действует испанский текст (п. 17).",
  uk: "У вкладенні також інформаційний переклад договору українською. Юридичну силу має підписаний договір; у разі розбіжності діє іспанський текст (п. 17).",
  de: "Im Anhang findest du außerdem eine informative Übersetzung des Vertrags auf Deutsch. Rechtlich gilt der unterschriebene Vertrag; bei Abweichungen gilt der spanische Text (Ziff. 17).",
  it: "In allegato trovi anche una traduzione informativa del contratto in italiano. Fa fede il contratto firmato; in caso di discrepanza prevale il testo spagnolo (punto 17).",
  nl: "In de bijlage vind je ook een informatieve vertaling van het contract in het Nederlands. Het ondertekende contract is rechtsgeldig; bij verschillen geldt de Spaanse tekst (art. 17).",
  pl: "W załączniku jest też tłumaczenie umowy na polski, tylko do informacji. Moc prawną ma podpisana umowa; w razie rozbieżności obowiązuje tekst hiszpański (pkt 17).",
  fr: "Vous trouverez aussi en pièce jointe une traduction du contrat en français, à titre d'information. Seul le contrat signé fait foi ; en cas de divergence, le texte espagnol prévaut (art. 17).",
};
/** The informative translation PDF for the guest's language, or null (es/en: the contract is already in their language). */
async function loadTranslation(lang, version, vehicleId = null) {
  if (!TRANSLATED_LANGS.includes(lang) || !hasTranslation(version, lang)) return null;
  const res = await fetch(`${siteUrl()}${translationPdfPath(version, lang, vehicleId)}`);
  return res.ok ? new Uint8Array(await res.arrayBuffer()) : null;
}

function signedHtml(contract, link = null, withTranslation = false) {
  const lang = T[contract.language] ? contract.language : "en";
  const t = T[lang];
  const body =
    t.signedBody(contract).replace(/<p>Camper Retreat VLC<\/p>$/, "") +
    (withTranslation && TRANSLATION_NOTE[lang] ? `<p>${esc(TRANSLATION_NOTE[lang])}</p>` : "") +
    summaryCard(contract, lang) +
    (link ? button(esc(link), L[lang].cabinet) : "");
  return brandedHtml({ lang, title: t.signedSubject, preheader: t.signedSubject, body });
}

const tr = (lang) => T[lang] || T.en;
const OWNER = () => process.env.CONTRACT_OWNER_EMAIL || "camper.retreat.alicante@gmail.com";
/** The company mailbox for contracts: replies of guests arrive here. */
export const ownerContact = () => OWNER();
/** Who gets the owner emails of the contract's camper (see vehicles.js). */
const ownerOf = (contract) => ownerTo(vehicleOf(contract), OWNER());

export const signingLink = (token, lang) =>
  `${siteUrl()}/sign/${encodeURIComponent(token)}${lang ? `?lang=${encodeURIComponent(lang)}` : ""}`;

const REMINDER_PREFIX = {
  en: "Reminder: ",
  es: "Recordatorio: ",
  ru: "Напоминание: ",
  uk: "Нагадування: ",
  de: "Erinnerung: ",
  it: "Promemoria: ",
  nl: "Herinnering: ",
  pl: "Przypomnienie: ",
  fr: "Rappel : ",
};

export async function sendInviteEmail(contract, token, deps = {}) {
  const send = deps.send || postToResend;
  const t = tr(contract.language);
  const prefix = deps.reminder ? REMINDER_PREFIX[contract.language] || REMINDER_PREFIX.en : "";
  await send({
    from: FROM,
    to: contract.email,
    reply_to: REPLY_TO,
    subject: prefix + t.inviteSubject,
    html: inviteHtml(contract, signingLink(token, contract.language)),
  });
}

export async function sendCodeEmail(contract, code, deps = {}) {
  const send = deps.send || postToResend;
  const t = tr(contract.language);
  await send({
    from: FROM,
    to: contract.email,
    reply_to: REPLY_TO,
    subject: t.codeSubject(code),
    html: codeHtml(contract, code),
  });
}

export async function sendSignedEmails(contract, pdfBytes, deps = {}) {
  const send = deps.send || postToResend;
  const t = tr(contract.language);
  // Greet the guest with the name they signed with, not the one typed in the admin.
  const signedName = contract.signed?.data?.fullName;
  if (signedName) contract = { ...contract, guestName: signedName };
  const attachment = {
    filename: `contrato-alquiler-${String(contract.number || contract.id).replace(/[\/\\]/g, "-")}.pdf`,
    content: Buffer.from(pdfBytes).toString("base64"),
  };
  // Guests in another language also get the informative translation of the clauses
  // of the contract's version (public/contracts/v10/, v9/ or v8/traduccion-<lang>.pdf); the Spanish text prevails (clause 17).
  const guestFiles = [attachment];
  const translation = await (deps.loadTranslation || loadTranslation)(contract.language, contract.version, vehicleOf(contract)).catch(
    () => null,
  );
  if (translation)
    guestFiles.push({
      filename: `traduccion-informativa-${contract.language}.pdf`,
      content: Buffer.from(translation).toString("base64"),
    });
  const results = await Promise.allSettled([
    send({
      from: FROM,
      to: contract.email,
      reply_to: REPLY_TO,
      subject: t.signedSubject,
      html: signedHtml(contract, deps.link, !!translation),
      attachments: guestFiles,
    }),
    send({
      from: FROM,
      to: ownerOf(contract),
      subject: `Договор подписан: ${contract.guestName} (${ruRange({ startDate: contract.startDate, endDate: contract.endDate })})`,
      html: `<p>Договор ${esc(contract.number || contract.id)} подписан.</p><p>Гость: ${esc(contract.guestName)} (${esc(contract.email)})<br/>Откуда бронь: ${esc({ web: "сайт", yescapa: "Yescapa" }[contract.source] || "другое")}<br/>Автодом: ${esc(vehicleLabel(vehicleOf(contract)))}</p><p>PDF во вложении.</p>`,
      attachments: [attachment],
    }),
  ]);
  return results.map((r) => r.status);
}

const DOC_RU = { idFront: "документ", idBack: "оборот документа", licenseFront: "права", licenseBack: "оборот прав" };

/** Owner: the guest sent the data and the document photos; check them at pickup. */
export async function sendSubmittedEmail(contract, deps = {}) {
  const send = deps.send || postToResend;
  const name = contract.submission?.data?.fullName || contract.guestName;
  const order = `${siteUrl()}/admin/contratos?id=${encodeURIComponent(contract.id)}`;
  const unsure = (contract.submission?.unsureDocs || []).map((slot) => DOC_RU[slot]).filter(Boolean);
  await send({
    from: FROM,
    to: ownerOf(contract),
    subject: `Гость заполнил анкету: ${name} (выдача ${ruDay(contract.startDate)})`,
    html:
      `<p>${esc(name)} (${esc(contract.email)}): пришли данные и фото документов. Выдача ${esc([ruDay(contract.startDate), contract.pickupTime].filter(Boolean).join(" "))}.</p>` +
      (unsure.length ? `<p><strong>Посмотрите фото: ${esc(unsure.join(", "))}.</strong> Сайт не увидел там документа.</p>` : "") +
      `<p>При выдаче: сверьте данные с оригиналами документов, заполните акт выдачи, дайте гостю подписать договор на вашем телефоне и подпишите сами.</p>` +
      `<p><a href="${esc(`${order}&start=1`)}" style="display:inline-block;background-color:${AMBER};background-image:linear-gradient(${AMBER},${AMBER});color:#0B1424;padding:12px 20px;border-radius:999px;font-weight:600;text-decoration:none">Начать выдачу&nbsp;→</a></p>` +
      `<p><a href="${esc(order)}">Открыть заказ</a></p>`,
  });
}

const SES_WHY = {
  needs_data: "не хватает данных",
  error: "данные не приняты",
  failed: "нет связи",
};
/** Owner: the rental could not be reported to the Interior Ministry (SES.HOSPEDAJES, 24 h). */
export async function sendSesProblemEmail(contract, ses, deps = {}) {
  const send = deps.send || postToResend;
  const name = contract.signed?.data?.fullName || contract.guestName;
  const items = [...(ses.problems || []), ...(ses.errors || [])]
    .map((x) => `<li>${esc(x)}</li>`)
    .join("");
  await send({
    from: FROM,
    to: ownerOf(contract),
    subject: `МВД: ${SES_WHY[ses.status] || "данные не переданы"}. ${name} (выдача ${ruDay(contract.startDate)})`,
    html: `<p>Договор ${esc(contract.number || contract.id)}, ${esc(name)}. МВД: ${esc(SES_WHY[ses.status] || "данные не переданы")}.</p>${ses.message ? `<p>Ответ системы: ${esc(ses.message)}</p>` : ""}${items ? `<ul>${items}</ul>` : ""}<p>Срок 24 часа. Исправьте данные и отправьте снова в заказе, блок «Данные для МВД»: ${esc(siteUrl())}/admin/contratos?id=${esc(contract.id)}</p>`,
  });
}

/** Owner: pickups in the next 2 days whose contract is still unsigned. One email per camper owner. */
export async function sendUnsignedSoonEmail(rows, deps = {}) {
  const byOwner = new Map();
  for (const c of rows) {
    const to = ownerOf(c);
    // Partner campers have two recipients (an array): group by its text.
    const key = String(to);
    byOwner.set(key, { to, list: [...(byOwner.get(key)?.list || []), c] });
  }
  for (const { to, list } of byOwner.values()) await sendUnsignedSoonTo(to, list, deps);
}

async function sendUnsignedSoonTo(to, rows, deps) {
  const send = deps.send || postToResend;
  const items = rows
    .map(
      (c) =>
        `<li><strong>${esc([ruDay(c.startDate), c.pickupTime].filter(Boolean).join(" "))}</strong> · ${esc(c.guestName)} · ${esc(c.email)}${c.phone ? ` · ${esc(c.phone)}` : ""}${c.bookingRef ? ` · ${esc(c.bookingRef)}` : ""}</li>`,
    )
    .join("");
  await send({
    from: FROM,
    to,
    subject: `Договор не подписан, выдача в ближайшие 2 дня: ${rows.length}`,
    html: `<p>Эти гости скоро забирают автодом, а договор еще не подписан:</p><ul>${items}</ul><p>Отправить ссылку еще раз или скопировать ее для WhatsApp можно в админке: ${esc(siteUrl())}/admin/contratos</p>`,
  });
}

/** One hour before pickup, guest data still missing: the link to start the pickup on the phone. */
export function pickupAlertEmail(contract) {
  const link = `${siteUrl()}/admin/contratos?id=${encodeURIComponent(contract.id)}&start=1`;
  return {
    from: FROM,
    to: ownerOf(contract),
    subject: `Через час выдача: ${contract.guestName} (${contract.pickupTime || ""}), договор не заполнен`,
    html:
      `<p>Сегодня в <strong>${esc(contract.pickupTime || "")}</strong> выдача: <strong>${esc(contract.guestName)}</strong>` +
      `${contract.phone ? `, ${esc(contract.phone)}` : ""}${contract.bookingRef ? ` · бронь ${esc(contract.bookingRef)}` : ""}.</p>` +
      `<p>Гость не прислал данные сам. Оформление займет время, начните заранее:</p>` +
      `<p><a href="${esc(link)}" style="display:inline-block;background-color:${AMBER};background-image:linear-gradient(${AMBER},${AMBER});color:#0B1424;padding:12px 20px;border-radius:999px;font-weight:600;text-decoration:none">Начать оформление договора&nbsp;→</a></p>` +
      `<p style="color:#667085;font-size:13px">Если гость успеет заполнить анкету сам, это письмо не придет.</p>`,
  };
}

/** @returns Resend id of the scheduled email */
export async function schedulePickupAlert(contract, scheduledAt, deps = {}) {
  const send = deps.send || postToResend;
  const r = await send({ ...pickupAlertEmail(contract), scheduled_at: scheduledAt });
  return r?.id || null;
}

/** The guest sent the data (or the contract was cancelled): the scheduled alert is not needed. */
export async function cancelPickupAlert(contract, { fetchImpl = fetch } = {}) {
  const ids = (contract.audit || []).filter((a) => a.ev === "pickup_alert" && a.id && (a.at || 0) > Date.now()).map((a) => a.id);
  for (const id of ids) {
    const res = await fetchImpl(`https://api.resend.com/emails/${encodeURIComponent(id)}/cancel`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}` },
    }).catch(() => null);
    if (!res?.ok) console.error("pickup alert cancel failed:", id, res?.status);
  }
}
