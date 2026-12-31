// Builds the informative translations of the rental contract (clauses 1–17) for
// guests whose language is not Spanish or English: public/contracts/<v>/traduccion-<lang>.pdf,
// attached to the signed-contract email (shared/contract-fill-v9.js translationPdfPath).
//   node scripts/conditions-pdf.mjs        -> v10 (default): content/condiciones-web-<lang>.md before 3f7db16 (7.2),
//                                             with the later wording of the excess (EXCESS below)
//   node scripts/conditions-pdf.mjs v10-knaus -> v10 for the Knaus (alc-partner): 200 km per night in 3.1,
//                                             height from the technical sheet in 6.4 (KNAUS below)
//   node scripts/conditions-pdf.mjs v9     -> v9: the same files as they were right before v10
//                                             (git b798090^: 5.3 = 7 working days, 3.4 = 30 minutes)
// The v8 set in public/contracts/v8/ (14 days in 5.3) is kept for contracts created before v9.
// Source: content/condiciones-web-<lang>.md (same clauses as the contract, checked
// against contract v8 on 2026-12-01; 5.3 of v9 and 3.4 of v10 updated since).
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { kmPerNightFor } from "../shared/pricing.js";

const root = new URL("..", import.meta.url).pathname;
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
export const TRANSLATED = ["ru", "uk", "de", "it", "nl", "pl", "fr"];

// Which text each set is built from: a git revision.
// 3f7db16 added the Portugal card hold and snow chains to the website conditions (7.2); the Spanish
// v10 blanks do not have them, so the v10 translations must not either.
const SOURCES = {
  v10: { version: "2026-12-v10", rev: "3f7db16^" },
  v9: { version: "2026-12-v9", rev: "b798090^" },
  "v10-knaus": { version: "2026-12-v10", rev: "3f7db16^", knaus: true },
};

