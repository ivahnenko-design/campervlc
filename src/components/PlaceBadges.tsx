import { Droplet, Moon, Plug, Sun, Toilet, Waves } from "lucide-react";
import type { ServicePlace } from "@/data/service-places";
import type { PlacesText } from "./service-places-text";

export type BadgeFacts = Pick<
  ServicePlace,
  "overnight" | "night" | "water" | "grey" | "black" | "electricity"
>;

/** What a place offers, as short marks under its name (/mapa and the route pages). */
export function Badges({ p, pt }: { p: BadgeFacts; pt: PlacesText }) {
  const tag = "inline-flex items-center gap-1 rounded-full border px-2 py-0.5";
  const info = `${tag} border-sky-400/30 bg-sky-400/10 text-sky-200`;
  const price =
    p.overnight === "yes" && p.night !== null
      ? p.night === 0
        ? pt.free
        : `${p.night} ${pt.perNight}`
      : null;
  return (
    <p className="mt-1.5 flex flex-wrap gap-1 text-[11px]">
      {p.overnight === "yes" && (
        <span className={`${tag} border-emerald-400/30 bg-emerald-400/10 text-emerald-200`}>
          <Moon className="h-3 w-3" /> {pt.night}
        </span>
      )}
      {p.overnight === "day_only" && (
        <span className={`${tag} border-amber-400/40 bg-amber-400/10 text-amber-200`}>
          <Sun className="h-3 w-3" /> {pt.dayOnly}
        </span>
      )}
      {p.overnight === "no" && (
        <span className={`${tag} border-border/60 text-muted-foreground`}>{pt.noNight}</span>
      )}
      {p.water && (
        <span className={info}>
          <Droplet className="h-3 w-3" /> {pt.filters.water}
        </span>
      )}
      {p.grey && (
        <span className={info}>
          <Waves className="h-3 w-3" /> {pt.filters.grey}
        </span>
      )}
      {p.black && (
        <span className={info}>
          <Toilet className="h-3 w-3" /> {pt.filters.black}
        </span>
      )}
      {p.electricity && (
        <span className={info}>
          <Plug className="h-3 w-3" /> {pt.electricity}
        </span>
      )}
      {price && (
        <span className={`${tag} border-primary/40 bg-primary/10 text-foreground`}>{price}</span>
      )}
    </p>
  );
}
