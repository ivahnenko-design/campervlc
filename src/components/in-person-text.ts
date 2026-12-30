// Texts of the in-person signing on /sign/:token (7 languages): the guest sends
// the data and document photos before pickup; the contract is signed at pickup
// on the staff device, after the data was checked against the originals.
type Lang = "es" | "en" | "ru" | "uk" | "de" | "it" | "nl" | "pl" | "fr";

export interface InPersonText {
  intro: string;
  sendData: string;
  sending: string;
  sentTitle: string;
  sentBody: string;
  editHint: string;
  checkedTitle: string;
  checkedBody: string;
  kioskTitle: string;
  kioskIntro: (name: string) => string;
  checkedData: string;
  annexTitle: string;
  annexIntro: string;
  kioskDoneTitle: string;
  kioskDoneBody: string;
  notOpen: string;
  noEmail: string;
  withCode: string;
}

export const IN_PERSON_TEXT: Record<Lang, InPersonText> = {
  en: {
    intro:
      "Read the rental contract and fill in your details. You will also need a photo of your driving licence and of your passport or ID card.",
    sendData: "Send my details",
    sending: "Sending...",
    sentTitle: "Details sent",
    sentBody:
      "Thank you. Please bring your original ID or passport and driving licence to the pickup: we check them and you sign the contract there. The copy signed by both parties will arrive by email.",
    editHint:
      "You have already sent your details. You can correct them until pickup and send them again.",
    checkedTitle: "Details checked",
    checkedBody:
      "Your details have been checked against your documents. The contract is signed at pickup, in person.",
    kioskTitle: "Signing the rental contract",
    kioskIntro: (n) =>
      `Your details below were checked against your original documents by ${n}. Read the contract and the handover report, then sign.`,
    checkedData: "Your details (checked)",
    annexTitle: "Handover report (annex I-A)",
    annexIntro:
      "Mileage, fuel and the condition of the motorhome at handover. Numbers on the drawing = damage listed below it.",
    kioskDoneTitle: "Thank you, you have signed",
    kioskDoneBody:
      "Please hand the device back. The contract signed by both parties will arrive by email.",
    notOpen: "Your details are already being checked. Please contact us to change anything.",
    noEmail: "I can't open my email now — sign without the code",
    withCode: "Confirm with a code from my email",
  },
  es: {
    intro:
      "Lee el contrato de alquiler y rellena tus datos. También necesitarás una foto de tu permiso de conducir y de tu pasaporte o DNI.",
    sendData: "Enviar mis datos",
    sending: "Enviando...",
    sentTitle: "Datos enviados",
    sentBody:
      "Gracias. Trae a la recogida tu documento de identidad o pasaporte y tu permiso de conducir originales: los comprobamos y firmas el contrato allí. Recibirás por email la copia firmada por ambas partes.",
    editHint:
      "Ya has enviado tus datos. Puedes corregirlos hasta la recogida y volver a enviarlos.",
    checkedTitle: "Datos comprobados",
    checkedBody:
      "Tus datos se han comprobado con tus documentos. El contrato se firma en persona en la recogida.",
    kioskTitle: "Firma del contrato de alquiler",
    kioskIntro: (n) =>
      `${n} ha comprobado tus datos con tus documentos originales. Lee el contrato y el acta de entrega y firma.`,
    checkedData: "Tus datos (comprobados)",
    annexTitle: "Acta de entrega (anexo I-A)",
    annexIntro:
      "Kilómetros, combustible y estado de la autocaravana en la entrega. Los números del dibujo = daños de la lista inferior.",
    kioskDoneTitle: "Gracias, has firmado",
    kioskDoneBody:
      "Devuelve el dispositivo, por favor. Recibirás por email el contrato firmado por ambas partes.",
    notOpen: "Tus datos ya se están comprobando. Escríbenos si necesitas cambiar algo.",
    noEmail: "No puedo abrir mi email ahora: firmar sin código",
    withCode: "Confirmar con un código de mi email",
  },
  ru: {
    intro:
      "Прочтите и заполните свои данные в договоре аренды. Также потребуется фото ваших водительских прав и паспорт либо ID-карта.",
    sendData: "Отправить данные",
    sending: "Отправляем...",
    sentTitle: "Данные отправлены",
    sentBody:
      "Спасибо. Возьмите на получение оригиналы паспорта или ID-карты и водительских прав: мы их сверим, и вы подпишете договор на месте. Копия, подписанная обеими сторонами, придёт на почту.",
    editHint:
      "Вы уже отправили данные. До получения автодома их можно исправить и отправить снова.",
    checkedTitle: "Данные проверены",
    checkedBody:
      "Ваши данные сверены с документами. Договор подписывается лично при получении автодома.",
    kioskTitle: "Подписание договора аренды",
    kioskIntro: (n) =>
      `${n} сверил(а) ваши данные с оригиналами документов. Прочитайте договор и акт выдачи, затем подпишите.`,
    checkedData: "Ваши данные (проверены)",
    annexTitle: "Акт выдачи (приложение I-A)",
    annexIntro:
      "Пробег, топливо и состояние автодома при выдаче. Номера на рисунке = повреждения из списка под ним.",
    kioskDoneTitle: "Спасибо, вы подписали",
    kioskDoneBody:
      "Верните, пожалуйста, устройство. Договор, подписанный обеими сторонами, придёт на почту.",
    notOpen: "Ваши данные уже проверяются. Напишите нам, если нужно что-то изменить.",
    noEmail: "Не могу открыть почту сейчас — подписать без кода",
    withCode: "Подтвердить кодом из почты",
  },
  uk: {
    intro:
      "Прочитайте договір оренди й заповніть свої дані. Також знадобиться фото вашого водійського посвідчення та паспорта або ID-картки.",
    sendData: "Надіслати дані",
    sending: "Надсилаємо...",
    sentTitle: "Дані надіслано",
    sentBody:
      "Дякуємо. Візьміть на отримання оригінали паспорта або ID-картки та водійського посвідчення: ми їх звіримо, і ви підпишете договір на місці. Копія, підписана обома сторонами, надійде на пошту.",
    editHint:
      "Ви вже надіслали дані. До отримання автобудинку їх можна виправити й надіслати знову.",
    checkedTitle: "Дані перевірено",
    checkedBody:
      "Ваші дані звірено з документами. Договір підписується особисто під час отримання автобудинку.",
    kioskTitle: "Підписання договору оренди",
    kioskIntro: (n) =>
      `${n} звірив(ла) ваші дані з оригіналами документів. Прочитайте договір і акт видачі, потім підпишіть.`,
    checkedData: "Ваші дані (перевірено)",
    annexTitle: "Акт видачі (додаток I-A)",
    annexIntro:
      "Пробіг, пальне та стан автобудинку під час видачі. Номери на малюнку = пошкодження зі списку під ним.",
    kioskDoneTitle: "Дякуємо, ви підписали",
    kioskDoneBody:
      "Поверніть, будь ласка, пристрій. Договір, підписаний обома сторонами, надійде на пошту.",
    notOpen: "Ваші дані вже перевіряються. Напишіть нам, якщо потрібно щось змінити.",
    noEmail: "Не можу відкрити пошту зараз — підписати без коду",
    withCode: "Підтвердити кодом з пошти",
  },
  de: {
    intro:
      "Lies den Mietvertrag und fülle deine Daten aus. Du brauchst außerdem ein Foto deines Führerscheins und deines Reisepasses oder Personalausweises.",
    sendData: "Meine Daten senden",
    sending: "Wird gesendet...",
    sentTitle: "Daten gesendet",
    sentBody:
      "Danke. Bring zur Abholung deinen Original-Ausweis oder Reisepass und deinen Führerschein mit: Wir prüfen sie und du unterschreibst den Vertrag vor Ort. Die von beiden Seiten unterschriebene Kopie kommt per E-Mail.",
    editHint:
      "Du hast deine Daten schon gesendet. Bis zur Abholung kannst du sie korrigieren und erneut senden.",
    checkedTitle: "Daten geprüft",
    checkedBody:
      "Deine Daten wurden mit deinen Dokumenten geprüft. Der Vertrag wird bei der Abholung persönlich unterschrieben.",
    kioskTitle: "Unterschrift des Mietvertrags",
    kioskIntro: (n) =>
      `${n} hat deine Daten mit deinen Originaldokumenten geprüft. Lies den Vertrag und das Übergabeprotokoll und unterschreibe dann.`,
    checkedData: "Deine Daten (geprüft)",
    annexTitle: "Übergabeprotokoll (Anhang I-A)",
    annexIntro:
      "Kilometerstand, Tank und Zustand des Wohnmobils bei der Übergabe. Zahlen in der Zeichnung = Schäden in der Liste darunter.",
    kioskDoneTitle: "Danke, du hast unterschrieben",
    kioskDoneBody:
      "Bitte gib das Gerät zurück. Der von beiden Seiten unterschriebene Vertrag kommt per E-Mail.",
    notOpen: "Deine Daten werden bereits geprüft. Schreib uns, wenn du etwas ändern musst.",
    noEmail: "Ich kann meine E-Mails gerade nicht öffnen – ohne Code unterschreiben",
    withCode: "Mit einem Code aus meiner E-Mail bestätigen",
  },
  it: {
    intro:
      "Leggi il contratto di noleggio e compila i tuoi dati. Ti servirà anche una foto della patente e del passaporto o della carta d'identità.",
    sendData: "Invia i miei dati",
    sending: "Invio...",
    sentTitle: "Dati inviati",
    sentBody:
      "Grazie. Porta al ritiro il documento d'identità o il passaporto e la patente originali: li verifichiamo e firmi il contratto sul posto. Riceverai via email la copia firmata da entrambe le parti.",
    editHint: "Hai già inviato i tuoi dati. Puoi correggerli fino al ritiro e inviarli di nuovo.",
    checkedTitle: "Dati verificati",
    checkedBody:
      "I tuoi dati sono stati verificati con i documenti. Il contratto si firma di persona al ritiro.",
    kioskTitle: "Firma del contratto di noleggio",
    kioskIntro: (n) =>
      `${n} ha verificato i tuoi dati con i documenti originali. Leggi il contratto e il verbale di consegna, poi firma.`,
    checkedData: "I tuoi dati (verificati)",
    annexTitle: "Verbale di consegna (allegato I-A)",
    annexIntro:
      "Chilometri, carburante e stato del camper alla consegna. I numeri sul disegno = danni elencati sotto.",
    kioskDoneTitle: "Grazie, hai firmato",
    kioskDoneBody:
      "Restituisci il dispositivo, per favore. Riceverai via email il contratto firmato da entrambe le parti.",
    notOpen: "I tuoi dati sono già in verifica. Scrivici se devi cambiare qualcosa.",
    noEmail: "Non posso aprire l'email ora: firma senza codice",
    withCode: "Conferma con un codice dalla mia email",
  },
  nl: {
    intro:
      "Lees het huurcontract en vul je gegevens in. Je hebt ook een foto nodig van je rijbewijs en van je paspoort of identiteitskaart.",
    sendData: "Mijn gegevens sturen",
    sending: "Versturen...",
    sentTitle: "Gegevens verstuurd",
    sentBody:
      "Bedankt. Neem bij het ophalen je originele identiteitsbewijs of paspoort en rijbewijs mee: we controleren ze en je ondertekent het contract ter plekke. De door beide partijen ondertekende kopie komt per e-mail.",
    editHint:
      "Je hebt je gegevens al gestuurd. Tot het ophalen kun je ze corrigeren en opnieuw sturen.",
    checkedTitle: "Gegevens gecontroleerd",
    checkedBody:
      "Je gegevens zijn gecontroleerd met je documenten. Het contract wordt bij het ophalen persoonlijk ondertekend.",
    kioskTitle: "Ondertekening van het huurcontract",
    kioskIntro: (n) =>
      `${n} heeft je gegevens gecontroleerd met je originele documenten. Lees het contract en het overdrachtsrapport en onderteken daarna.`,
    checkedData: "Je gegevens (gecontroleerd)",
    annexTitle: "Overdrachtsrapport (bijlage I-A)",
    annexIntro:
      "Kilometerstand, brandstof en staat van de camper bij de overdracht. Nummers op de tekening = schade in de lijst eronder.",
    kioskDoneTitle: "Bedankt, je hebt ondertekend",
    kioskDoneBody:
      "Geef het apparaat terug, alsjeblieft. Het door beide partijen ondertekende contract komt per e-mail.",
    notOpen: "Je gegevens worden al gecontroleerd. Neem contact op als je iets moet wijzigen.",
    noEmail: "Ik kan mijn e-mail nu niet openen – ondertekenen zonder code",
    withCode: "Bevestigen met een code uit mijn e-mail",
  },
  pl: {
    intro:
      "Przeczytaj umowę najmu i wpisz swoje dane. Potrzebne będzie też zdjęcie prawa jazdy oraz paszportu lub dowodu osobistego.",
    sendData: "Wyślij moje dane",
    sending: "Wysyłanie...",
    sentTitle: "Dane wysłane",
    sentBody:
      "Dziękujemy. Na odbiór zabierz oryginał dowodu osobistego lub paszportu i oryginał prawa jazdy: sprawdzimy je i na miejscu podpiszesz umowę. Kopię podpisaną przez obie strony dostaniesz e-mailem.",
    editHint:
      "Twoje dane są już wysłane. Do dnia odbioru możesz je poprawić i wysłać ponownie.",
    checkedTitle: "Dane sprawdzone",
    checkedBody:
      "Porównaliśmy Twoje dane z dokumentami. Umowę podpisuje się osobiście przy odbiorze.",
    kioskTitle: "Podpisanie umowy najmu",
    kioskIntro: (n) =>
      `Twoje dane zostały porównane z oryginałami dokumentów (sprawdzenie: ${n}). Przeczytaj umowę i protokół wydania, a potem podpisz.`,
    checkedData: "Twoje dane (sprawdzone)",
    annexTitle: "Protokół wydania (załącznik I-A)",
    annexIntro:
      "Kilometry, paliwo i stan kampera przy wydaniu. Numery na rysunku = uszkodzenia z listy poniżej.",
    kioskDoneTitle: "Dziękujemy, umowa podpisana",
    kioskDoneBody:
      "Oddaj, proszę, urządzenie. Umowę podpisaną przez obie strony dostaniesz e-mailem.",
    notOpen: "Twoje dane są już sprawdzane. Jeśli chcesz coś zmienić, napisz do nas.",
    noEmail: "Nie mogę teraz otworzyć poczty: podpisz bez kodu",
    withCode: "Potwierdź kodem z mojego e-maila",
  },
  fr: {
    intro:
      "Lisez le contrat de location et remplissez vos données. Il vous faudra aussi une photo de votre permis de conduire et de votre passeport ou carte d'identité.",
    sendData: "Envoyer mes données",
    sending: "Envoi...",
    sentTitle: "Données envoyées",
    sentBody:
      "Merci. Apportez à la prise en charge les originaux de votre pièce d'identité ou passeport et de votre permis de conduire : nous les vérifions et vous signez le contrat sur place. Vous recevrez par email la copie signée par les deux parties.",
    editHint:
      "Vous avez déjà envoyé vos données. Vous pouvez les corriger jusqu'à la prise en charge et les renvoyer.",
    checkedTitle: "Données vérifiées",
    checkedBody:
      "Vos données ont été vérifiées avec vos documents. Le contrat se signe en personne au moment de la prise en charge.",
    kioskTitle: "Signature du contrat de location",
    kioskIntro: (n) =>
      `${n} a vérifié vos données avec vos documents originaux. Lisez le contrat et le procès-verbal de remise, puis signez.`,
    checkedData: "Vos données (vérifiées)",
    annexTitle: "Procès-verbal de remise (annexe I-A)",
    annexIntro:
      "Kilométrage, carburant et état du camping-car à la remise. Les numéros du dessin = dommages de la liste ci-dessous.",
    kioskDoneTitle: "Merci, vous avez signé",
    kioskDoneBody:
      "Rendez l'appareil, s'il vous plaît. Vous recevrez par email le contrat signé par les deux parties.",
    notOpen: "Vos données sont déjà en cours de vérification. Écrivez-nous si vous devez changer quelque chose.",
    noEmail: "Je ne peux pas ouvrir mes emails maintenant : signer sans code",
    withCode: "Confirmer avec un code reçu par email",
  },
};
