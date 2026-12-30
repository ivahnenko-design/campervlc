import { useEffect, useRef, useState, type ReactNode } from "react";
import { CheckCircle, ChevronsDown, ExternalLink } from "lucide-react";
import type { BlankPiece } from "../../shared/contract-blanks";

// Page size of the contract PDF in points (the blanks are in points, top-left origin).
const PW = 594.96;
const PH = 841.92;

// The whole contract shown on the signing page, page by page, before the form.
// The guest scrolls through it; reaching the end unlocks the form and is
// recorded (onRead), so nobody can say they never saw the contract.

type Lang = "es" | "en" | "ru" | "uk" | "de" | "it" | "nl" | "pl" | "fr";

const T: Record<
  Lang,
  {
    title: string;
    hint: string;
    progress: (p: number) => string;
    done: string;
    openPdf: string;
    page: string;
  }
> = {
  en: {
    title: "Read the contract",
    hint: "Tap a page to enlarge it.",
    progress: (p) => `Read ${p}% - scroll to the end`,
    done: "You have read the contract to the end",
    openPdf: "Open as PDF",
    page: "Page",
  },
  es: {
    title: "Lee el contrato",
    hint: "Toca una página para ampliarla.",
    progress: (p) => `Leído ${p}% - desplázate hasta el final`,
    done: "Has leído el contrato hasta el final",
    openPdf: "Abrir en PDF",
    page: "Página",
  },
  ru: {
    title: "Прочитайте договор",
    hint: "Нажмите на страницу, чтобы увеличить её.",
    progress: (p) => `Прочитано ${p}% — пролистайте до конца`,
    done: "Вы прочитали договор до конца",
    openPdf: "Открыть в PDF",
    page: "Страница",
  },
  uk: {
    title: "Прочитайте договір",
    hint: "Натисніть на сторінку, щоб збільшити її.",
    progress: (p) => `Прочитано ${p}% — прогорніть до кінця`,
    done: "Ви прочитали договір до кінця",
    openPdf: "Відкрити в PDF",
    page: "Сторінка",
  },
  de: {
    title: "Lies den Vertrag",
    hint: "Tippe auf eine Seite, um sie zu vergrößern.",
    progress: (p) => `${p}% gelesen - scrolle bis zum Ende`,
    done: "Du hast den Vertrag bis zum Ende gelesen",
    openPdf: "Als PDF öffnen",
    page: "Seite",
  },
  it: {
    title: "Leggi il contratto",
    hint: "Tocca una pagina per ingrandirla.",
    progress: (p) => `Letto ${p}% - scorri fino alla fine`,
    done: "Hai letto il contratto fino alla fine",
    openPdf: "Apri in PDF",
    page: "Pagina",
  },
  nl: {
    title: "Lees het contract",
    hint: "Tik op een pagina om hem te vergroten.",
    progress: (p) => `${p}% gelezen - scrol tot het einde`,
    done: "Je hebt het contract tot het einde gelezen",
    openPdf: "Openen als PDF",
    page: "Pagina",
  },
  pl: {
    title: "Przeczytaj umowę",
    hint: "Dotknij strony, żeby ją powiększyć.",
    progress: (p) => `Przeczytano ${p}% - przewiń do końca`,
    done: "Umowa przeczytana do końca",
    openPdf: "Otwórz jako PDF",
    page: "Strona",
  },
  fr: {
    title: "Lisez le contrat",
    hint: "Touchez une page pour l'agrandir.",
    progress: (p) => `Lu à ${p} % - faites défiler jusqu'à la fin`,
    done: "Vous avez lu le contrat jusqu'à la fin",
    openPdf: "Ouvrir en PDF",
    page: "Page",
  },
};