// The Knaus blank (scripts/contract-v9/build.py v10-knaus) differs from the McLouis one in what
// describes the camper. In the clauses translated here: 3.1 (200 km per night included; the
// options are not listed; base vehicle instead of chassis-cab; one gas bottle for the hob), 6.4 (height)
// 12.5 (equipment: the one listed in annex I-A) and the living-area air conditioning, which the
// Knaus does not have (compensation table and 12.5).
const KM = kmPerNightFor("alc-partner"); // 200 (shared/pricing.js)
const KNAUS = {
  ru: [
    ["Отопление (с 1 октября по 30 апреля) или кондиционер жилого модуля (с 1 мая по 30 сентября)", "Отопление (с 1 октября по 30 апреля)"],
    ["(отопление, кондиционер, плита,", "(отопление, плита,"],
    ["кемпинговый стол и стулья, три пляжных стула, пляжный зонт, маркиза, Smart TV, кухонная утварь, подушки и одеяла.", "перечисленное в Акте передачи (Приложение I-A)."],
    ["гарантия мобильности производителя шасси с кабиной; два газовых баллона;", "гарантия мобильности производителя базового автомобиля; один газовый баллон для плиты;"],
    ["пробег 100 км за каждую ночь аренды", `пробег ${KM} км за каждую ночь аренды`],
    [" (200 км за ночь или безлимитный пробег)", ""],
    ["под сооружениями высотой менее 3,30 м", "под сооружениями ниже высоты транспортного средства, указанной в его техническом паспорте,"],
  ],
  uk: [
    ["Опалення (з 1 жовтня по 30 квітня) або кондиціонер житлового модуля (з 1 травня по 30 вересня)", "Опалення (з 1 жовтня по 30 квітня)"],
    ["(опалення, кондиціонер, плита,", "(опалення, плита,"],
    ["кемпінговий стіл і стільці, три пляжні крісла, пляжна парасолька, маркіза, Smart TV, кухонне приладдя, подушки та ковдри.", "перелічене в Акті передачі (Додаток I-A)."],
    ["гарантію мобільності від виробника шасі з кабіною; два газові балони;", "гарантію мобільності від виробника базового автомобіля; один газовий балон для плити;"],
    ["пробіг 100 км за кожну ніч оренди", `пробіг ${KM} км за кожну ніч оренди`],
    [" (200 км за ніч або необмежений пробіг)", ""],
    ["під спорудами висотою менше 3,30 м", "під спорудами, нижчими за висоту транспортного засобу, зазначену в його технічному паспорті,"],
  ],
  de: [
    ["Heizung (vom 1. Oktober bis 30. April) oder Klimaanlage des Wohnaufbaus (vom 1. Mai bis 30. September)", "Heizung (vom 1. Oktober bis 30. April)"],
    ["(Heizung, Klimaanlage, Küche,", "(Heizung, Küche,"],
    ["Campingtisch und Campingstühle, drei Strandstühle, Sonnenschirm, Markise, Smart-TV, Küchenutensilien, Kopfkissen und Decken.", "die im Übergabeprotokoll (Anlage I-A) aufgeführte."],
    ["Mobilitätsgarantie des Herstellers des Fahrgestells mit Fahrerhaus; zwei Gasflaschen;", "Mobilitätsgarantie des Herstellers des Basisfahrzeugs; eine Gasflasche für den Herd;"],
    ["100 km pro Mietnacht", `${KM} km pro Mietnacht`],
    [" (200 km pro Nacht oder unbegrenzte Kilometer)", ""],
    ["Durchfahrten mit einer Höhe von weniger als 3,30 m", "Durchfahrten, die niedriger als die im Datenblatt angegebene Fahrzeughöhe sind,"],
  ],
  it: [
    ["Riscaldamento (dal 1 ottobre al 30 aprile) o aria condizionata della cellula (dal 1 maggio al 30 settembre)", "Riscaldamento (dal 1 ottobre al 30 aprile)"],
    ["(riscaldamento, aria condizionata, cucina,", "(riscaldamento, cucina,"],
    ["tavolo e sedie da campeggio, tre sedie da spiaggia, ombrellone, tendalino, Smart TV, stoviglie e utensili da cucina, cuscini e coperte.", "quella elencata nel Verbale di consegna (Allegato I-A)."],
    ["garanzia di mobilità del costruttore del telaio cabinato; due bombole di gas;", "garanzia di mobilità del costruttore del veicolo base; una bombola di gas per i fornelli;"],
    ["chilometraggio di 100 km per notte", `chilometraggio di ${KM} km per notte`],
    [" (200 km per notte o chilometraggio illimitato)", ""],
    ["passaggi di altezza inferiore a 3,30 m", "passaggi di altezza inferiore a quella del veicolo indicata nella sua scheda tecnica"],
  ],
  nl: [
    ["Verwarming (van 1 oktober tot 30 april) of airconditioning van de woonopbouw (van 1 mei tot 30 september)", "Verwarming (van 1 oktober tot 30 april)"],
    ["(verwarming, airconditioning, kooktoestel,", "(verwarming, kooktoestel,"],
    ["campingtafel en -stoelen, drie strandstoelen, parasol, luifel, smart-tv, keukengerei, kussens en dekens.", "de uitrusting vermeld in het overdrachtsrapport (bijlage I-A)."],
    ["mobiliteitsgarantie van de fabrikant van het chassis-cabine; twee gasflessen;", "mobiliteitsgarantie van de fabrikant van het basisvoertuig; één gasfles voor het kooktoestel;"],
    ["100 km per huurnacht", `${KM} km per huurnacht`],
    [" (200 km per nacht of onbeperkt aantal kilometers)", ""],
    ["met een hoogte van minder dan 3,30 m", "die lager zijn dan de voertuighoogte op het technische gegevensblad"],
  ],
  pl: [
    ["Ogrzewanie (od 1 października do 30 kwietnia) lub klimatyzacja części mieszkalnej (od 1 maja do 30 września)", "Ogrzewanie (od 1 października do 30 kwietnia)"],
    ["(ogrzewanie, klimatyzacja, kuchenka,", "(ogrzewanie, kuchenka,"],
    ["stół i krzesła kempingowe, trzy krzesła plażowe, parasol, markiza, Smart TV, naczynia i przybory kuchenne, poduszki i koce. Są przekazywane razem z pojazdem; za ich utratę lub zniszczenie,", "wymienione w protokole wydania (załącznik I-A). Jest przekazywane razem z pojazdem; za jego utratę lub zniszczenie,"],
    ["gwarancję mobilności producenta podwozia z kabiną; dwie butle gazowe;", "gwarancję mobilności producenta pojazdu bazowego; jedną butlę gazową do kuchenki;"],
    ["limit 100 km za każdą noc najmu", `limit ${KM} km za każdą noc najmu`],
    [" (200 km za noc lub kilometry bez limitu)", ""],
    ["przejazdy o wysokości mniejszej niż 3,30 m", "przejazdy niższe niż wysokość pojazdu podana w jego karcie technicznej"],
  ],
  fr: [
    ["Chauffage (du 1er octobre au 30 avril) ou climatisation de la cellule (du 1er mai au 30 septembre)", "Chauffage (du 1er octobre au 30 avril)"],
    ["(chauffage, climatisation, cuisine,", "(chauffage, cuisine,"],
    ["table et chaises de camping, trois chaises de plage, parasol, store, Smart TV, ustensiles de cuisine et vaisselle, oreillers et couvertures. Ils sont mis à disposition avec le véhicule ; leur perte ou leur casse imputable au Locataire est payée à leur valeur", "celui indiqué dans le procès-verbal de remise (annexe I-A). Il est mis à disposition avec le véhicule ; sa perte ou sa casse imputable au Locataire est payée à sa valeur"],
    ["la garantie de mobilité du constructeur du châssis-cabine ; deux bouteilles de gaz ;", "la garantie de mobilité du constructeur du véhicule de base ; une bouteille de gaz pour la cuisson ;"],
    ["kilométrage de 100 km par nuit", `kilométrage de ${KM} km par nuit`],
    [" (200 km par nuit ou kilométrage illimité)", ""],
    ["passages d'une hauteur inférieure à 3,30 m", "passages plus bas que la hauteur du véhicule indiquée sur sa fiche technique"],
  ],
};
/** Polish and French came after 3f7db16, so git has no earlier text of theirs: the two sentences
 *  of 7.2 that the signed v10 contract does not have are cut from the current one. */
