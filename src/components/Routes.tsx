import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import { ArrowRight, Clock } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { SectionHeader } from "./Fleet";
import { RoutesOverviewMap } from "./RoutesOverviewMap";
import type { Lang } from "@/data/routes-content";

const ROUTES = [
  { id: "r1", gradient: "from-amber-500/30 to-rose-500/20", slug: "costa-blanca", photo: "/images/routes/costa-blanca-hero.jpg" },
  { id: "r2", gradient: "from-coral/40 to-primary/20", slug: "pais-vasco", photo: "/images/routes/hero-pais-vasco.jpg" },
  { id: "r3", gradient: "from-violet-500/30 to-indigo-500/20", slug: "andalucia", photo: "/images/routes/hero-andalucia.jpg" },
  { id: "r4", gradient: "from-pink-400/30 to-cyan-500/20", slug: "valencia-barcelona", photo: "/images/routes/hero-valencia-barcelona.jpg" },
  { id: "r8", gradient: "from-emerald-500/30 to-sky-500/20", slug: "costa-cantabrica", photo: "/images/routes/costa-cantabrica-hero.jpg" as string | undefined },
  { id: "r6", gradient: "from-sky-500/30 to-emerald-500/20", slug: "portugal-norte", photo: "/images/routes/portugal-norte-hero.jpg" as string | undefined },
  { id: "r7", gradient: "from-amber-400/30 to-sky-500/20", slug: "portugal-sur", photo: "/images/routes/portugal-sur-hero.jpg" as string | undefined },
  { id: "r9", gradient: "from-sky-400/30 to-indigo-500/25", slug: "andorra-francia", photo: "/images/routes/andorra-hero.jpg" as string | undefined },
  { id: "r5", gradient: "from-fuchsia-500/30 to-amber-400/20", slug: "festivales-2027", photo: "/images/routes/festivales-2027-hero.jpg" as string | undefined },
] as const;

export function Routes() {
  const { t, i18n } = useTranslation();
  const lang = (i18n.language?.slice(0, 2) || "es") as Lang;
  // Routes that have a map, in the order of the cards.
  const names = Object.fromEntries(ROUTES.filter((r) => r.slug !== "festivales-2027").map((r) => [r.slug, t(`routes.${r.id}_name`)]));
  return (
    <section id="routes" className="py-24 sm:py-32 border-t border-border/40">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeader title={t("routes.title")} subtitle={t("routes.subtitle")} />

        <RoutesOverviewMap lang={lang} names={names} />

        <div className="mt-12 grid gap-5 sm:grid-cols-2">
          {ROUTES.map((r, i) => (
            <motion.article
              key={r.id}
              initial={{ y: 24 }}
              whileInView={{ y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: i * 0.05 }}
              className={`relative overflow-hidden rounded-2xl border border-border/60 bg-gradient-to-br ${r.gradient} bg-surface p-6 sm:p-8 ${r.photo ? "min-h-[260px] flex flex-col justify-end" : ""}`}
            >
              {r.photo && (
                <>
                  <img src={r.photo} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-t from-background via-background/75 to-background/10" />
                </>
              )}
              <div className="relative">
              <div className="flex items-center gap-3">
                <h3 className="font-display text-2xl text-foreground">{t(`routes.${r.id}_name`)}</h3>
                <span className="inline-flex items-center gap-1 rounded-full bg-background/60 px-2.5 py-0.5 text-xs text-foreground/80">
                  <Clock className="h-3 w-3" />{t(`routes.${r.id}_dur`)}{" "}
                  {t(`routes.${r.id}_unit`, { defaultValue: t("routes.days") })}
                </span>
              </div>
              <p className="mt-2 text-sm text-foreground/80">{t(`routes.${r.id}_high`)}</p>
              <p className="mt-3 italic text-muted-foreground">"{t(`routes.${r.id}_tag`)}"</p>
              {r.slug ? (
                <Link
                  to="/rutas/$slug"
                  params={{ slug: r.slug }}
                  className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:gap-2.5 transition-all"
                >
                  {t("routes.view")} <ArrowRight className="h-4 w-4" />
                </Link>
              ) : (
                <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-primary/50 cursor-default">
                  {t("routes.view")} <ArrowRight className="h-4 w-4" />
                </span>
              )}
              </div>
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  );
}