export function ContractPreview({
  preview,
  pdfPath,
  lang,
  read,
  onRead,
  fills,
  pageSlots,
}: {
  preview: { base: string; pages: number };
  pdfPath: string;
  lang: Lang;
  read: boolean;
  onRead: () => void;
  /** The guest's checked data written over the blanks, like the signed PDF. */
  fills?: BlankPiece[];
  /** A page drawn by the caller instead of the blank image (index from 0), e.g. the filled annex. */
  pageSlots?: Record<number, ReactNode>;
}) {
  const t = T[lang] || T.en;
  const boxRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(read ? 100 : 0);
  const fired = useRef(read);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const onScroll = () => {
      const max = box.scrollHeight - box.clientHeight;
      const p = max > 0 ? Math.min(100, Math.round((box.scrollTop / max) * 100)) : 100;
      setProgress((old) => Math.max(old, p));
      if (p >= 98 && !fired.current) {
        fired.current = true;
        onRead();
      }
    };
    box.addEventListener("scroll", onScroll, { passive: true });
    return () => box.removeEventListener("scroll", onScroll);
  }, [onRead]);

  const pages = Array.from(
    { length: preview.pages },
    (_, i) => `${preview.base}${String(i + 1).padStart(2, "0")}.webp`,
  );

  return (
    <section className="mt-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-semibold">{t.title}</h2>
        <a
          href={pdfPath}
          target="_blank"
          rel="noreferrer"
          className="flex shrink-0 items-center gap-1 text-xs text-primary underline underline-offset-2"
        >
          <ExternalLink className="h-3.5 w-3.5" /> {t.openPdf}
        </a>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{t.hint}</p>

      <div
        ref={boxRef}
        className="mt-3 h-[70vh] overflow-y-auto rounded-xl border border-border bg-neutral-200 p-2"
      >
        {pages.map((src, i) =>
          pageSlots?.[i] ? (
            <div key={src} className="mb-2 last:mb-0">
              {pageSlots[i]}
            </div>
          ) : (
            <a
              key={src}
              href={fills?.some((f) => f.page === i) ? pdfPath : src}
              target="_blank"
              rel="noreferrer"
              className="relative mb-2 block overflow-hidden last:mb-0"
              style={{ containerType: "inline-size" }}
            >
              <img
                src={src}
                alt={`${t.page} ${i + 1}`}
                loading={i < 2 ? "eager" : "lazy"}
                width={1075}
                height={1521}
                className="h-auto w-full rounded bg-white shadow"
              />
              {fills
                ?.filter((f) => f.page === i)
                .map((f, j) => {
                if (f.mark) {
                  // A damage mark on the drawing of the handover report.
                  const tone = f.old ? "#8c8c8c" : f.color || "#D92D20";
                  return (
                    <span
                      key={j}
                      className="absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white font-sans font-bold"
                      style={{
                        left: `${(f.x / PW) * 100}%`,
                        top: `${(f.top / PH) * 100}%`,
                        width: `${(11 / PW) * 100}cqw`,
                        height: `${(11 / PW) * 100}cqw`,
                        border: `${(1.1 / PW) * 100}cqw solid ${tone}`,
                        color: tone,
                        fontSize: `${(6.3 / PW) * 100}cqw`,
                      }}
                    >
                      {f.text}
                    </span>
                  );
                }
                if (f.rule) {
                  return (
                    <span
                      key={j}
                      className="absolute bg-neutral-300"
                      style={{
                        left: `${(f.x / PW) * 100}%`,
                        top: `${(f.top / PH) * 100}%`,
                        width: `${((f.maxX - f.x) / PW) * 100}%`,
                        height: "1px",
                      }}
                    />
                  );
                }
                  // Same fit as the PDF: 8.8 pt, smaller when the text is long.
                  const room = f.maxX - f.x;
                  const size = f.center
                    ? 8
                    : Math.max(5.5, Math.min(8.8, room / (f.text.length * 0.56)));
                  return (
                    <span key={j}>
                      {f.cover && (
                        <span
                          className="absolute bg-white"
                          style={{
                            left: `${((f.cover[0] - 0.5) / PW) * 100}%`,
                            top: `${(f.top / PH) * 100}%`,
                            width: `${((f.cover[1] - f.cover[0] + 1) / PW) * 100}%`,
                            height: `${((f.bottom - f.top) / PH) * 100}%`,
                          }}
                        />
                      )}
                      <span
                        className="absolute overflow-hidden whitespace-nowrap font-sans font-bold leading-none text-black"
                        style={{
                          left: `${(f.x / PW) * 100}%`,
                          top: `${((f.bottom - size * 1.05) / PH) * 100}%`,
                          width: `${((f.center ? f.maxX - f.x : room) / PW) * 100}%`,
                          textAlign: f.center ? "center" : undefined,
                          fontSize: `${(size / PW) * 100}cqw`,
                        }}
                      >
                        {f.text}
                      </span>
                    </span>
                  );
                })}
            </a>
          ),
        )}
      </div>

      <div className="mt-2">
        {read || progress >= 98 ? (
          <p className="flex items-center gap-1.5 text-sm font-medium text-green-500">
            <CheckCircle className="h-4 w-4" /> {t.done}
          </p>
        ) : (
          <>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full bg-primary transition-[width]"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
              <ChevronsDown className="h-3.5 w-3.5" /> {t.progress(progress)}
            </p>
          </>
        )}
      </div>
    </section>
  );
}