const NOT_IN_V10 = {
  pl: " Przy wydaniu blokuje się ponadto na karcie 100 € jako zabezpieczenie tych opłat; blokadę zwalnia się po wykazaniu zapłaty. Od 1 listopada do 31 marca na wyjazd do Francji lub Andory obowiązkowy jest wynajem łańcuchów śniegowych (40 € plus VAT za podróż).",
  fr: " Lors de la remise, 100 € supplémentaires sont bloqués sur la carte en garantie de ces péages ; ils sont libérés sur justification de leur paiement. Du 1er novembre au 31 mars, pour voyager en France ou en Andorre, la location des chaînes à neige est obligatoire (40 € plus TVA par voyage).",
};
/** The excess is per damage item, as in the Spanish 11.1 (owner, 2026-12-31). The texts taken from
 *  git still say "per claim"; Polish and French come from the working tree, already corrected. */
const EXCESS = {
  de: [["900 € je Schadenmeldung (Ziff. 11)", "900 € je Schadenposition (Ziff. 11)"]],
  ru: [
    ["900 € за каждый страховой случай (п. 11)", "900 € за каждую позицию ущерба (п. 11)"],
    [
      "за каждый страховой случай (отдельную позицию ущерба), определённый экспертом страховщика (страховщик считает отдельным случаем каждый удар",
      "за каждую позицию ущерба, определённую экспертом страховщика (страховщик считает отдельной позицией каждый удар",
    ],
  ],
};
const SET = process.argv[2] || "v10";
if (!SOURCES[SET]) throw new Error(`unknown set ${SET}; use ${Object.keys(SOURCES).join(" or ")}`);
const { version: VERSION, rev: REV, knaus: IS_KNAUS = false } = SOURCES[SET];

