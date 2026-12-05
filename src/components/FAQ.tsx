import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus, Minus } from "lucide-react";
import { SectionHeader } from "./Fleet";
import { FAQ_ITEMS } from "@/data/faq";


export function FAQ() {
  const { t } = useTranslation();
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <section id="faq" className="py-24 sm:py-32 border-t border-border/40">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <SectionHeader title={t("faq.title")} />

        <div className="mt-10 divide-y divide-border/50 rounded-2xl border border-border/60 bg-surface">
          {FAQ_ITEMS.map((n, i) => {
            const open = openIdx === i;
            return (
              <div key={n}>
                <button
                  onClick={() => setOpenIdx(open ? null : i)}
                  aria-expanded={open}
                  aria-controls={`faq-a${n}`}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                >
                  <span className="font-display text-base sm:text-lg text-foreground">{t(`faq.q${n}`)}</span>
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary/15 text-primary">
                    {open ? <Minus className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                  </span>
                </button>
                {/* The answer is always in the HTML (search engines and the FAQPage schema need it);
                    closed answers are only collapsed with CSS. */}
                <div
                  id={`faq-a${n}`}
                  className={`grid transition-[grid-template-rows,opacity] duration-300 ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
                >
                  <div className="overflow-hidden" inert={!open || undefined}>
                    <p className="px-5 pb-5 text-sm text-muted-foreground leading-relaxed">{t(`faq.a${n}`)}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
