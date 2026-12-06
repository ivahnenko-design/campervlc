// Builds the informative translations of the rental contract (clauses 1–17) for
// guests whose language is not Spanish or English: public/contracts/<v>/traduccion-<lang>.pdf,
// attached to the signed-contract email (shared/contract-fill-v9.js translationPdfPath).
//   node scripts/conditions-pdf.mjs        -> v10 (default): content/condiciones-web-<lang>.md as it is now
//   node scripts/conditions-pdf.mjs v9     -> v9: the same files as they were right before v10
//                                             (git b798090^: 5.3 = 7 working days, 3.4 = 30 minutes)
// The v8 set in public/contracts/v8/ (14 days in 5.3) is kept for contracts created before v9.
// Source: content/condiciones-web-<lang>.md (same clauses as the contract, checked
// against contract v8 on 2026-12-01; 5.3 of v9 and 3.4 of v10 updated since).
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
export const TRANSLATED = ["ru", "uk", "de", "it", "nl"];

// Which text each set is built from: null = the working tree, else a git revision.
const SOURCES = {
  v10: { version: "2026-12-v10", rev: null },
  v9: { version: "2026-12-v9", rev: "b798090^" },
};
const SET = process.argv[2] || "v10";
if (!SOURCES[SET]) throw new Error(`unknown set ${SET}; use ${Object.keys(SOURCES).join(" or ")}`);
const { version: VERSION, rev: REV } = SOURCES[SET];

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

function page(lang) {
  const file = `content/condiciones-web-${lang}.md`;
  const md = REV
    ? execFileSync("git", ["show", `${REV}:${file}`], { cwd: root, encoding: "utf8" })
    : readFileSync(join(root, file), "utf8");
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
${clausesHtml(md)}
</body></html>`;
}

const tmp = mkdtempSync(join(tmpdir(), "cond-pdf-"));
for (const lang of TRANSLATED) {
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