const HEAD = {
  ru: {
    title: "Договор аренды автодома без водителя — информационный перевод",
    note: `Информационный перевод договора аренды Camper Retreat S.L. (версия ${VERSION}). Юридическую силу имеет подписанный договор; при любом расхождении действует испанский текст (п. 17). Цены, даты и данные сторон — в подписанном договоре.`,
  },
  uk: {
    title: "Договір оренди автобудинку без водія — інформаційний переклад",
    note: `Інформаційний переклад договору оренди Camper Retreat S.L. (версія ${VERSION}). Юридичну силу має підписаний договір; у разі будь-якої розбіжності діє іспанський текст (п. 17). Ціни, дати й дані сторін — у підписаному договорі.`,
  },
  de: {
    title: "Mietvertrag für ein Wohnmobil ohne Fahrer — informative Übersetzung",
    note: `Informative Übersetzung des Mietvertrags der Camper Retreat S.L. (Version ${VERSION}). Rechtlich gilt der unterschriebene Vertrag; bei Abweichungen gilt der spanische Text (Ziff. 17). Preise, Daten und Angaben der Parteien stehen im unterschriebenen Vertrag.`,
  },
  it: {
    title: "Contratto di noleggio di camper senza conducente — traduzione informativa",
    note: `Traduzione informativa del contratto di noleggio di Camper Retreat S.L. (versione ${VERSION}). Fa fede il contratto firmato; in caso di discrepanza prevale il testo spagnolo (punto 17). Prezzi, date e dati delle parti sono nel contratto firmato.`,
  },
  nl: {
    title: "Huurcontract voor een camper zonder chauffeur — informatieve vertaling",
    note: `Informatieve vertaling van het huurcontract van Camper Retreat S.L. (versie ${VERSION}). Het ondertekende contract is rechtsgeldig; bij verschillen geldt de Spaanse tekst (art. 17). Prijzen, data en gegevens van de partijen staan in het ondertekende contract.`,
  },
  pl: {
    title: "Umowa najmu kampera bez kierowcy: tłumaczenie informacyjne",
    note: `Tłumaczenie informacyjne umowy najmu Camper Retreat S.L. (wersja ${VERSION}). Moc prawną ma podpisana umowa; w razie rozbieżności obowiązuje tekst hiszpański (pkt 17). Ceny, daty i dane stron znajdują się w podpisanej umowie.`,
  },
  fr: {
    title: "Contrat de location de camping-car sans chauffeur : traduction informative",
    note: `Traduction informative du contrat de location de Camper Retreat S.L. (version ${VERSION}). Seul le contrat signé fait foi ; en cas de divergence, le texte espagnol prévaut (art. 17). Les prix, les dates et les coordonnées des parties figurent dans le contrat signé.`,
  },
};

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const inline = (s) =>
  esc(s)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1");

