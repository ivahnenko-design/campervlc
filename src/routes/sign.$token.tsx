import { PhoneField } from "@/components/PhoneField";
import { townsFor } from "../../shared/ine-lookup.js";
import { COUNTRY_KEYS, CountrySelect } from "@/components/CountrySelect";
import { isSpain } from "../../shared/spanish-licence.js";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle, Loader2 } from "lucide-react";
import { BookingCabinet, type CabinetContract } from "@/components/BookingCabinet";
import { ContractPreview } from "@/components/ContractPreview";
import { blankPieces } from "../../shared/contract-blanks";
import { previewPiecesV9, usesLayoutV9 } from "../../shared/contract-fill-v9";
import { CHECK_TEXT } from "@/components/sign-check-text";
import { HandoverSteps } from "@/components/admin/HandoverSteps";
import { readMrz } from "@/components/mrz-reader";
import { signRuleProblems } from "../../shared/sign-rules.js";
import {
  EXTRA_FIELDS,
  EXTRA_KEYS,
  hasExtraDriver,
  missingExtra,
  OPTIONAL_EXTRA,
} from "../../shared/extra-driver.js";

// Under "Additional driver": he needs the same data as the main driver.
const EXTRA_HINT: Record<string, string> = {
  en: "Only if someone else will also drive. Enter the name and we will ask for the same details as yours; bring their original documents to the pickup.",
  es: "Solo si otra persona también va a conducir. Escribe su nombre y te pediremos los mismos datos que los tuyos; trae sus documentos originales a la recogida.",
  ru: "Только если машину будет водить ещё кто-то. Впишите имя — и мы попросим те же данные, что и ваши; возьмите на получение оригиналы его документов.",
  uk: "Лише якщо машину кермуватиме ще хтось. Впишіть ім'я — і ми попросимо ті самі дані, що й ваші; візьміть на отримання оригінали його документів.",
  de: "Nur wenn noch jemand fährt. Gib den Namen ein, dann fragen wir dieselben Angaben wie bei dir ab; bring die Originaldokumente zur Abholung mit.",
  it: "Solo se guiderà anche un'altra persona. Inserisci il nome e ti chiederemo gli stessi dati dei tuoi; porta i suoi documenti originali al ritiro.",
  nl: "Alleen als iemand anders ook rijdt. Vul de naam in, dan vragen we dezelfde gegevens als die van jou; neem de originele documenten mee bij het ophalen.",
  pl: "Tylko jeśli będzie prowadzić także inna osoba. Wpisz jej imię i nazwisko, a poprosimy o te same dane co od Ciebie; na odbiór zabierz oryginały jej dokumentów.",
  fr: "Uniquement si une autre personne va aussi conduire. Écrivez son nom et nous vous demanderons les mêmes données que pour vous ; apportez ses documents originaux à la prise en charge.",
};
import { DocScanner, type ScanTexts } from "@/components/DocScanner";
import { CountryPicker } from "@/components/CountryPicker";
import { countryName, parseCountries } from "../../shared/countries-abroad";

// Trip abroad (contract clause 7.2): which countries besides Spain the guest plans to visit.
const TRIP_TEXT: Record<
  string,
  { title: string; hint: string; pt: string; label: string; none: string; no: string; yes: string }
> = {
  es: {
    no: "No, solo España",
    yes: "Sí",
    title: "¿Vas a salir de España?",
    hint: "Marca los países que piensas visitar. Sin marcar, el contrato solo autoriza España (cláusula 7.1); los países marcados los autoriza el Arrendador al firmar (7.2).",
    pt: "Portugal tiene peajes electrónicos: tendrás que acreditar que los has pagado; si no, pagarás los peajes pendientes más 50 € de gestión (cláusula 7.2).",
    label: "Países además de España",
    none: "Solo España",
  },
  en: {
    no: "No, Spain only",
    yes: "Yes",
    title: "Leaving Spain?",
    hint: "Tick the countries you plan to visit. With none ticked, the contract allows Spain only (clause 7.1); ticked countries are authorised by the Lessor on signing (7.2).",
    pt: "Portugal has electronic tolls: you will need to show they were paid; otherwise you pay the outstanding tolls plus a 50 € handling fee (clause 7.2).",
    label: "Countries besides Spain",
    none: "Spain only",
  },
  ru: {
    no: "Нет, только Испания",
    yes: "Да",
    title: "Поедете за пределы Испании?",
    hint: "Отметьте страны, которые планируете посетить. Без отметок договор разрешает только Испанию (п. 7.1); отмеченные страны арендодатель разрешает при подписании (п. 7.2).",
    pt: "В Португалии электронные платные дороги: нужно будет подтвердить, что они оплачены; иначе вы оплатите неоплаченные дороги и 50 € за оформление (п. 7.2).",
    label: "Страны кроме Испании",
    none: "Только Испания",
  },
  uk: {
    no: "Ні, лише Іспанія",
    yes: "Так",
    title: "Поїдете за межі Іспанії?",
    hint: "Позначте країни, які плануєте відвідати. Без позначок договір дозволяє лише Іспанію (п. 7.1); позначені країни орендодавець дозволяє під час підписання (п. 7.2).",
    pt: "У Португалії електронні платні дороги: треба буде підтвердити, що їх оплачено; інакше ви сплатите неоплачені дороги і 50 € за оформлення (п. 7.2).",
    label: "Країни крім Іспанії",
    none: "Лише Іспанія",
  },
  de: {
    no: "Nein, nur Spanien",
    yes: "Ja",
    title: "Fährst du ins Ausland?",
    hint: "Kreuze die Länder an, die du besuchen willst. Ohne Kreuz erlaubt der Vertrag nur Spanien (Klausel 7.1); angekreuzte Länder genehmigt der Vermieter bei der Unterschrift (7.2).",
    pt: "Portugal hat elektronische Mautstraßen: du musst die Zahlung nachweisen; sonst zahlst du die offene Maut plus 50 € Bearbeitungsgebühr (Klausel 7.2).",
    label: "Länder außer Spanien",
    none: "Nur Spanien",
  },
  it: {
    no: "No, solo Spagna",
    yes: "Sì",
    title: "Uscirai dalla Spagna?",
    hint: "Segna i paesi che pensi di visitare. Senza segni il contratto autorizza solo la Spagna (clausola 7.1); i paesi segnati li autorizza il Locatore alla firma (7.2).",
    pt: "In Portogallo i pedaggi sono elettronici: dovrai dimostrare di averli pagati; altrimenti paghi i pedaggi dovuti più 50 € di gestione (clausola 7.2).",
    label: "Paesi oltre la Spagna",
    none: "Solo Spagna",
  },
  nl: {
    no: "Nee, alleen Spanje",
    yes: "Ja",
    title: "Ga je buiten Spanje?",
    hint: "Vink de landen aan die je wilt bezoeken. Zonder vinkje staat het contract alleen Spanje toe (clausule 7.1); aangevinkte landen keurt de verhuurder goed bij ondertekening (7.2).",
    pt: "Portugal heeft elektronische tol: je moet aantonen dat die betaald is; anders betaal je de openstaande tol plus 50 € administratiekosten (clausule 7.2).",
    label: "Landen naast Spanje",
    none: "Alleen Spanje",
  },
  pl: {
    no: "Nie, tylko Hiszpania",
    yes: "Tak",
    title: "Wyjeżdżasz poza Hiszpanię?",
    hint: "Zaznacz kraje, które chcesz odwiedzić. Bez zaznaczenia umowa pozwala jeździć tylko po Hiszpanii (pkt 7.1); na zaznaczone kraje Wynajmujący zgadza się, podpisując umowę (7.2).",
    pt: "W Portugalii opłaty drogowe są elektroniczne: trzeba będzie wykazać, że są zapłacone; w przeciwnym razie zapłacisz zaległe opłaty oraz 50 € kosztów obsługi (pkt 7.2).",
    label: "Kraje poza Hiszpanią",
    none: "Tylko Hiszpania",
  },
  fr: {
    no: "Non, uniquement l'Espagne",
    yes: "Oui",
    title: "Allez-vous sortir d'Espagne ?",
    hint: "Cochez les pays que vous pensez visiter. Sans case cochée, le contrat n'autorise que l'Espagne (article 7.1) ; les pays cochés sont autorisés par le Loueur à la signature (7.2).",
    pt: "Le Portugal a des péages électroniques : vous devrez prouver que vous les avez payés ; sinon, vous paierez les péages dus plus 50 € de frais de gestion (article 7.2).",
    label: "Pays en plus de l'Espagne",
    none: "Uniquement l'Espagne",
  },
};
import { AnnexPreview, type AnnexActa } from "@/components/AnnexPreview";
import { IN_PERSON_TEXT } from "@/components/in-person-text";

