// One guide as visitors see it: the page /guias/<slug> and the preview in the admin.
import { ArrowRight } from "lucide-react";
import { Img } from "@/components/Img";
import { LinkedText } from "@/components/LinkedText";
import { RouteMap, hasRouteMap } from "@/components/RouteMap";
import { SeasonCalendar } from "@/components/SeasonCalendar";
import { ServicePlaces } from "@/components/ServicePlaces";
import { guidePhoto } from "@/data/guide-photos";
import type { Guide, GuidesUi } from "@/data/guides";
import type { PlaceFilter, Zone } from "@/data/service-places";
import { hrefWithLanguage, type LanguageCode } from "@/i18n/language";

// Guides that show the checked list of service points, with the filters on at opening.
const PLACES_LIST: Record<string, PlaceFilter[]> = {
  "areas-autocaravanas-valencia": [],
  "vaciar-aguas-autocaravana-valencia": ["black"],
  "pernoctar-autocaravana-normas": ["night"],
  "areas-autocaravanas-alicante": [],
};
const PLACES_ZONE: Record<string, Zone> = { "areas-autocaravanas-alicante": "alicante" };

export function GuideArticle({
  slug,
  lang,
  ui,
  guide,
}: {
  slug: string;
  lang: LanguageCode;
  ui: GuidesUi;
  guide: Guide;
}) {
  const hero = guidePhoto(guide.heroImage);
  return (
        <article>
          <h1 className="font-display text-3xl sm:text-5xl text-foreground leading-tight text-balance">
            {guide.h1}
          </h1>
          <p className="mt-3 text-xs text-muted-foreground">
            {ui.updated}: {guide.updated}
          </p>
          {hero && (
            <figure className="mt-8">
              <div className="w-full aspect-[16/9] overflow-hidden rounded-2xl border border-border/60">
                <Img
                  src={hero.src}
                  // The photo spans the 90% column; phones take the 960px copy.
                  sizes="(min-width: 1024px) 90vw, (min-width: 480px) 100vw, 300px"
                  alt={guide.h1}
                  width={hero.width}
                  height={hero.height}
                  loading="eager"
                  fetchPriority="high"
                  className="w-full h-full object-cover"
                />
              </div>
              {hero.credit && <PhotoCredit text={hero.credit} href={hero.creditUrl} />}
            </figure>
          )}
          <p className="mt-6 text-base sm:text-lg leading-relaxed text-muted-foreground">
            {guide.intro}
          </p>

          {slug === "mejor-epoca-autocaravana-valencia" && (
            <SeasonCalendar year={2027} lang={lang} />
          )}
          {hasRouteMap(slug) && (
            <div className="mt-10">
              <RouteMap slug={slug} lang={lang} area />
            </div>
          )}
          {PLACES_LIST[slug] && (
            <ServicePlaces lang={lang} zone={PLACES_ZONE[slug]} initial={PLACES_LIST[slug]} />
          )}

          {guide.sections.map((s) => {
            const photo = guidePhoto(s.image);
            return (
              <section key={s.h2} className="mt-12">
                <h2 className="font-display text-2xl sm:text-3xl text-foreground mb-4">{s.h2}</h2>
                {s.paragraphs.map((p) => (
                  <p key={p} className="mb-4 leading-relaxed text-foreground/85">
                    <LinkedText text={p} lang={lang} />
                  </p>
                ))}
                {s.list && s.list.length > 0 && (
                  <ul className="mt-2 list-disc space-y-1.5 pl-5 text-foreground/85 marker:text-primary/70">
                    {s.list.map((item) => (
                      <li key={item}>
                        <LinkedText text={item} lang={lang} />
                      </li>
                    ))}
                  </ul>
                )}
                {s.links && s.links.length > 0 && (
                  <ul className="mt-4 space-y-1.5">
                    {s.links.map((l) => (
                      <li key={l.href}>
                        <a
                          href={hrefWithLanguage(l.href, lang)}
                          className="inline-flex items-center gap-1.5 text-primary underline-offset-4 hover:underline"
                        >
                          <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                          {l.text}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
                {photo && (
                  <figure className="mt-6">
                    <div className="w-full aspect-[16/9] overflow-hidden rounded-2xl border border-border/60">
                      <Img
                        src={photo.src}
                        sizes="(min-width: 768px) 768px, 100vw"
                        alt={s.h2}
                        width={photo.width}
                        height={photo.height}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    {photo.credit && <PhotoCredit text={photo.credit} href={photo.creditUrl} />}
                  </figure>
                )}
              </section>
            );
          })}

          <section className="mt-14">
            <h2 className="font-display text-2xl sm:text-3xl text-foreground mb-5">
              {ui.faqTitle}
            </h2>
            <div className="space-y-3">
              {guide.faq.map((f) => (
                <details
                  key={f.q}
                  className="group rounded-xl border border-border/60 bg-surface p-4"
                >
                  <summary className="cursor-pointer font-medium text-foreground">{f.q}</summary>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.a}</p>
                </details>
              ))}
            </div>
          </section>

          <div className="mt-16 rounded-2xl border border-primary/30 bg-gradient-to-br from-primary/5 via-surface to-coral/5 p-8 text-center">
            <p className="mb-6 text-muted-foreground">{guide.cta.text}</p>
            <a
              href={hrefWithLanguage(bookingPath(slug), lang)}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground glow-amber hover:brightness-110 transition"
            >
              {guide.cta.button} <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </article>
  );
}

/** A guide about one city opens the calendar of the camper handed over there; the others keep the guest's city. */
function bookingPath(slug: string) {
  if (slug.includes("alicante")) return "/?city=alicante#booking";
  // The rules guide invites to rent in Valencia, though its address does not say so.
  if (slug.includes("valencia") || slug === "pernoctar-autocaravana-normas") return "/?city=valencia#booking";
  return "/#booking";
}

function PhotoCredit({ text, href }: { text: string; href?: string }) {
  const cls = "mt-2 text-right text-[11px] text-muted-foreground";
  const label = `Foto: ${text}`;
  return href ? (
    <figcaption className={cls}>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer license"
        className="hover:text-primary"
      >
        {label}
      </a>
    </figcaption>
  ) : (
    <figcaption className={cls}>{label}</figcaption>
  );
}