/** The clauses only (from "### 1." to the end): no prices or tariffs that change. */
function clausesHtml(md) {
  const lines = md.split("\n");
  const start = lines.findIndex((l) => /^###\s+1\./.test(l));
  if (start < 0) throw new Error("clause 1 not found");
  const out = [];
  let para = [];
  let list = null;
  const flush = () => {
    if (para.length) out.push(`<p>${inline(para.join(" "))}</p>`);
    para = [];
    if (list) out.push(`<ul>${list.map((i) => `<li>${inline(i)}</li>`).join("")}</ul>`);
    list = null;
  };
  for (const raw of lines.slice(start)) {
    const l = raw.trim();
    if (!l) {
      flush();
      continue;
    }
    if (/^##+\s/.test(l)) {
      flush();
      out.push(`<h2>${inline(l.replace(/^##+\s+/, ""))}</h2>`);
    } else if (/^[-*]\s/.test(l)) {
      if (para.length) {
        out.push(`<p>${inline(para.join(" "))}</p>`);
        para = [];
      }
      (list ||= []).push(l.replace(/^[-*]\s+/, ""));
    } else if (/^>/.test(l)) {
      flush();
      out.push(`<p class="q">${inline(l.replace(/^>\s*/, ""))}</p>`);
    } else if (/^\|/.test(l)) {
      continue; // tables are price summaries, not clauses
    } else {
      // Every numbered clause (3.3., 8.2. …) starts its own paragraph.
      if (list || /^\d+\.\d+\.\s/.test(l)) flush();
      para.push(l);
    }
  }
  flush();
  return out.join("\n");
}

function withoutLater(md, lang) {
  if (SET === "v9" || md.split(NOT_IN_V10[lang]).length !== 2) throw new Error(`${lang}: no text for ${SET}`);
  return md.replace(NOT_IN_V10[lang], "");
}

function page(lang) {
  const file = `content/condiciones-web-${lang}.md`;
  const md = NOT_IN_V10[lang]
    ? withoutLater(readFileSync(join(root, file), "utf8"), lang)
    : REV
    ? execFileSync("git", ["show", `${REV}:${file}`], { cwd: root, encoding: "utf8" })
    : readFileSync(join(root, file), "utf8");
  let text = md;
  for (const [a, b] of (SET !== "v9" && EXCESS[lang]) || []) {
    if (text.split(a).length !== 2) throw new Error(`${lang}: "${a}" must occur once`);
    text = text.replace(a, b);
  }
  if (IS_KNAUS) {
    // Only in the clauses (the price tables above them are not printed).
    const at = text.search(/^###\s+1\./m);
    let clauses = text.slice(at);
    for (const [a, b] of KNAUS[lang]) {
      if (clauses.split(a).length !== 2) throw new Error(`${lang}: "${a}" must occur once in the clauses`);
      clauses = clauses.replace(a, b);
    }
    text = text.slice(0, at) + clauses;
  }
  const h = HEAD[lang];
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${esc(h.title)}</title>
<style>
@page { size: A4; margin: 16mm 16mm 18mm; }
body { font-family: Georgia, "Times New Roman", serif; font-size: 9.6pt; line-height: 1.38; color: #111; }
h1 { font-size: 14pt; margin: 0 0 4pt; }
.org { font-size: 8.5pt; color: #444; margin: 0 0 8pt; }
.note { border: 1.2pt solid #b45309; background: #fff7ed; padding: 7pt 9pt; font-size: 9pt; margin: 0 0 12pt; }
h2 { font-size: 10.5pt; margin: 11pt 0 4pt; page-break-after: avoid; }
p { margin: 0 0 5pt; text-align: justify; }
ul { margin: 0 0 6pt 14pt; padding: 0; }
li { margin: 0 0 2pt; }
.q { font-style: italic; color: #444; }
</style></head><body>
<h1>${esc(h.title)}</h1>
<p class="org">CAMPER RETREAT S.L. · CIF B56742075 · Calle Donoso Cortés 26, 5.º izq., 03012 Alicante · campervlc.com</p>
<div class="note">${esc(h.note)}</div>
${clausesHtml(text)}
</body></html>`;
}

const tmp = mkdtempSync(join(tmpdir(), "cond-pdf-"));
// Optional: only these languages, `node scripts/conditions-pdf.mjs v10 pl fr`.
const ONLY = process.argv.slice(3);
for (const lang of TRANSLATED.filter((l) => !ONLY.length || ONLY.includes(l))) {
  const html = join(tmp, `${lang}.html`);
  writeFileSync(html, page(lang));
  const out = join(root, "public", "contracts", SET, `traduccion-${lang}.pdf`);
  execFileSync(
    CHROME,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-pdf-header-footer",
      `--print-to-pdf=${out}`,
      `file://${html}`,
    ],
    { stdio: "ignore" },
  );
  console.log("written", out);
}