export const Route = createFileRoute("/sign/$token")({
  validateSearch: (s: Record<string, unknown>): { lang?: string } => ({
    lang: typeof s.lang === "string" ? s.lang : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Sign your rental contract | Camper Retreat VLC" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: SignPage,
});

type Lang = "es" | "en" | "ru" | "uk" | "de" | "it" | "nl" | "pl" | "fr";

interface ContractView {
  id: string;
  status: "pending" | "submitted" | "verified" | "guest_signed" | "signed" | "cancelled";
  language: string;
  /** The guest link while the data can still change: what was sent. */
  submitted?: Record<string, string> | null;
  /** Kiosk link (signature in person, on the staff device). */
  kiosk?: boolean;
  data?: Record<string, string>;
  verified?: { at: number; name: string };
  acta?: AnnexActa | null;
  guestName: string;
  startDate: string;
  endDate: string;
  pickupTime: string;
  returnTime: string;
  priceTotal: number | null;
  emailHint: string;
  pdfPath: string;
  source?: string;
  bookingRef?: string;
  signedAt?: number | null;
  signerName?: string | null;
  vehicle?: CabinetContract["vehicle"];
  /** Contract version ("2026-12-v10"): which blank and layout. */
  version?: string;
  /** Staff logged in on this device (kiosk): the lessor signs right after the guest. */
  lessor?: { owner: boolean; name: string; storedSignature: boolean } | null;
  preview?: { base: string; pages: number } | null;
  readAt?: number | null;
}

const TEXT: Record<
  Lang,
  {
    title: string;
    intro: string;
    rental: string;
    pickup: string;
    ret: string;
    price: string;
    openContract: string;
    yourData: string;
    labels: Record<string, string>;
    docTypes: Record<string, string>;
    sexes: Record<"M" | "F" | "X", string>;
    sexLabel: string;
    docSupportLabel: string;
    choose: string;
    extraDriver: string;
    signHere: string;
    clear: string;
    consents: Record<string, string>;
    /** Text of the link to /condiciones inside the languageNotice consent ({link}). */
    conditionsLink: string;
    sendCode: string;
    codeSent: (hint: string) => string;
    codeLabel: string;
    sign: string;
    signing: string;
    doneTitle: string;
    doneBody: string;
    signedAlready: string;
    invalid: string;
    needSignature: string;
    fillAll: string;
    errors: Record<string, string>;
  }
> = {
  en: {
    title: "Rental contract",
    intro:
      "Please check your details, read the contract and sign it with your finger. You will get a copy by email.",
    rental: "Your rental",
    pickup: "Pickup",
    ret: "Return",
    price: "Total price (VAT incl.)",
    openContract: "Open the contract (PDF)",
    yourData: "Your details (as on your documents)",
    labels: {
      fullName: "First and last name, as on your document",
      docType: "Document",
      docNumber: "Document number",
      docExpiry: "Document expiry date",
      birthDate: "Date of birth",
      nationality: "Nationality",
      street: "Street and number",
      city: "City",
      postalCode: "Postal code",
      country: "Country",
      phone: "Phone",
      licenseNumber: "Driving licence number",
      licenseCountry: "Licence issued in (country)",
      licenseIssued: "Licence issue date",
      licenseExpiry: "Licence expiry date",
      extraDriverName: "First name and surname, as in the document",
      extraDriverDoc: "Document number",
      extraDriverLicense: "Licence number",
    },
    sexes: { M: "Male", F: "Female", X: "Other / not stated" },
    sexLabel: "Sex",
    docSupportLabel: "Support number (on the card)",
    choose: "Choose",
    docTypes: { passport: "Passport", dni: "DNI", nie: "NIE", id_card: "ID card" },
    extraDriver: "Additional driver (optional)",
    signHere: "Sign here",
    clear: "Clear",
    consents: {
      readContract: "I have read and accept the rental contract.",
      electronicSignature:
        "I agree to sign electronically; it has the same validity as a paper signature (clause 16).",
      liabilityClauses:
        "I accept that, if I or my drivers are responsible, I pay towing, the pound and recovery of the vehicle, the lawyers and legal costs, damage on ferries, and compensation for the days the camper cannot be rented while it is repaired (clauses 5.5, 5.9, 7.4 and 11.7).",
      dataProtection: "I have been informed about the processing of my personal data (clause 15).",
      languageNotice:
        "I have read the rental conditions in a language I understand ({link}) and I know that the Spanish version of the contract prevails (clause 17).",
    },
    conditionsLink: "Conditions in your language",
    sendCode: "Send me the confirmation code",
    codeSent: (h) => `We sent a 6-digit code to ${h}.`,
    codeLabel: "Confirmation code",
    sign: "Sign the contract",
    signing: "Signing...",
    doneTitle: "Contract signed",
    doneBody: "Thank you. We have emailed you a PDF copy. Keep it with you during the trip.",
    signedAlready: "This contract is already signed.",
    invalid:
      "This link is not valid or has expired. Please contact us on WhatsApp +34 624 038 085.",
    needSignature: "Please draw your signature.",
    fillAll: "Please fill in all the required fields.",
    errors: {
      code_wrong: "The code is not correct.",
      code_expired: "The code has expired. Ask for a new one.",
      too_many_attempts: "Too many attempts. Ask for a new code later.",
      code_too_soon: "Please wait a minute before asking for another code.",
      no_code: "Ask for a confirmation code first.",
      consent_required: "Please tick all the confirmations.",
      signature_invalid: "The signature is not valid. Please draw it again.",
      not_pending: "This contract cannot be signed any more.",
      conflict: "Something changed, please try again.",
      default: "Something went wrong. Please try again or contact us.",
    },
  },
  es: {
    title: "Contrato de alquiler",
    intro:
      "Revisa tus datos, lee el contrato y fírmalo con el dedo. Recibirás una copia por email.",
    rental: "Tu alquiler",
    pickup: "Recogida",
    ret: "Devolución",
    price: "Precio total (IVA incl.)",
    openContract: "Abrir el contrato (PDF)",
    yourData: "Tus datos (como en tus documentos)",
    labels: {
      fullName: "Nombre y apellidos, como en tu documento",
      docType: "Documento",
      docNumber: "Número de documento",
      docExpiry: "Caducidad del documento",
      birthDate: "Fecha de nacimiento",
      nationality: "Nacionalidad",
      street: "Calle y número",
      city: "Ciudad",
      postalCode: "Código postal",
      country: "País",
      phone: "Teléfono",
      licenseNumber: "Número de permiso de conducir",
      licenseCountry: "Permiso expedido en (país)",
      licenseIssued: "Fecha de expedición del permiso",
      licenseExpiry: "Caducidad del permiso",
      extraDriverName: "Nombre y apellidos, como en el documento",
      extraDriverDoc: "Número de documento",
      extraDriverLicense: "Número de permiso",
    },
    sexes: { M: "Hombre", F: "Mujer", X: "Otro / no consta" },
    sexLabel: "Sexo",
    docSupportLabel: "Número de soporte (en la tarjeta)",
    choose: "Elige",
    docTypes: { passport: "Pasaporte", dni: "DNI", nie: "NIE", id_card: "Documento de identidad" },
    extraDriver: "Conductor adicional (opcional)",
    signHere: "Firma aquí",
    clear: "Borrar",
    consents: {
      readContract: "He leído y acepto el contrato de alquiler.",
      electronicSignature:
        "Acepto firmar electrónicamente, con la misma validez que la firma en papel (apdo. 16).",
      liabilityClauses:
        "Acepto que, si la causa es imputable a mí o a mis conductores, pago la grúa, el depósito y la recuperación del vehículo, los abogados y gastos judiciales, los daños en ferry y la indemnización por los días en que la autocaravana no pueda alquilarse mientras se repara (apdos. 5.5, 5.9, 7.4 y 11.7).",
      dataProtection: "He sido informado del tratamiento de mis datos personales (apdo. 15).",
      languageNotice:
        "He leído las condiciones del alquiler en un idioma que comprendo ({link}) y sé que prevalece la versión en español del contrato (apdo. 17).",
    },
    conditionsLink: "Condiciones en tu idioma",
    sendCode: "Enviarme el código de confirmación",
    codeSent: (h) => `Hemos enviado un código de 6 dígitos a ${h}.`,
    codeLabel: "Código de confirmación",
    sign: "Firmar el contrato",
    signing: "Firmando...",
    doneTitle: "Contrato firmado",
    doneBody:
      "Gracias. Te hemos enviado una copia en PDF por email. Llévala contigo durante el viaje.",
    signedAlready: "Este contrato ya está firmado.",
    invalid: "El enlace no es válido o ha caducado. Escríbenos por WhatsApp al +34 624 038 085.",
    needSignature: "Dibuja tu firma.",
    fillAll: "Rellena todos los campos obligatorios.",
    errors: {
      code_wrong: "El código no es correcto.",
      code_expired: "El código ha caducado. Pide uno nuevo.",
      too_many_attempts: "Demasiados intentos. Pide un código nuevo más tarde.",
      code_too_soon: "Espera un minuto antes de pedir otro código.",
      no_code: "Pide primero un código de confirmación.",
      consent_required: "Marca todas las confirmaciones.",
      signature_invalid: "La firma no es válida. Dibújala de nuevo.",
      not_pending: "Este contrato ya no se puede firmar.",
      conflict: "Algo ha cambiado, inténtalo de nuevo.",
      default: "Ha ocurrido un error. Inténtalo de nuevo o contáctanos.",
    },
  },
  ru: {
    title: "Договор аренды",
    intro:
      "Проверьте свои данные, прочитайте договор и подпишите его пальцем. Копия придёт вам на почту.",
    rental: "Ваша аренда",
    pickup: "Получение",
    ret: "Возврат",
    price: "Общая стоимость (с НДС)",
    openContract: "Открыть договор (PDF)",
    yourData: "Ваши данные (как в документах)",
    labels: {
      fullName: "Имя и фамилия латиницей, как в документе",
      docType: "Документ",
      docNumber: "Номер документа",
      docExpiry: "Срок действия документа",
      birthDate: "Дата рождения",
      nationality: "Гражданство",
      street: "Улица и дом",
      city: "Город",
      postalCode: "Индекс",
      country: "Страна",
      phone: "Телефон",
      licenseNumber: "Номер водительских прав",
      licenseCountry: "Страна выдачи прав",
      licenseIssued: "Дата выдачи прав",
      licenseExpiry: "Срок действия прав",
      extraDriverName: "Имя и фамилия латиницей, как в документе",
      extraDriverDoc: "Номер документа",
      extraDriverLicense: "Номер прав",
    },
    sexes: { M: "Мужской", F: "Женский", X: "Другое / не указан" },
    sexLabel: "Пол",
    docSupportLabel: "Номер бланка (на карте)",
    choose: "Выберите",
    docTypes: { passport: "Паспорт", dni: "DNI", nie: "NIE", id_card: "ID-карта" },
    extraDriver: "Дополнительный водитель (если есть)",
    signHere: "Подпись",
    clear: "Очистить",
    consents: {
      readContract: "Я прочитал(а) договор аренды и принимаю его условия.",
      electronicSignature:
        "Я согласен(на) подписать электронно, подпись имеет ту же силу, что и на бумаге (п. 16).",
      liabilityClauses:
        "Я согласен(на), что если виноват(а) я или мои водители, я оплачиваю эвакуатор, штрафстоянку и возврат автодома, адвокатов и судебные расходы, повреждения на пароме и компенсацию за дни, когда автодом нельзя сдавать, пока он в ремонте (пп. 5.5, 5.9, 7.4 и 11.7).",
      dataProtection: "Я ознакомлен(а) с обработкой персональных данных (п. 15).",
      languageNotice:
        "Я прочитал(а) условия аренды на понятном мне языке ({link}) и знаю, что приоритет имеет испанская версия договора (п. 17).",
    },
    conditionsLink: "Условия на вашем языке",
    sendCode: "Отправить мне код подтверждения",
    codeSent: (h) => `Мы отправили 6-значный код на ${h}.`,
    codeLabel: "Код подтверждения",
    sign: "Подписать договор",
    signing: "Подписываем...",
    doneTitle: "Договор подписан",
    doneBody: "Спасибо. Копия в PDF отправлена на вашу почту. Возьмите её с собой в поездку.",
    signedAlready: "Этот договор уже подписан.",
    invalid: "Ссылка недействительна или устарела. Напишите нам в WhatsApp +34 624 038 085.",
    needSignature: "Нарисуйте подпись.",
    fillAll: "Заполните все обязательные поля.",
    errors: {
      code_wrong: "Неверный код.",
      code_expired: "Код устарел. Запросите новый.",
      too_many_attempts: "Слишком много попыток. Запросите новый код позже.",
      code_too_soon: "Подождите минуту перед новым запросом.",
      no_code: "Сначала запросите код подтверждения.",
      consent_required: "Отметьте все подтверждения.",
      signature_invalid: "Подпись не распознана. Нарисуйте её ещё раз.",
      not_pending: "Этот договор уже нельзя подписать.",
      conflict: "Данные изменились, попробуйте ещё раз.",
      default: "Произошла ошибка. Попробуйте ещё раз или свяжитесь с нами.",
    },
  },
  uk: {
    title: "Договір оренди",
    intro:
      "Перевірте свої дані, прочитайте договір і підпишіть його пальцем. Копія прийде вам на пошту.",
    rental: "Ваша оренда",
    pickup: "Отримання",
    ret: "Повернення",
    price: "Загальна вартість (з ПДВ)",
    openContract: "Відкрити договір (PDF)",
    yourData: "Ваші дані (як у документах)",
    labels: {
      fullName: "Ім'я та прізвище латиницею, як у документі",
      docType: "Документ",
      docNumber: "Номер документа",
      docExpiry: "Термін дії документа",
      birthDate: "Дата народження",
      nationality: "Громадянство",
      street: "Вулиця і будинок",
      city: "Місто",
      postalCode: "Індекс",
      country: "Країна",
      phone: "Телефон",
      licenseNumber: "Номер водійського посвідчення",
      licenseCountry: "Країна видачі посвідчення",
      licenseIssued: "Дата видачі посвідчення",
      licenseExpiry: "Термін дії посвідчення",
      extraDriverName: "Ім'я та прізвище латиницею, як у документі",
      extraDriverDoc: "Номер документа",
      extraDriverLicense: "Номер посвідчення",
    },
    sexes: { M: "Чоловіча", F: "Жіноча", X: "Інше / не вказано" },
    sexLabel: "Стать",
    docSupportLabel: "Номер бланка (на картці)",
    choose: "Оберіть",
    docTypes: { passport: "Паспорт", dni: "DNI", nie: "NIE", id_card: "ID-картка" },
    extraDriver: "Додатковий водій (за потреби)",
    signHere: "Підпис",
    clear: "Очистити",
    consents: {
      readContract: "Я прочитав(ла) договір оренди та приймаю його умови.",
      electronicSignature:
        "Я погоджуюсь підписати електронно, підпис має ту саму силу, що й на папері (п. 16).",
      liabilityClauses:
        "Я погоджуюсь, що якщо винен(на) я або мої водії, я оплачую евакуатор, штрафмайданчик і повернення автобудинку, адвокатів і судові витрати, пошкодження на поромі та компенсацію за дні, коли автобудинок не можна здавати, поки він у ремонті (пп. 5.5, 5.9, 7.4 і 11.7).",
      dataProtection: "Я ознайомлений(а) з обробкою персональних даних (п. 15).",
      languageNotice:
        "Я прочитав(ла) умови оренди мовою, яку розумію ({link}), і знаю, що пріоритет має іспанська версія договору (п. 17).",
    },
    conditionsLink: "Умови вашою мовою",
    sendCode: "Надіслати мені код підтвердження",
    codeSent: (h) => `Ми надіслали 6-значний код на ${h}.`,
    codeLabel: "Код підтвердження",
    sign: "Підписати договір",
    signing: "Підписуємо...",
    doneTitle: "Договір підписано",
    doneBody: "Дякуємо. Копію в PDF надіслано на вашу пошту. Візьміть її з собою в подорож.",
    signedAlready: "Цей договір уже підписано.",
    invalid: "Посилання недійсне або застаріло. Напишіть нам у WhatsApp +34 624 038 085.",
    needSignature: "Намалюйте підпис.",
    fillAll: "Заповніть усі обов'язкові поля.",
    errors: {
      code_wrong: "Невірний код.",
      code_expired: "Код застарів. Запросіть новий.",
      too_many_attempts: "Забагато спроб. Запросіть новий код пізніше.",
      code_too_soon: "Зачекайте хвилину перед новим запитом.",
      no_code: "Спочатку запросіть код підтвердження.",
      consent_required: "Позначте всі підтвердження.",
      signature_invalid: "Підпис не розпізнано. Намалюйте його ще раз.",
      not_pending: "Цей договір уже не можна підписати.",
      conflict: "Дані змінилися, спробуйте ще раз.",
      default: "Сталася помилка. Спробуйте ще раз або зв'яжіться з нами.",
    },
  },
  de: {
    title: "Mietvertrag",
    intro:
      "Bitte prüfe deine Angaben, lies den Vertrag und unterschreibe mit dem Finger. Eine Kopie bekommst du per E-Mail.",
    rental: "Deine Miete",
    pickup: "Abholung",
    ret: "Rückgabe",
    price: "Gesamtpreis (inkl. MwSt.)",
    openContract: "Vertrag öffnen (PDF)",
    yourData: "Deine Angaben (wie in deinen Dokumenten)",
    labels: {
      fullName: "Vor- und Nachname, wie im Ausweis",
      docType: "Dokument",
      docNumber: "Dokumentnummer",
      docExpiry: "Dokument gültig bis",
      birthDate: "Geburtsdatum",
      nationality: "Staatsangehörigkeit",
      street: "Straße und Hausnummer",
      city: "Ort",
      postalCode: "Postleitzahl",
      country: "Land",
      phone: "Telefon",
      licenseNumber: "Führerscheinnummer",
      licenseCountry: "Führerschein ausgestellt in (Land)",
      licenseIssued: "Führerschein ausgestellt am",
      licenseExpiry: "Führerschein gültig bis",
      extraDriverName: "Vor- und Nachname, wie im Dokument",
      extraDriverDoc: "Dokumentnummer",
      extraDriverLicense: "Führerscheinnummer",
    },
    sexes: { M: "Männlich", F: "Weiblich", X: "Divers / nicht angegeben" },
    sexLabel: "Geschlecht",
    docSupportLabel: "Kartennummer (Soporte)",
    choose: "Bitte wählen",
    docTypes: { passport: "Reisepass", dni: "DNI", nie: "NIE", id_card: "Personalausweis" },
    extraDriver: "Zusätzlicher Fahrer (optional)",
    signHere: "Hier unterschreiben",
    clear: "Löschen",
    consents: {
      readContract: "Ich habe den Mietvertrag gelesen und akzeptiere ihn.",
      electronicSignature:
        "Ich bin mit der elektronischen Unterschrift einverstanden; sie gilt wie eine Unterschrift auf Papier (Ziffer 16).",
      liabilityClauses:
        "Ich akzeptiere: Wenn ich oder meine Fahrer verantwortlich sind, zahle ich Abschleppen, Verwahrstelle und Rückholung des Fahrzeugs, Anwälte und Gerichtskosten, Schäden auf Fähren sowie die Entschädigung für die Tage, an denen das Wohnmobil wegen der Reparatur nicht vermietet werden kann (Ziffern 5.5, 5.9, 7.4 und 11.7).",
      dataProtection:
        "Ich wurde über die Verarbeitung meiner personenbezogenen Daten informiert (Ziffer 15).",
      languageNotice:
        "Ich habe die Mietbedingungen in einer Sprache gelesen, die ich verstehe ({link}), und weiß, dass die spanische Fassung des Vertrags maßgeblich ist (Ziffer 17).",
    },
    conditionsLink: "Bedingungen in deiner Sprache",
    sendCode: "Bestätigungscode senden",
    codeSent: (h) => `Wir haben einen 6-stelligen Code an ${h} gesendet.`,
    codeLabel: "Bestätigungscode",
    sign: "Vertrag unterschreiben",
    signing: "Wird unterschrieben...",
    doneTitle: "Vertrag unterschrieben",
    doneBody:
      "Danke. Wir haben dir eine PDF-Kopie per E-Mail geschickt. Hab sie während der Reise dabei.",
    signedAlready: "Dieser Vertrag ist bereits unterschrieben.",
    invalid:
      "Dieser Link ist ungültig oder abgelaufen. Schreib uns bitte per WhatsApp: +34 624 038 085.",
    needSignature: "Bitte unterschreibe im Feld.",
    fillAll: "Bitte fülle alle Pflichtfelder aus.",
    errors: {
      code_wrong: "Der Code ist nicht korrekt.",
      code_expired: "Der Code ist abgelaufen. Fordere einen neuen an.",
      too_many_attempts: "Zu viele Versuche. Fordere später einen neuen Code an.",
      code_too_soon: "Bitte warte eine Minute, bevor du einen neuen Code anforderst.",
      no_code: "Fordere zuerst einen Bestätigungscode an.",
      consent_required: "Bitte bestätige alle Punkte.",
      signature_invalid: "Die Unterschrift ist ungültig. Bitte unterschreibe noch einmal.",
      not_pending: "Dieser Vertrag kann nicht mehr unterschrieben werden.",
      conflict: "Etwas hat sich geändert, bitte versuche es erneut.",
      default: "Etwas ist schiefgelaufen. Versuche es erneut oder kontaktiere uns.",
    },
  },
  it: {
    title: "Contratto di noleggio",
    intro:
      "Controlla i tuoi dati, leggi il contratto e firmalo con il dito. Riceverai una copia via email.",
    rental: "Il tuo noleggio",
    pickup: "Ritiro",
    ret: "Riconsegna",
    price: "Prezzo totale (IVA inclusa)",
    openContract: "Apri il contratto (PDF)",
    yourData: "I tuoi dati (come nei documenti)",
    labels: {
      fullName: "Nome e cognome, come sul documento",
      docType: "Documento",
      docNumber: "Numero del documento",
      docExpiry: "Scadenza del documento",
      birthDate: "Data di nascita",
      nationality: "Nazionalità",
      street: "Via e numero civico",
      city: "Città",
      postalCode: "CAP",
      country: "Paese",
      phone: "Telefono",
      licenseNumber: "Numero della patente",
      licenseCountry: "Patente rilasciata in (paese)",
      licenseIssued: "Data di rilascio della patente",
      licenseExpiry: "Scadenza della patente",
      extraDriverName: "Nome e cognome, come nel documento",
      extraDriverDoc: "Numero del documento",
      extraDriverLicense: "Numero della patente",
    },
    sexes: { M: "Maschile", F: "Femminile", X: "Altro / non indicato" },
    sexLabel: "Sesso",
    docSupportLabel: "Numero di supporto (sulla carta)",
    choose: "Scegli",
    docTypes: { passport: "Passaporto", dni: "DNI", nie: "NIE", id_card: "Carta d'identità" },
    extraDriver: "Conducente aggiuntivo (facoltativo)",
    signHere: "Firma qui",
    clear: "Cancella",
    consents: {
      readContract: "Ho letto e accetto il contratto di noleggio.",
      electronicSignature:
        "Accetto di firmare elettronicamente; la firma ha lo stesso valore di quella su carta (clausola 16).",
      liabilityClauses:
        "Accetto che, se la responsabilità è mia o dei miei conducenti, pago carro attrezzi, deposito e recupero del veicolo, avvocati e spese legali, danni sui traghetti e l'indennizzo per i giorni in cui il camper non si può noleggiare perché in riparazione (clausole 5.5, 5.9, 7.4 e 11.7).",
      dataProtection: "Sono stato informato sul trattamento dei miei dati personali (clausola 15).",
      languageNotice:
        "Ho letto le condizioni di noleggio in una lingua che comprendo ({link}) e so che prevale la versione spagnola del contratto (clausola 17).",
    },
    conditionsLink: "Condizioni nella tua lingua",
    sendCode: "Inviami il codice di conferma",
    codeSent: (h) => `Abbiamo inviato un codice di 6 cifre a ${h}.`,
    codeLabel: "Codice di conferma",
    sign: "Firma il contratto",
    signing: "Firma in corso...",
    doneTitle: "Contratto firmato",
    doneBody:
      "Grazie. Ti abbiamo inviato una copia in PDF via email. Tienila con te durante il viaggio.",
    signedAlready: "Questo contratto è già firmato.",
    invalid: "Questo link non è valido o è scaduto. Scrivici su WhatsApp al +34 624 038 085.",
    needSignature: "Disegna la tua firma.",
    fillAll: "Compila tutti i campi obbligatori.",
    errors: {
      code_wrong: "Il codice non è corretto.",
      code_expired: "Il codice è scaduto. Richiedine uno nuovo.",
      too_many_attempts: "Troppi tentativi. Richiedi un nuovo codice più tardi.",
      code_too_soon: "Attendi un minuto prima di richiedere un altro codice.",
      no_code: "Richiedi prima un codice di conferma.",
      consent_required: "Spunta tutte le conferme.",
      signature_invalid: "La firma non è valida. Disegnala di nuovo.",
      not_pending: "Questo contratto non può più essere firmato.",
      conflict: "Qualcosa è cambiato, riprova.",
      default: "Qualcosa è andato storto. Riprova o contattaci.",
    },
  },
  nl: {
    title: "Huurcontract",
    intro:
      "Controleer je gegevens, lees het contract en onderteken met je vinger. Je krijgt een kopie per e-mail.",
    rental: "Je huur",
    pickup: "Ophalen",
    ret: "Terugbrengen",
    price: "Totaalprijs (incl. btw)",
    openContract: "Contract openen (PDF)",
    yourData: "Je gegevens (zoals op je documenten)",
    labels: {
      fullName: "Voor- en achternaam, zoals op je document",
      docType: "Document",
      docNumber: "Documentnummer",
      docExpiry: "Document geldig tot",
      birthDate: "Geboortedatum",
      nationality: "Nationaliteit",
      street: "Straat en huisnummer",
      city: "Plaats",
      postalCode: "Postcode",
      country: "Land",
      phone: "Telefoon",
      licenseNumber: "Rijbewijsnummer",
      licenseCountry: "Rijbewijs afgegeven in (land)",
      licenseIssued: "Rijbewijs afgegeven op",
      licenseExpiry: "Rijbewijs geldig tot",
      extraDriverName: "Voor- en achternaam, zoals in het document",
      extraDriverDoc: "Documentnummer",
      extraDriverLicense: "Rijbewijsnummer",
    },
    sexes: { M: "Man", F: "Vrouw", X: "Anders / niet vermeld" },
    sexLabel: "Geslacht",
    docSupportLabel: "Kaartnummer (soporte)",
    choose: "Kies",
    docTypes: { passport: "Paspoort", dni: "DNI", nie: "NIE", id_card: "Identiteitskaart" },
    extraDriver: "Extra bestuurder (optioneel)",
    signHere: "Hier ondertekenen",
    clear: "Wissen",
    consents: {
      readContract: "Ik heb het huurcontract gelezen en ga ermee akkoord.",
      electronicSignature:
        "Ik ga akkoord met elektronisch ondertekenen; dit geldt als een handtekening op papier (artikel 16).",
      liabilityClauses:
        "Ik aanvaard dat ik, als ik of mijn bestuurders verantwoordelijk zijn, betaal voor wegslepen, depot en ophalen van het voertuig, advocaten en proceskosten, schade op veerboten en de vergoeding voor de dagen dat de camper door reparatie niet verhuurd kan worden (artikelen 5.5, 5.9, 7.4 en 11.7).",
      dataProtection:
        "Ik ben geïnformeerd over de verwerking van mijn persoonsgegevens (artikel 15).",
      languageNotice:
        "Ik heb de huurvoorwaarden gelezen in een taal die ik begrijp ({link}) en ik weet dat de Spaanse versie van het contract prevaleert (artikel 17).",
    },
    conditionsLink: "Voorwaarden in jouw taal",
    sendCode: "Stuur me de bevestigingscode",
    codeSent: (h) => `We hebben een code van 6 cijfers gestuurd naar ${h}.`,
    codeLabel: "Bevestigingscode",
    sign: "Contract ondertekenen",
    signing: "Bezig met ondertekenen...",
    doneTitle: "Contract ondertekend",
    doneBody: "Bedankt. We hebben je een PDF-kopie gemaild. Houd die tijdens de reis bij je.",
    signedAlready: "Dit contract is al ondertekend.",
    invalid: "Deze link is ongeldig of verlopen. Neem contact op via WhatsApp: +34 624 038 085.",
    needSignature: "Teken je handtekening.",
    fillAll: "Vul alle verplichte velden in.",
    errors: {
      code_wrong: "De code klopt niet.",
      code_expired: "De code is verlopen. Vraag een nieuwe aan.",
      too_many_attempts: "Te veel pogingen. Vraag later een nieuwe code aan.",
      code_too_soon: "Wacht een minuut voordat je een nieuwe code aanvraagt.",
      no_code: "Vraag eerst een bevestigingscode aan.",
      consent_required: "Vink alle bevestigingen aan.",
      signature_invalid: "De handtekening is ongeldig. Teken opnieuw.",
      not_pending: "Dit contract kan niet meer ondertekend worden.",
      conflict: "Er is iets veranderd, probeer het opnieuw.",
      default: "Er ging iets mis. Probeer het opnieuw of neem contact met ons op.",
    },
  },
  pl: {
    title: "Umowa najmu",
    intro:
      "Sprawdź swoje dane, przeczytaj umowę i podpisz ją palcem. Kopię dostaniesz e-mailem.",
    rental: "Twój wynajem",
    pickup: "Odbiór",
    ret: "Zwrot",
    price: "Cena całkowita (z VAT)",
    openContract: "Otwórz umowę (PDF)",
    yourData: "Twoje dane (jak w dokumentach)",
    labels: {
      fullName: "Imię i nazwisko, jak w dokumencie",
      docType: "Dokument",
      docNumber: "Numer dokumentu",
      docExpiry: "Data ważności dokumentu",
      birthDate: "Data urodzenia",
      nationality: "Obywatelstwo",
      street: "Ulica i numer",
      city: "Miejscowość",
      postalCode: "Kod pocztowy",
      country: "Kraj",
      phone: "Telefon",
      licenseNumber: "Numer prawa jazdy",
      licenseCountry: "Prawo jazdy wydane w (kraj)",
      licenseIssued: "Data wydania prawa jazdy",
      licenseExpiry: "Data ważności prawa jazdy",
      extraDriverName: "Imię i nazwisko, jak w dokumencie",
      extraDriverDoc: "Numer dokumentu",
      extraDriverLicense: "Numer prawa jazdy",
    },
    sexes: { M: "Mężczyzna", F: "Kobieta", X: "Inna / nie podano" },
    sexLabel: "Płeć",
    docSupportLabel: "Numer karty (número de soporte, na dokumencie)",
    choose: "Wybierz",
    docTypes: { passport: "Paszport", dni: "DNI", nie: "NIE", id_card: "Dowód osobisty" },
    extraDriver: "Dodatkowy kierowca (opcjonalnie)",
    signHere: "Podpisz tutaj",
    clear: "Wyczyść",
    consents: {
      readContract: "Potwierdzam, że umowa najmu została przeze mnie przeczytana, i akceptuję ją.",
      electronicSignature:
        "Zgadzam się na podpis elektroniczny o takiej samej mocy jak podpis na papierze (pkt 16).",
      liabilityClauses:
        "Zgadzam się, że jeśli przyczyna leży po mojej stronie lub po stronie moich kierowców, płacę za holowanie, parking depozytowy i odzyskanie pojazdu, adwokatów i koszty sądowe, szkody na promie oraz odszkodowanie za dni, w których kampera nie można wynająć z powodu naprawy (pkt 5.5, 5.9, 7.4 i 11.7).",
      dataProtection: "Potwierdzam otrzymanie informacji o przetwarzaniu moich danych osobowych (pkt 15).",
      languageNotice:
        "Potwierdzam zapoznanie się z warunkami wynajmu w języku, który rozumiem ({link}), i wiem, że rozstrzygająca jest hiszpańska wersja umowy (pkt 17).",
    },
    conditionsLink: "Warunki w Twoim języku",
    sendCode: "Wyślij mi kod potwierdzający",
    codeSent: (h) => `Wysłaliśmy 6-cyfrowy kod na adres ${h}.`,
    codeLabel: "Kod potwierdzający",
    sign: "Podpisz umowę",
    signing: "Podpisywanie...",
    doneTitle: "Umowa podpisana",
    doneBody:
      "Dziękujemy. Kopię w PDF wysłaliśmy Ci e-mailem. Miej ją przy sobie w podróży.",
    signedAlready: "Ta umowa jest już podpisana.",
    invalid: "Link jest nieprawidłowy lub wygasł. Napisz do nas na WhatsApp: +34 624 038 085.",
    needSignature: "Złóż podpis w polu.",
    fillAll: "Wypełnij wszystkie obowiązkowe pola.",
    errors: {
      code_wrong: "Kod jest nieprawidłowy.",
      code_expired: "Kod wygasł. Poproś o nowy.",
      too_many_attempts: "Za dużo prób. Poproś o nowy kod później.",
      code_too_soon: "Odczekaj minutę, zanim poprosisz o kolejny kod.",
      no_code: "Najpierw poproś o kod potwierdzający.",
      consent_required: "Zaznacz wszystkie potwierdzenia.",
      signature_invalid: "Podpis jest nieprawidłowy. Złóż go jeszcze raz.",
      not_pending: "Tej umowy nie można już podpisać.",
      conflict: "Coś się zmieniło, spróbuj ponownie.",
      default: "Wystąpił błąd. Spróbuj ponownie lub skontaktuj się z nami.",
    },
  },
  fr: {
    title: "Contrat de location",
    intro:
      "Vérifiez vos données, lisez le contrat et signez-le avec le doigt. Vous en recevrez une copie par email.",
    rental: "Votre location",
    pickup: "Prise en charge",
    ret: "Restitution",
    price: "Prix total (TVA incluse)",
    openContract: "Ouvrir le contrat (PDF)",
    yourData: "Vos données (comme sur vos documents)",
    labels: {
      fullName: "Prénom et nom, comme sur votre document",
      docType: "Document",
      docNumber: "Numéro du document",
      docExpiry: "Date d'expiration du document",
      birthDate: "Date de naissance",
      nationality: "Nationalité",
      street: "Rue et numéro",
      city: "Ville",
      postalCode: "Code postal",
      country: "Pays",
      phone: "Téléphone",
      licenseNumber: "Numéro du permis de conduire",
      licenseCountry: "Permis délivré en (pays)",
      licenseIssued: "Date de délivrance du permis",
      licenseExpiry: "Date d'expiration du permis",
      extraDriverName: "Prénom et nom, comme sur le document",
      extraDriverDoc: "Numéro du document",
      extraDriverLicense: "Numéro du permis",
    },
    sexes: { M: "Homme", F: "Femme", X: "Autre / non indiqué" },
    sexLabel: "Sexe",
    docSupportLabel: "Numéro de support (sur la carte)",
    choose: "Choisissez",
    docTypes: { passport: "Passeport", dni: "DNI", nie: "NIE", id_card: "Carte d'identité" },
    extraDriver: "Conducteur supplémentaire (facultatif)",
    signHere: "Signez ici",
    clear: "Effacer",
    consents: {
      readContract: "J'ai lu et j'accepte le contrat de location.",
      electronicSignature:
        "J'accepte de signer électroniquement, avec la même validité que la signature sur papier (art. 16).",
      liabilityClauses:
        "J'accepte, si la cause est imputable à moi-même ou à mes conducteurs, de payer la dépanneuse, la fourrière et la récupération du véhicule, les avocats et les frais de justice, les dommages sur un ferry et l'indemnité pour les jours où le camping-car ne peut pas être loué pendant sa réparation (art. 5.5, 5.9, 7.4 et 11.7).",
      dataProtection: "J'ai été informé(e) du traitement de mes données personnelles (art. 15).",
      languageNotice:
        "J'ai lu les conditions de location dans une langue que je comprends ({link}) et je sais que la version espagnole du contrat prévaut (art. 17).",
    },
    conditionsLink: "Conditions dans votre langue",
    sendCode: "M'envoyer le code de confirmation",
    codeSent: (h) => `Nous avons envoyé un code à 6 chiffres à ${h}.`,
    codeLabel: "Code de confirmation",
    sign: "Signer le contrat",
    signing: "Signature...",
    doneTitle: "Contrat signé",
    doneBody:
      "Merci. Nous vous avons envoyé une copie en PDF par email. Gardez-la avec vous pendant le voyage.",
    signedAlready: "Ce contrat est déjà signé.",
    invalid: "Le lien n'est pas valable ou a expiré. Écrivez-nous par WhatsApp au +34 624 038 085.",
    needSignature: "Dessinez votre signature.",
    fillAll: "Remplissez tous les champs obligatoires.",
    errors: {
      code_wrong: "Le code n'est pas correct.",
      code_expired: "Le code a expiré. Demandez-en un nouveau.",
      too_many_attempts: "Trop de tentatives. Demandez un nouveau code plus tard.",
      code_too_soon: "Attendez une minute avant de demander un autre code.",
      no_code: "Demandez d'abord un code de confirmation.",
      consent_required: "Cochez toutes les confirmations.",
      signature_invalid: "La signature n'est pas valable. Dessinez-la de nouveau.",
      not_pending: "Ce contrat ne peut plus être signé.",
      conflict: "Quelque chose a changé, réessayez.",
      default: "Une erreur est survenue. Réessayez ou contactez-nous.",
    },
  },
};

// Photos of the ID document and the driving licence (contract clause 15.4).
type DocSlot = "idFront" | "idBack" | "licenseFront" | "licenseBack";
const DOCS_TEXT: Record<
  Lang,
  ScanTexts & {
    title: string;
    intro: string;
    labels: Record<DocSlot, string>;
    passportPage: string;
    needDocs: string;
    errors: { docs_required: string; doc_invalid: string };
  }
> = {
  en: {
    title: "Photos of your documents",
    intro:
      "Your ID or passport and your driving licence, both sides. Take them on a flat, well-lit surface without glare; all text must be readable. They are stored privately and only used for this rental (clause 15.4).",
    labels: {
      idFront: "ID document, front",
      idBack: "ID document, back",
      licenseFront: "Driving licence, front",
      licenseBack: "Driving licence, back",
    },
    passportPage: "Passport, photo page",
    scan: "Scan with camera",
    upload: "Upload photo",
    retake: "Retake",
    checking: "Checking the photo…",
    notDocument:
      "We can't see the document in this photo. Put it on a table in good light, without glare, and take the photo again.",
    useAnyway: "This is my document, send this photo",
    uploading: "Uploading…",
    uploaded: "Uploaded",
    failed: "The photo could not be uploaded. Try again.",
    frameHint: "Fit the document inside the frame, avoid glare, hold still.",
    shoot: "Take photo",
    cancel: "Close",
    noCamera: "The camera is not available. Upload a photo instead.",
    needDocs: "Please add the photos of your documents.",
    errors: {
      docs_required: "Please add the photos of your documents.",
      doc_invalid: "The photo is not valid. Take it again.",
    },
  },
  es: {
    title: "Fotos de tus documentos",
    intro:
      "Tu DNI, NIE o pasaporte y tu permiso de conducir, por ambas caras. Hazlas sobre una superficie plana, con buena luz y sin reflejos; todo el texto debe leerse. Se guardan de forma privada y solo se usan para este alquiler (apdo. 15.4).",
    labels: {
      idFront: "Documento de identidad, anverso",
      idBack: "Documento de identidad, reverso",
      licenseFront: "Permiso de conducir, anverso",
      licenseBack: "Permiso de conducir, reverso",
    },
    passportPage: "Pasaporte, página de la foto",
    scan: "Escanear con la cámara",
    upload: "Subir foto",
    retake: "Repetir",
    checking: "Comprobando la foto…",
    notDocument:
      "En esta foto no vemos el documento. Ponlo sobre una mesa, con buena luz y sin reflejos, y repite la foto.",
    useAnyway: "Es mi documento, enviar esta foto",
    uploading: "Subiendo…",
    uploaded: "Subida",
    failed: "No se ha podido subir la foto. Inténtalo de nuevo.",
    frameHint: "Encaja el documento en el marco, evita los reflejos y no te muevas.",
    shoot: "Hacer foto",
    cancel: "Cerrar",
    noCamera: "La cámara no está disponible. Sube una foto.",
    needDocs: "Añade las fotos de tus documentos.",
    errors: {
      docs_required: "Añade las fotos de tus documentos.",
      doc_invalid: "La foto no es válida. Hazla de nuevo.",
    },
  },
  ru: {
    title: "Фото документов",
    intro:
      "Паспорт или ID и водительское удостоверение с обеих сторон. Снимайте на ровной поверхности при хорошем свете, без бликов: весь текст должен читаться. Фото хранятся закрыто и используются только для этой аренды (п. 15.4).",
    labels: {
      idFront: "Документ (ID), лицевая сторона",
      idBack: "Документ (ID), оборотная сторона",
      licenseFront: "Водительское удостоверение, лицевая сторона",
      licenseBack: "Водительское удостоверение, оборотная сторона",
    },
    passportPage: "Паспорт, страница с фото",
    scan: "Сканировать камерой",
    upload: "Загрузить фото",
    retake: "Переснять",
    checking: "Проверяем фото…",
    notDocument:
      "На этом фото не видно документа. Положите его на стол при хорошем свете, без бликов, и переснимите.",
    useAnyway: "Это мой документ, отправить это фото",
    uploading: "Загрузка…",
    uploaded: "Загружено",
    failed: "Не удалось загрузить фото. Попробуйте ещё раз.",
    frameHint: "Поместите документ в рамку, избегайте бликов, не двигайте телефон.",
    shoot: "Сделать снимок",
    cancel: "Закрыть",
    noCamera: "Камера недоступна. Загрузите фото.",
    needDocs: "Добавьте фото документов.",
    errors: {
      docs_required: "Добавьте фото документов.",
      doc_invalid: "Фото не подходит. Сделайте его заново.",
    },
  },
  uk: {
    title: "Фото документів",
    intro:
      "Паспорт або ID та водійське посвідчення з обох боків. Знімайте на рівній поверхні за гарного світла, без відблисків: увесь текст має читатися. Фото зберігаються закрито й використовуються лише для цієї оренди (п. 15.4).",
    labels: {
      idFront: "Документ (ID), лицьовий бік",
      idBack: "Документ (ID), зворотний бік",
      licenseFront: "Водійське посвідчення, лицьовий бік",
      licenseBack: "Водійське посвідчення, зворотний бік",
    },
    passportPage: "Паспорт, сторінка з фото",
    scan: "Сканувати камерою",
    upload: "Завантажити фото",
    retake: "Перезняти",
    checking: "Перевіряємо фото…",
    notDocument:
      "На цьому фото не видно документа. Покладіть його на стіл при хорошому світлі, без відблисків, і перезніміть.",
    useAnyway: "Це мій документ, надіслати це фото",
    uploading: "Завантаження…",
    uploaded: "Завантажено",
    failed: "Не вдалося завантажити фото. Спробуйте ще раз.",
    frameHint: "Розмістіть документ у рамці, уникайте відблисків, не рухайте телефон.",
    shoot: "Зробити знімок",
    cancel: "Закрити",
    noCamera: "Камера недоступна. Завантажте фото.",
    needDocs: "Додайте фото документів.",
    errors: {
      docs_required: "Додайте фото документів.",
      doc_invalid: "Фото не підходить. Зробіть його знову.",
    },
  },
  de: {
    title: "Fotos deiner Dokumente",
    intro:
      "Ausweis oder Reisepass und Führerschein, jeweils beide Seiten. Fotografiere sie auf einer flachen Unterlage, bei gutem Licht und ohne Spiegelungen; der ganze Text muss lesbar sein. Sie werden vertraulich gespeichert und nur für diese Miete verwendet (Ziffer 15.4).",
    labels: {
      idFront: "Ausweis, Vorderseite",
      idBack: "Ausweis, Rückseite",
      licenseFront: "Führerschein, Vorderseite",
      licenseBack: "Führerschein, Rückseite",
    },
    passportPage: "Reisepass, Seite mit Foto",
    scan: "Mit Kamera scannen",
    upload: "Foto hochladen",
    retake: "Neu aufnehmen",
    checking: "Foto wird geprüft…",
    notDocument:
      "Auf diesem Foto ist kein Dokument zu erkennen. Leg es bei gutem Licht und ohne Spiegelungen auf einen Tisch und nimm es neu auf.",
    useAnyway: "Das ist mein Dokument, dieses Foto senden",
    uploading: "Wird hochgeladen…",
    uploaded: "Hochgeladen",
    failed: "Das Foto konnte nicht hochgeladen werden. Bitte erneut versuchen.",
    frameHint: "Dokument in den Rahmen legen, Spiegelungen vermeiden, ruhig halten.",
    shoot: "Foto aufnehmen",
    cancel: "Schließen",
    noCamera: "Die Kamera ist nicht verfügbar. Lade stattdessen ein Foto hoch.",
    needDocs: "Bitte füge die Fotos deiner Dokumente hinzu.",
    errors: {
      docs_required: "Bitte füge die Fotos deiner Dokumente hinzu.",
      doc_invalid: "Das Foto ist ungültig. Bitte neu aufnehmen.",
    },
  },
  it: {
    title: "Foto dei tuoi documenti",
    intro:
      "Carta d'identità o passaporto e patente di guida, fronte e retro. Scattale su una superficie piana, con buona luce e senza riflessi; tutto il testo deve essere leggibile. Sono conservate in modo riservato e usate solo per questo noleggio (punto 15.4).",
    labels: {
      idFront: "Documento d'identità, fronte",
      idBack: "Documento d'identità, retro",
      licenseFront: "Patente di guida, fronte",
      licenseBack: "Patente di guida, retro",
    },
    passportPage: "Passaporto, pagina con la foto",
    scan: "Scansiona con la fotocamera",
    upload: "Carica foto",
    retake: "Rifai",
    checking: "Controllo della foto…",
    notDocument:
      "In questa foto non vediamo il documento. Mettilo su un tavolo, con buona luce e senza riflessi, e rifai la foto.",
    useAnyway: "È il mio documento, invia questa foto",
    uploading: "Caricamento…",
    uploaded: "Caricata",
    failed: "Non è stato possibile caricare la foto. Riprova.",
    frameHint: "Inquadra il documento nella cornice, evita i riflessi e resta fermo.",
    shoot: "Scatta",
    cancel: "Chiudi",
    noCamera: "La fotocamera non è disponibile. Carica una foto.",
    needDocs: "Aggiungi le foto dei tuoi documenti.",
    errors: {
      docs_required: "Aggiungi le foto dei tuoi documenti.",
      doc_invalid: "La foto non è valida. Rifalla.",
    },
  },
  nl: {
    title: "Foto's van je documenten",
    intro:
      "Je identiteitskaart of paspoort en je rijbewijs, beide kanten. Maak ze op een vlakke ondergrond, met goed licht en zonder schittering; alle tekst moet leesbaar zijn. Ze worden vertrouwelijk bewaard en alleen voor deze huur gebruikt (artikel 15.4).",
    labels: {
      idFront: "Identiteitsbewijs, voorkant",
      idBack: "Identiteitsbewijs, achterkant",
      licenseFront: "Rijbewijs, voorkant",
      licenseBack: "Rijbewijs, achterkant",
    },
    passportPage: "Paspoort, pagina met foto",
    scan: "Scannen met camera",
    upload: "Foto uploaden",
    retake: "Opnieuw",
    checking: "Foto controleren…",
    notDocument:
      "Op deze foto zien we geen document. Leg het bij goed licht en zonder weerspiegeling op een tafel en maak de foto opnieuw.",
    useAnyway: "Dit is mijn document, deze foto versturen",
    uploading: "Uploaden…",
    uploaded: "Geüpload",
    failed: "De foto kon niet worden geüpload. Probeer het opnieuw.",
    frameHint: "Plaats het document in het kader, vermijd schittering en houd stil.",
    shoot: "Foto maken",
    cancel: "Sluiten",
    noCamera: "De camera is niet beschikbaar. Upload een foto.",
    needDocs: "Voeg de foto's van je documenten toe.",
    errors: {
      docs_required: "Voeg de foto's van je documenten toe.",
      doc_invalid: "De foto is ongeldig. Maak hem opnieuw.",
    },
  },
  pl: {
    title: "Zdjęcia Twoich dokumentów",
    intro:
      "Twój dowód osobisty (DNI), NIE lub paszport oraz prawo jazdy, z obu stron. Zrób je na płaskiej powierzchni, przy dobrym świetle i bez odblasków; cały tekst musi być czytelny. Zdjęcia nie są publiczne i służą tylko do tego wynajmu (pkt 15.4).",
    labels: {
      idFront: "Dokument tożsamości, przód",
      idBack: "Dokument tożsamości, tył",
      licenseFront: "Prawo jazdy, przód",
      licenseBack: "Prawo jazdy, tył",
    },
    passportPage: "Paszport, strona ze zdjęciem",
    scan: "Zeskanuj aparatem",
    upload: "Prześlij zdjęcie",
    retake: "Powtórz",
    checking: "Sprawdzamy zdjęcie…",
    notDocument:
      "Na tym zdjęciu nie widać dokumentu. Połóż go na stole, przy dobrym świetle i bez odblasków, i zrób zdjęcie jeszcze raz.",
    useAnyway: "To mój dokument, wyślij to zdjęcie",
    uploading: "Przesyłanie…",
    uploaded: "Przesłano",
    failed: "Nie udało się przesłać zdjęcia. Spróbuj ponownie.",
    frameHint: "Ustaw dokument w ramce, unikaj odblasków i nie ruszaj aparatem.",
    shoot: "Zrób zdjęcie",
    cancel: "Zamknij",
    noCamera: "Aparat jest niedostępny. Prześlij zdjęcie.",
    needDocs: "Dodaj zdjęcia swoich dokumentów.",
    errors: {
      docs_required: "Dodaj zdjęcia swoich dokumentów.",
      doc_invalid: "Zdjęcie jest nieprawidłowe. Zrób je jeszcze raz.",
    },
  },
  fr: {
    title: "Photos de vos documents",
    intro:
      "Votre carte d'identité, NIE ou passeport et votre permis de conduire, recto et verso. Prenez les photos sur une surface plane, avec une bonne lumière et sans reflets ; tout le texte doit être lisible. Elles sont conservées de façon privée et servent uniquement à cette location (art. 15.4).",
    labels: {
      idFront: "Pièce d'identité, recto",
      idBack: "Pièce d'identité, verso",
      licenseFront: "Permis de conduire, recto",
      licenseBack: "Permis de conduire, verso",
    },
    passportPage: "Passeport, page de la photo",
    scan: "Scanner avec l'appareil photo",
    upload: "Importer une photo",
    retake: "Recommencer",
    checking: "Vérification de la photo…",
    notDocument:
      "Nous ne voyons pas le document sur cette photo. Posez-le sur une table, avec une bonne lumière et sans reflets, et reprenez la photo.",
    useAnyway: "C'est bien mon document, envoyer cette photo",
    uploading: "Envoi…",
    uploaded: "Envoyée",
    failed: "La photo n'a pas pu être envoyée. Réessayez.",
    frameHint: "Placez le document dans le cadre, évitez les reflets et ne bougez pas.",
    shoot: "Prendre la photo",
    cancel: "Fermer",
    noCamera: "L'appareil photo n'est pas disponible. Importez une photo.",
    needDocs: "Ajoutez les photos de vos documents.",
    errors: {
      docs_required: "Ajoutez les photos de vos documents.",
      doc_invalid: "La photo n'est pas valable. Reprenez-la.",
    },
  },
};

const docSlotsFor = (docType: string | undefined): DocSlot[] =>
  docType === "passport"
    ? ["idFront", "licenseFront", "licenseBack"]
    : ["idFront", "idBack", "licenseFront", "licenseBack"];

const pickLang = (...candidates: (string | undefined)[]): Lang => {
  for (const c of candidates)
    if (
      c === "es" ||
      c === "en" ||
      c === "ru" ||
      c === "uk" ||
      c === "de" ||
      c === "it" ||
      c === "nl" ||
      c === "pl" ||
      c === "fr"
    )
      return c;
  return "en";
};

// 16 px: with smaller text iOS zooms the page in when a field gets the focus.
const inputCls =
  "w-full rounded-lg border border-border bg-background px-3 py-2 text-base text-foreground outline-none focus:border-primary";

function SignaturePad({
  onChange,
  clearLabel,
}: {
  onChange: (png: string | null) => void;
  clearLabel: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  // Bounding box of the ink, so the PNG holds only the signature: the pad is half the
  // screen tall, but the contract PDF fits the image into a 34 pt high line.
  const box = useRef<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [hasInk, setHasInk] = useState(false);

  // Drawing buffer follows the pad's real size, so strokes are not stretched.
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const r = c.getBoundingClientRect();
    const k = Math.min(2, 1400 / Math.max(1, r.width));
    c.width = Math.max(1, Math.round(r.width * k));
    c.height = Math.max(1, Math.round(r.height * k));
  }, []);

  const point = (e: React.PointerEvent) => {
    const c = ref.current!;
    const r = c.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * c.width,
      y: ((e.clientY - r.top) / r.height) * c.height,
    };
  };
  const grow = (p: { x: number; y: number }) => {
    const b = box.current;
    box.current = b
      ? {
          x0: Math.min(b.x0, p.x),
          y0: Math.min(b.y0, p.y),
          x1: Math.max(b.x1, p.x),
          y1: Math.max(b.y1, p.y),
        }
      : { x0: p.x, y0: p.y, x1: p.x, y1: p.y };
  };
  const start = (e: React.PointerEvent) => {
    try {
      ref.current?.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic or finished pointer */
    }
    drawing.current = true;
    last.current = point(e);
  };
  const move = (e: React.PointerEvent) => {
    if (!drawing.current) return;
    const c = ref.current!;
    const ctx = c.getContext("2d")!;
    const p = point(e);
    ctx.lineWidth = Math.max(3.5, c.width / 200);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#111";
    ctx.beginPath();
    ctx.moveTo(last.current!.x, last.current!.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    grow(last.current!);
    grow(p);
    last.current = p;
    if (!hasInk) setHasInk(true);
  };
  const end = () => {
    if (!drawing.current) return;
    drawing.current = false;
    last.current = null;
    const c = ref.current!;
    const b = box.current;
    if (!b) return;
    const pad = Math.ceil(c.width / 50);
    const x = Math.max(0, Math.floor(b.x0 - pad));
    const y = Math.max(0, Math.floor(b.y0 - pad));
    const w = Math.min(c.width, Math.ceil(b.x1 + pad)) - x;
    const h = Math.min(c.height, Math.ceil(b.y1 + pad)) - y;
    // Downscale a big crop so the PNG stays well under the server's size limit.
    const s = Math.min(1, 900 / w, 400 / h);
    const out = document.createElement("canvas");
    out.width = Math.max(1, Math.round(w * s));
    out.height = Math.max(1, Math.round(h * s));
    out.getContext("2d")!.drawImage(c, x, y, w, h, 0, 0, out.width, out.height);
    onChange(out.toDataURL("image/png"));
  };
  const clear = () => {
    const c = ref.current!;
    c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
    box.current = null;
    setHasInk(false);
    onChange(null);
  };

  return (
    <div>
      <canvas
        ref={ref}
        width={700}
        height={320}
        className="block h-44 w-full touch-none rounded-lg border border-dashed border-border bg-white"
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onPointerLeave={end}
      />
      <button
        type="button"
        onClick={clear}
        disabled={!hasInk}
        className="ml-auto mt-2 block rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground transition hover:brightness-110 disabled:opacity-40"
      >
        {clearLabel}
      </button>
    </div>
  );
}

// The languageNotice consent links to the published conditions in the guest's
// language (the contract PDF itself is Spanish | English).
function withConditionsLink(label: string, linkText: string, lang: Lang) {
  const [before, after = ""] = label.split("{link}");
  return (
    <>
      {before}
      <a
        href={`/condiciones?lang=${lang}`}
        target="_blank"
        rel="noopener noreferrer"
        className="underline underline-offset-2"
      >
        {linkText}
      </a>
      {after}
    </>
  );
}

// The guest's own fields, in the order shown, all required (the licence number
// too: the Interior Ministry rejects the rental report without it).
const MAIN_FIELDS = [
  "fullName",
  "docNumber",
  "docExpiry",
  "birthDate",
  "nationality",
  "country",
  "postalCode",
  "city",
  "street",
  "phone",
  "licenseNumber",
  "licenseCountry",
  "licenseBSince",
  "licenseExpiry",
] as const;
// The licence number is optional: guests often cannot find it (field 5 of the EU card).
// The ministry report still needs it; the staff add it from the licence photo.
const OPTIONAL_FIELDS = new Set<string>(["licenseNumber"]);
const BASE_FIELDS = MAIN_FIELDS.filter((k) => !OPTIONAL_FIELDS.has(k));
// What the phone may fill in from the guest's own contact card. Name and document
// fields stay off: they must match the document (the name comes from the booking).
const AUTOFILL: Record<string, string> = {
  country: "country",
  postalCode: "postal-code",
  city: "address-level2",
  street: "address-line1",
};
const DATE_FIELDS = new Set([
  "birthDate",
  "docExpiry",
  "licenseIssued",
  "licenseBSince",
  "licenseExpiry",
]);

function SignPage() {
  const { token } = Route.useParams();
  const search = Route.useSearch();
  const [contract, setContract] = useState<ContractView | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({ docType: "passport" });
  // Later card charges (clause 5.6) are not asked about apart: they are in the contract.
  const [ticked, setConsents] = useState<Record<string, boolean>>({});
  const consents: Record<string, boolean | "contract"> = {
    ...ticked,
    cardAuthorization: "contract",
  };
  const [signature, setSignature] = useState<string | null>(null);
  const [codeSent, setCodeSent] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [lessor, setLessor] = useState<ContractView["lessor"]>(null);
  const [sent, setSent] = useState(false);
  // Photos taken on this page: true when a document was seen on it. Staff look at the others.
  const checkedDocs = useRef<Partial<Record<DocSlot, boolean>>>({});
  const [uploaded, setUploaded] = useState<Partial<Record<DocSlot, boolean>>>({});
  // After a failed "send code" every missing item is outlined in red.
  const [tried, setTried] = useState(false);
  // Fields read from the document photos (the guest checks and corrects them).
  const [ocr, setOcr] = useState<"idle" | "reading" | "filled" | "unread">("idle");
  const [ocrWarnings, setOcrWarnings] = useState<string[]>([]);
  const [ocrLicence, setOcrLicence] = useState(false);
  const autoFilled = useRef(new Set<string>());
  const photos = useRef<Partial<Record<DocSlot, string>>>({});
  const [uploadsVersion, setUploadsVersion] = useState(0);
  // The form opens once the guest has scrolled through the contract preview.
  const [readNow, setReadNow] = useState(false);
  const markRead = useCallback(() => {
    setReadNow(true);
    post({ action: "read" }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const lang = pickLang(search.lang, contract?.language);
  const t = TEXT[lang];
  const d = DOCS_TEXT[lang];
  const c = CHECK_TEXT[lang];
  const ip = IN_PERSON_TEXT[lang];

  useEffect(() => {
    fetch(`/api/contract?token=${encodeURIComponent(token)}`)
      .then(async (r) => {
        if (!r.ok) throw new Error("bad");
        const j = (await r.json()) as { contract: ContractView };
        setContract(j.contract);
        const prev = j.contract.status === "submitted" ? j.contract.submitted : null;
        if (prev) {
          // Sent before: the form opens with that data and the photos already on the server.
          setForm({ ...prev });
          setUploaded(Object.fromEntries(docSlotsFor(prev.docType).map((k) => [k, true])));
          return;
        }
        setForm((f) => ({ ...f, fullName: f.fullName ?? j.contract.guestName }));
      })
      .catch(() => setLoadFailed(true));
  }, [token]);

  // The first country chosen also fills residence / nationality / licence country while empty.
  const set = useCallback(
    (k: string, v: string) =>
      setForm((f) => {
        const out = { ...f, [k]: v };
        const trio = ["country", "nationality", "licenseCountry"];
        if (v && trio.includes(k)) for (const o of trio) if (!(f[o] || "").trim()) out[o] = v;
        return out;
      }),
    [],
  );
  const errText = (code?: string) =>
    (code === "staff_session_required"
      ? "Откройте подписание из админки на устройстве, где вы вошли в аккаунт · Open it from the admin on the staff device"
      : "") ||
    (code === "not_open" ? ip.notOpen : "") ||
    (d.errors as Record<string, string>)[code || ""] ||
    (c.rules as Record<string, string>)[code || ""] ||
    t.errors[code || ""] ||
    t.errors.default;

  // Kiosk (staff device): staff signed in with the legacy admin token send it too;
  // with a site account the session cookie goes by itself.
  const staffHeader = (): Record<string, string> => {
    if (!contract?.kiosk) return {};
    try {
      const k =
        localStorage.getItem("campervlcAdminToken") ||
        sessionStorage.getItem("campervlcAdminToken");
      return k ? { "x-admin-token": k } : {};
    } catch {
      return {};
    }
  };

  async function post(body: Record<string, unknown>) {
    const r = await fetch("/api/contract", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...staffHeader() },
      body: JSON.stringify({ token, ...body }),
    });
    const j = (await r.json().catch(() => ({}))) as { code?: string } & Record<string, unknown>;
    if (!r.ok) throw Object.assign(new Error("request failed"), { code: j.code });
    return j;
  }

  const extraOn = hasExtraDriver(form);
  const filled =
    BASE_FIELDS.every((k) => (form[k] || "").trim()) &&
    !!form.sex &&
    missingExtra(form).length === 0;
  const allConsents = [
    "readContract",
    "electronicSignature",
    "liabilityClauses",
    "dataProtection",
    "languageNotice",
  ].every((k) => consents[k]);

  const docsDone = docSlotsFor(form.docType).every((k) => uploaded[k]);
  // Age, licence held 2 years, documents valid for the rental, ID check letter.
  const ruleProblems = contract
    ? signRuleProblems(form, { startDate: contract.startDate, endDate: contract.endDate })
    : [];
  const ruleFor = (k: string) => ruleProblems.find((p) => p.field === k)?.code;

  // Every time a photo is (re)uploaded and all required ones are in, read them.
  useEffect(() => {
    if (uploadsVersion && docsDone) void readDocs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uploadsVersion]);

  // Once every required photo is in, read them and fill the empty fields.
  async function readDocs() {
    setOcr("reading");
    let fields: Record<string, string> = {};
    let warnings: string[] = [];
    // 1. The MRZ of the passport / ID, read in this browser (free, nothing sent).
    try {
      const shots = [photos.current.idBack, photos.current.idFront].filter(Boolean) as string[];
      fields = (await readMrz(shots)) || {};
    } catch {
      /* fall through */
    }
    // The driving licence (EU card fields 4a, 4b, 5 and the B row), also in this browser.
    try {
      const { readLicence } = await import("@/components/licence-reader");
      const lic = await readLicence(photos.current.licenseFront, photos.current.licenseBack);
      if (lic) fields = { ...lic, ...fields };
    } catch {
      /* fall through to the server */
    }
    // 2. The server, when document recognition is switched on there (also reads the licence).
    try {
      const j = (await post({ action: "extract" })) as {
        ok?: boolean;
        fields?: Record<string, string>;
        warnings?: string[];
      };
      if (j.ok && j.fields) {
        fields = { ...j.fields, ...fields };
        warnings = j.warnings || [];
      }
    } catch {
      /* recognition is optional */
    }
    if (!Object.keys(fields).length) return setOcr("unread");
    setForm((f) => {
      const next = { ...f };
      for (const [k, v] of Object.entries(fields)) {
        if (k === "docType" || !v) continue;
        if (!(f[k] || "").trim() || autoFilled.current.has(k)) {
          next[k] = v;
          autoFilled.current.add(k);
        }
      }
      return next;
    });
    setOcrWarnings(warnings);
    setOcrLicence(!!fields.licenseExpiry);
    setOcr("filled");
  }

  /** Guest, before pickup: the data and the document photos; the signature happens at pickup. */
  async function sendData() {
    setError(null);
    const problem = !docsDone
      ? d.needDocs
      : !filled
        ? t.fillAll
        : ruleProblems.length
          ? `${c.fixFields} ${c.contact}`
          : null;
    if (problem) {
      setTried(true);
      setError(problem);
      // Bring the first missing item into view once React has outlined it.
      requestAnimationFrame(() => {
        const el = document.querySelector<HTMLElement>("[data-missing='true']");
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
        if (el instanceof HTMLInputElement) el.focus({ preventScroll: true });
      });
      return;
    }
    setBusy(true);
    try {
      const data: Record<string, string> = {};
      for (const k of [
        ...MAIN_FIELDS,
        "docType",
        ...EXTRA_KEYS,
        "surname",
        "sex",
        "docSupport",
        "countries",
      ]) {
        data[k] = (form[k] || "").trim();
      }
      await post({
        action: "submit",
        data,
        checkedDocs: checkedDocs.current,
      });
      setSent(true);
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError(errText((e as { code?: string }).code));
    } finally {
      setBusy(false);
    }
  }

  /** Kiosk: the guest read the contract and the annex, ticked the consents and drew the signature. */
  async function askCode() {
    setError(null);
    const problem =
      contract?.preview && !(contract.readAt || readNow)
        ? t.errors.consent_required
        : !signature
          ? t.needSignature
          : !allConsents
            ? t.errors.consent_required
            : null;
    if (problem) {
      setTried(true);
      setError(problem);
      requestAnimationFrame(() => {
        document
          .querySelector<HTMLElement>("[data-missing='true']")
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
      return;
    }
    setBusy(true);
    try {
      const j = await post({ action: "code" });
      setCodeSent(String(j.emailHint || ""));
    } catch (e) {
      setError(errText((e as { code?: string }).code));
    } finally {
      setBusy(false);
    }
  }

  async function sign(noCode = false) {
    setError(null);
    // Without the email code (the guest cannot open the mailbox at pickup): the
    // same checks as before the code is sent; staff are present and have the originals.
    if (
      noCode &&
      (!signature || !allConsents || (contract?.preview && !(contract.readAt || readNow)))
    ) {
      setTried(true);
      setError(!signature ? t.needSignature : t.errors.consent_required);
      return;
    }
    setBusy(true);
    try {
      const j = await post(
        noCode
          ? { action: "sign", noCode: true, consents, signature }
          : { action: "sign", code: code.trim(), consents, signature },
      );
      setLessor((j.lessor as ContractView["lessor"]) || null);
      setDone(true);
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError(errText((e as { code?: string }).code));
    } finally {
      setBusy(false);
    }
  }

  if (loadFailed)
    return (
      <Shell>
        <p className="text-sm">{TEXT.en.invalid}</p>
        <p className="mt-2 text-sm">{TEXT.es.invalid}</p>
      </Shell>
    );
  if (!contract)
    return (
      <Shell>
        <Loader2 className="h-5 w-5 animate-spin" />
      </Shell>
    );
  if (contract.status === "signed") {
    return (
      <Shell>
        <BookingCabinet contract={contract} token={token} lang={lang} justSigned={done} />
      </Shell>
    );
  }
  const notice = (title: string, body: string) => (
    <Shell>
      <div className="text-center">
        <CheckCircle className="mx-auto h-10 w-10 text-green-500" />
        <h1 className="mt-3 font-display text-2xl">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{body}</p>
      </div>
    </Shell>
  );
  const lessorNow = lessor || (contract.kiosk ? contract.lessor : null);
  if ((done || (contract.kiosk && contract.status === "guest_signed")) && lessorNow) {
    return (
      <Shell>
        <LessorSign
          contractId={contract.id}
          lessor={lessorNow}
          staffHeader={staffHeader}
          guestJustSigned={done}
          thanks={ip.kioskDoneTitle}
          giveBack={ip.kioskDoneBody}
        />
      </Shell>
    );
  }
  if (done) {
    return (
      <Shell>
        <div className="text-center">
          <CheckCircle className="mx-auto h-10 w-10 text-green-500" />
          <h1 className="mt-3 font-display text-2xl">{ip.kioskDoneTitle}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{ip.kioskDoneBody}</p>
          {/* For staff, once the device is back: the countersignature is in the admin. */}
          <a
            href={`/admin/contratos?id=${contract.id}`}
            className="mt-10 flex min-h-14 w-full items-center justify-center rounded-xl bg-primary px-4 text-base font-semibold text-primary-foreground"
          >
            Арендодатель: продолжить →
          </a>
        </div>
      </Shell>
    );
  }
  if (contract.kiosk && contract.status === "verified") {
    const shown = MAIN_FIELDS.filter((k) => (contract.data?.[k] || "").trim());
    return (
      <Shell>
        <h1 className="font-display text-2xl">{ip.kioskTitle}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {ip.kioskIntro(contract.verified?.name || "Camper Retreat")}
        </p>
        <section className="mt-5 rounded-xl border border-border p-4 text-sm">
          <h2 className="font-semibold">{t.rental}</h2>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt className="text-muted-foreground">{t.pickup}</dt>
            <dd>
              {contract.startDate} · {contract.pickupTime}
            </dd>
            <dt className="text-muted-foreground">{t.ret}</dt>
            <dd>
              {contract.endDate} · {contract.returnTime}
            </dd>
            {contract.priceTotal != null && (
              <>
                <dt className="text-muted-foreground">{t.price}</dt>
                <dd>{contract.priceTotal} €</dd>
              </>
            )}
          </dl>
          {/* With the preview below, its own "Open as PDF" link is the only one. */}
          {!contract.preview && (
            <a
              href={contract.pdfPath}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-block text-primary underline"
            >
              {t.openContract}
            </a>
          )}
        </section>

        {contract.preview && (
          <ContractPreview
            preview={contract.preview}
            pdfPath={`/api/contract?token=${encodeURIComponent(token)}&pdf=draft`}
            fills={(() => {
              const place = String(contract.vehicle?.pickupAddress || "")
                .split(/,\s*\d{5}/)[0]
                .trim();
              const opts = { at: Date.now(), city: contract.vehicle?.city, place };
              // v9: the whole contract, annex I-A included, from one layout.
              return usesLayoutV9(contract.version)
                ? previewPiecesV9({
                    ...opts,
                    contract: contract as unknown as Record<string, unknown>,
                    data: contract.data || {},
                    checkin: (contract.acta as unknown as Record<string, unknown>) || null,
                    draft: true,
                  })
                : blankPieces(
                    contract as unknown as Record<string, unknown>,
                    contract.data || {},
                    opts,
                  );
            })()}
            pageSlots={
              contract.acta && !usesLayoutV9(contract.version)
                ? {
                    13: (
                      <AnnexPreview
                        acta={contract.acta}
                        image={`${contract.preview?.base || "/contracts/v8/page-"}14.webp`}
                        bookingRef={contract.bookingRef}
                      />
                    ),
                  }
                : undefined
            }
            lang={lang}
            read={!!contract.readAt || readNow}
            onRead={markRead}
          />
        )}

        <section className="mt-5 rounded-xl border border-border p-4 text-sm">
          <h2 className="font-semibold">{ip.checkedData}</h2>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt className="text-muted-foreground">{t.labels.docType}</dt>
            <dd>{t.docTypes[contract.data?.docType || ""] || contract.data?.docType}</dd>
            {shown.map((k) => (
              <Fragment key={k}>
                <dt className="text-muted-foreground">
                  {k === "licenseBSince" ? c.bSinceLabel : t.labels[k]}
                </dt>
                <dd className="break-words">{contract.data?.[k]}</dd>
              </Fragment>
            ))}
            <dt className="text-muted-foreground">{(TRIP_TEXT[lang] || TRIP_TEXT.en).label}</dt>
            <dd>
              {parseCountries(contract.data?.countries)
                .map((c) => countryName(c, lang))
                .join(", ") || (TRIP_TEXT[lang] || TRIP_TEXT.en).none}
            </dd>
            {contract.data?.extraDriverName && (
              <>
                <dt className="text-muted-foreground">{t.extraDriver}</dt>
                <dd>
                  {[
                    contract.data.extraDriverName,
                    contract.data.extraDriverDoc,
                    contract.data.extraDriverLicense,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </dd>
              </>
            )}
          </dl>
        </section>

        <section className="mt-5 space-y-3 text-sm">
          {Object.entries(t.consents).map(([k, label]) => (
            <label
              key={k}
              className={`flex items-start gap-2 ${tried && !consents[k] ? "rounded-md text-destructive ring-1 ring-destructive" : ""}`}
              data-missing={(tried && !consents[k]) || undefined}
            >
              <input
                type="checkbox"
                className="mt-0.5 h-5 w-5 shrink-0"
                checked={!!consents[k]}
                onChange={(e) => setConsents((c) => ({ ...c, [k]: e.target.checked }))}
              />
              <span>
                {k === "languageNotice" ? withConditionsLink(label, t.conditionsLink, lang) : label}
              </span>
            </label>
          ))}
        </section>

        <section className="mt-5">
          <h2 className="font-semibold">{t.signHere}</h2>
          <div
            className={`mt-2 rounded-lg ${tried && !signature ? "ring-2 ring-destructive" : ""}`}
            data-missing={(tried && !signature) || undefined}
          >
            <SignaturePad onChange={setSignature} clearLabel={t.clear} />
          </div>
        </section>

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {error}
          </p>
        )}

        {/* In person the staff checked the originals: one button signs. The email
            code stays available as an extra proof, behind a small link. */}
        {!codeSent ? (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => void sign(true)}
              className="mt-5 w-full rounded-full bg-primary px-5 py-3 text-base font-semibold text-primary-foreground disabled:opacity-60"
            >
              {busy ? t.signing : t.sign}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={askCode}
              className="mt-4 w-full text-center text-sm text-muted-foreground underline"
            >
              {ip.withCode}
            </button>
          </>
        ) : (
          <div className="mt-5 rounded-xl border border-border p-4">
            <p className="text-sm">{t.codeSent(codeSent)}</p>
            <label className="mt-3 block text-sm">
              <span className="mb-1 block text-muted-foreground">{t.codeLabel}</span>
              <input
                className={inputCls}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              />
            </label>
            <button
              type="button"
              disabled={busy || code.length !== 6}
              onClick={() => void sign()}
              className="mt-4 w-full rounded-full bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-60"
            >
              {busy ? t.signing : t.sign}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void sign(true)}
              className="mt-4 w-full text-center text-sm text-muted-foreground underline"
            >
              {ip.noEmail}
            </button>
          </div>
        )}
        {/* For staff: something to correct before the guest signs. */}
        <a
          href={`/admin/contratos?id=${contract.id}&start=1`}
          onClick={(e) => {
            if (!window.confirm("Вернуться к оформлению? Галочки и подпись клиента сбросятся."))
              e.preventDefault();
          }}
          className="mt-10 block py-3 text-center text-xs text-muted-foreground underline"
        >
          Camper Retreat: назад к оформлению
        </a>
      </Shell>
    );
  }
  if (sent) return notice(ip.sentTitle, ip.sentBody);
  if (contract.status === "verified" || contract.status === "guest_signed") {
    return notice(ip.checkedTitle, ip.checkedBody);
  }
  if (contract.status !== "pending" && contract.status !== "submitted") {
    return (
      <Shell>
        <p className="text-sm">{t.invalid}</p>
      </Shell>
    );
  }

  return (
    <Shell>
      <h1 className="font-display text-2xl">{t.title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{ip.intro}</p>
      {contract.status === "submitted" && (
        <p className="mt-3 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2 text-sm">
          {ip.editHint}
        </p>
      )}

      <section className="mt-5 rounded-xl border border-border p-4 text-sm">
        <h2 className="font-semibold">{t.rental}</h2>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt className="text-muted-foreground">{t.pickup}</dt>
          <dd>
            {contract.startDate} · {contract.pickupTime}
          </dd>
          <dt className="text-muted-foreground">{t.ret}</dt>
          <dd>
            {contract.endDate} · {contract.returnTime}
          </dd>
          {contract.priceTotal != null && (
            <>
              <dt className="text-muted-foreground">{t.price}</dt>
              <dd>{contract.priceTotal} €</dd>
            </>
          )}
        </dl>
        {/* With the preview below, its own "Open as PDF" link is the only one. */}
        {!contract.preview && (
          <a
            href={contract.pdfPath}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-block text-primary underline"
          >
            {t.openContract}
          </a>
        )}
      </section>

      {contract.preview && (
        <ContractPreview
          preview={contract.preview}
          pdfPath={contract.pdfPath}
          lang={lang}
          read={!!contract.readAt || readNow}
          onRead={markRead}
        />
      )}

      {(!contract.preview || contract.readAt || readNow) && (
        <>
          <section className="mt-5">
            <h2 className="font-semibold">{d.title}</h2>
            <p className="mt-1 text-xs text-muted-foreground">{d.intro}</p>
            <div className="mt-3 max-w-xs">
              <label className="block text-sm">
                <span className="mb-1 block text-muted-foreground">{t.labels.docType}</span>
                <select
                  className={inputCls}
                  value={form.docType}
                  onChange={(e) => set("docType", e.target.value)}
                >
                  {Object.entries(t.docTypes).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {docSlotsFor(form.docType).map((slot) => (
                <DocScanner
                  key={slot}
                  label={
                    slot === "idFront" && form.docType === "passport"
                      ? d.passportPage
                      : d.labels[slot]
                  }
                  passport={slot === "idFront" && form.docType === "passport"}
                  missing={tried && !uploaded[slot]}
                  texts={d}
                  onStart={() => setUploaded((u) => ({ ...u, [slot]: false }))}
                  onImage={async (image, unsure) => {
                    photos.current[slot] = image;
                    await post({ action: "doc", slot, image });
                    checkedDocs.current[slot] = !unsure;
                    setUploaded((u) => ({ ...u, [slot]: true }));
                    setUploadsVersion((v) => v + 1);
                  }}
                />
              ))}
            </div>
          </section>

          <section className="mt-5">
            <h2 className="font-semibold">{t.yourData}</h2>
            {ocr === "reading" && (
              <p className="mt-2 flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-sm">
                <Loader2 className="h-4 w-4 animate-spin" /> {c.reading}
              </p>
            )}
            {ocr === "filled" && (
              <div className="mt-2 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2 text-sm">
                <p>
                  {c.filled} {!ocrLicence && c.fillRest}
                </p>
                {ocrWarnings.map((w) => (
                  <p key={w} className="mt-1 text-destructive">
                    {(c.warnings as Record<string, string>)[w] || w}
                  </p>
                ))}
              </div>
            )}
            {ocr === "unread" && (
              <p className="mt-2 rounded-lg bg-muted px-3 py-2 text-sm">{c.unread}</p>
            )}
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <label className="block text-sm">
                <span
                  className={`mb-1 block ${tried && !form.sex ? "text-destructive" : "text-muted-foreground"}`}
                >
                  {t.sexLabel} <span className="text-destructive">*</span>
                </span>
                <select
                  className={`${inputCls} ${tried && !form.sex ? "border-destructive ring-1 ring-destructive" : ""}`}
                  value={form.sex || ""}
                  onChange={(e) => set("sex", e.target.value)}
                  data-missing={(tried && !form.sex) || undefined}
                >
                  <option value="">{t.choose}</option>
                  {(["M", "F", "X"] as const).map((k) => (
                    <option key={k} value={k}>
                      {t.sexes[k]}
                    </option>
                  ))}
                </select>
              </label>
              {(form.docType === "dni" || form.docType === "nie") && (
                <label className="block text-sm">
                  <span className="mb-1 block text-muted-foreground">{t.docSupportLabel}</span>
                  <input
                    className={inputCls}
                    value={form.docSupport || ""}
                    onChange={(e) => set("docSupport", e.target.value.toUpperCase())}
                    autoComplete="off"
                  />
                </label>
              )}
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <datalist id="towns-guest">
                {(isSpain(form.country) ? townsFor(form.postalCode) : []).map((tw) => (
                  <option key={tw} value={tw} />
                ))}
              </datalist>
              {MAIN_FIELDS.map((k) => {
                // A Spanish licence has no number of its own: it is the DNI/NIE.
                if (k === "licenseNumber" && isSpain(form.licenseCountry)) return null;
                const required = !OPTIONAL_FIELDS.has(k);
                const rule = (form[k] || "").trim() ? ruleFor(k) : undefined;
                const missing = (required && tried && !(form[k] || "").trim()) || (!!rule && tried);
                return (
                  <label key={k} className="block text-sm">
                    <span
                      className={`mb-1 block ${missing ? "text-destructive" : "text-muted-foreground"}`}
                    >
                      {k === "licenseBSince" ? c.bSinceLabel : t.labels[k]}{" "}
                      {required && <span className="text-destructive">*</span>}
                    </span>
                    {k === "phone" ? (
                      <PhoneField
                        className={inputCls}
                        value={form[k] || ""}
                        onChange={(v) => set(k, v)}
                        lang={lang}
                        homeCountry={form.country}
                        autoComplete="tel"
                        invalid={missing}
                      />
                    ) : COUNTRY_KEYS.has(k) ? (
                      <CountrySelect
                        className={`${inputCls} ${missing ? "border-destructive ring-1 ring-destructive" : ""}`}
                        value={form[k] || ""}
                        onChange={(v) => set(k, v)}
                        lang={lang}
                        placeholder={t.choose}
                        autoComplete={AUTOFILL[k] || "off"}
                      />
                    ) : (
                      <input
                        className={`${inputCls} ${missing ? "border-destructive ring-1 ring-destructive" : ""}`}
                        type={DATE_FIELDS.has(k) ? "date" : "text"}
                        inputMode={
                          k === "postalCode" && isSpain(form.country) ? "numeric" : undefined
                        }
                        list={k === "city" ? "towns-guest" : undefined}
                        value={form[k] || ""}
                        onChange={(e) => set(k, e.target.value)}
                        autoComplete={AUTOFILL[k] || "off"}
                        aria-invalid={missing || undefined}
                        data-missing={missing || undefined}
                      />
                    )}
                    {k === "licenseBSince" && (
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {c.bSinceHint}
                      </span>
                    )}
                    {rule && (
                      <span className="mt-1 block text-xs text-destructive">
                        {(c.rules as Record<string, string>)[rule]}
                      </span>
                    )}
                  </label>
                );
              })}
            </div>

            <h3 className="mt-5 text-sm font-semibold">
              {(TRIP_TEXT[lang] || TRIP_TEXT.en).title}
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              {(TRIP_TEXT[lang] || TRIP_TEXT.en).hint}
            </p>
            <div className="mt-3">
              <CountryPicker
                value={form.countries || ""}
                onChange={(v) => set("countries", v)}
                lang={lang}
                portugalNote={(TRIP_TEXT[lang] || TRIP_TEXT.en).pt}
                noLabel={(TRIP_TEXT[lang] || TRIP_TEXT.en).no}
                yesLabel={(TRIP_TEXT[lang] || TRIP_TEXT.en).yes}
              />
            </div>

            <h3 className="mt-5 text-sm font-semibold">{t.extraDriver}</h3>
            <p className="mt-1 text-xs text-muted-foreground">{EXTRA_HINT[lang]}</p>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              {EXTRA_FIELDS.filter(
                ([k]) =>
                  (k === "extraDriverName" || extraOn) &&
                  !(k === "extraDriverLicense" && isSpain(form.extraDriverLicCountry)),
              ).map(([k, main, type]) => {
                const required = extraOn && !OPTIONAL_EXTRA.has(k);
                const rule = (form[k] || "").trim() ? ruleFor(k) : undefined;
                const missing = (required && tried && !(form[k] || "").trim()) || (!!rule && tried);
                const label =
                  type === "sex"
                    ? t.sexLabel
                    : main === "licenseBSince"
                      ? c.bSinceLabel
                      : main === "licenseNumber"
                        ? t.labels.extraDriverLicense
                        : t.labels[main];
                const cls = `${inputCls} ${missing ? "border-destructive ring-1 ring-destructive" : ""}`;
                return (
                  <label key={k} className="block text-sm">
                    <span
                      className={`mb-1 block ${missing ? "text-destructive" : "text-muted-foreground"}`}
                    >
                      {label} {required && <span className="text-destructive">*</span>}
                    </span>
                    {type === "sex" || type === "docType" ? (
                      <select
                        className={cls}
                        value={form[k] || ""}
                        onChange={(e) => set(k, e.target.value)}
                        data-missing={missing || undefined}
                      >
                        <option value="">{t.choose}</option>
                        {Object.entries(type === "sex" ? t.sexes : t.docTypes).map(([v, l]) => (
                          <option key={v} value={v}>
                            {l}
                          </option>
                        ))}
                      </select>
                    ) : COUNTRY_KEYS.has(k) ? (
                      <CountrySelect
                        className={cls}
                        value={form[k] || ""}
                        onChange={(v) => set(k, v)}
                        lang={lang}
                        placeholder={t.choose}
                      />
                    ) : (
                      <input
                        className={cls}
                        type={type === "date" ? "date" : type === "tel" ? "tel" : "text"}
                        value={form[k] || ""}
                        onChange={(e) => set(k, e.target.value)}
                        autoComplete="off"
                        data-missing={missing || undefined}
                      />
                    )}
                    {rule && (
                      <span className="mt-1 block text-xs text-destructive">
                        {(c.rules as Record<string, string>)[rule]}
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          </section>

          {error && (
            <p
              role="alert"
              className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {error}
            </p>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={sendData}
            className="mt-5 w-full rounded-full bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-60"
          >
            {busy ? ip.sending : ip.sendData}
          </button>
        </>
      )}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto min-h-screen max-w-2xl bg-background px-4 py-8 text-foreground">
      <p className="mb-4 text-xs uppercase tracking-widest text-muted-foreground">
        Camper Retreat VLC
      </p>
      {children}
    </main>
  );
}

/**
 * Right after the guest signs on the staff device: the lessor signs on the same
 * screen (stored signature for the owner, or drawn), then the PDF is built and sent.
 */
function LessorSign({
  contractId,
  lessor,
  staffHeader,
  guestJustSigned,
  thanks,
  giveBack,
}: {
  contractId: string;
  lessor: { owner: boolean; name: string; storedSignature: boolean };
  staffHeader: () => Record<string, string>;
  guestJustSigned: boolean;
  /** For the guest still holding the phone, in their language. */
  thanks: string;
  giveBack: string;
}) {
  const [useStored, setUseStored] = useState(lessor.storedSignature);
  const [sig, setSig] = useState<string | null>(null);
  const [name, setName] = useState(lessor.owner ? "" : lessor.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<null | { emailed: boolean }>(null);

  async function countersign() {
    setError(null);
    if (!useStored && !sig) return setError("Нарисуйте подпись.");
    const typesName = !lessor.owner && !(useStored && lessor.name);
    if (typesName && name.trim().length < 2) return setError("Укажите имя и фамилию.");
    setBusy(true);
    try {
      const r = await fetch("/api/contract?scope=admin", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", ...staffHeader() },
        body: JSON.stringify({
          action: "countersign",
          id: contractId,
          name,
          ...(useStored ? {} : { signature: sig }),
        }),
      });
      const j = (await r.json().catch(() => ({}))) as { emailed?: boolean; error?: string };
      if (!r.ok) throw new Error(j.error || "Не получилось подписать");
      setSent({ emailed: !!j.emailed });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div className="text-center">
        <CheckCircle className="mx-auto h-10 w-10 text-green-500" />
        <h1 className="mt-3 font-display text-2xl">Договор подписан обеими сторонами</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {sent.emailed
            ? "PDF отправлен на почту клиенту и вам."
            : "PDF готов, но письмо не ушло — отправьте его из карточки заказа."}
        </p>
        <a
          href={`/admin/contratos?id=${contractId}`}
          className="mt-8 flex min-h-14 w-full items-center justify-center rounded-xl bg-primary px-4 text-base font-semibold text-primary-foreground"
        >
          К заказу →
        </a>
      </div>
    );
  }

  return (
    <div>
      {guestJustSigned && (
        <div className="mb-5 rounded-xl border border-green-500/40 bg-green-500/10 p-4">
          <p className="flex items-center gap-2 font-medium">
            <CheckCircle className="h-5 w-5 shrink-0 text-green-500" /> {thanks}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">{giveBack}</p>
        </div>
      )}
      <HandoverSteps step={4} />
      <h1 className="mt-3 font-display text-2xl">Подпись арендодателя</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        После неё договор соберётся в PDF и уйдёт на почту клиенту и вам.
      </p>
      {lessor.storedSignature && (
        <label className="mt-4 flex items-center gap-3 text-base">
          <input
            type="checkbox"
            className="h-6 w-6"
            checked={useStored}
            onChange={(e) => setUseStored(e.target.checked)}
          />
          Поставить мою сохраненную подпись{lessor.name ? ` (${lessor.name})` : ""}
        </label>
      )}
      {!lessor.owner && !(useStored && lessor.name) && (
        <label className="mt-4 block text-sm">
          <span className="mb-1 block text-muted-foreground">Ваше имя и фамилия</span>
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
      )}
      {!useStored && (
        <div className="mt-4">
          <SignaturePad onChange={setSig} clearLabel="Очистить" />
        </div>
      )}
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={() => void countersign()}
        className="mt-5 flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-primary px-5 text-base font-semibold text-primary-foreground disabled:opacity-60"
      >
        {busy && <Loader2 className="h-5 w-5 animate-spin" />}
        Подписать и отправить договор
      </button>
    </div>
  );
}
