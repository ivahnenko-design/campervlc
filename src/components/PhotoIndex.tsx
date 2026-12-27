// The lists of routes and guides in the new designs: a photo, the title and what is inside.
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ChevronLeft } from "lucide-react";
import type { ArticleImage } from "@/lib/content.functions";
import { routeCard } from "@/data/route-cards";
import { Img } from "@/components/Img";
import { useRouteFacts } from "@/components/home/parts";
import { homeText } from "@/components/home/home-text";

export interface IndexItem {
  slug: string;
  title: string;
  text: string;
  image?: ArticleImage;
}

export function PhotoIndex({
  kind,
  home,
  title,
  description,
  items,
}: {
  kind: "rutas" | "guias";
  home: string;
  title: string;
  description: string;
  items: IndexItem[];
}) {
  const { i18n } = useTranslation();
  return (
    <main className="mx-auto max-w-7xl px-4 pb-20 pt-28 sm:px-6 sm:pt-36 lg:px-8">
      <Link
        to="/"
        className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-muted-foreground hover:text-primary"
      >
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        {home}
      </Link>
      <h1 className="max-w-4xl font-display text-4xl leading-[1.05] sm:text-6xl">{title}</h1>
      <p className="mt-4 max-w-3xl text-lg text-muted-foreground">{description}</p>
      {kind === "rutas" && (
        <p className="mt-3 max-w-3xl text-muted-foreground">{homeText(i18n.language).priceNote}</p>
      )}
      <ul className="mt-10 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item, i) => (
          <li key={item.slug}>
            <Card kind={kind} slug={item.slug}>
              {item.image && (
                <span className="mb-3 block overflow-hidden rounded-xl">
                  <Img
                    src={item.image.src}
                    alt=""
                    loading={i < 3 ? "eager" : "lazy"}
                    sizes="(min-width: 1280px) 390px, (min-width: 640px) 50vw, 100vw"
                    className="aspect-[3/2] w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                </span>
              )}
              <h2 className="font-display text-xl leading-snug group-hover:underline">
                {item.title}
              </h2>
              {kind === "rutas" && <Facts slug={item.slug} />}
              <span className="mt-2 block text-muted-foreground">{item.text}</span>
            </Card>
            {item.image?.credit && <Credit image={item.image} />}
          </li>
        ))}
      </ul>
    </main>
  );
}

function Card({
  kind,
  slug,
  children,
}: {
  kind: "rutas" | "guias";
  slug: string;
  children: ReactNode;
}) {
  return kind === "rutas" ? (
    <Link to="/rutas/$slug" params={{ slug }} className="group block">
      {children}
    </Link>
  ) : (
    <Link to="/guias/$slug" params={{ slug }} className="group block">
      {children}
    </Link>
  );
}

function Facts({ slug }: { slug: string }) {
  const facts = useRouteFacts();
  const route = routeCard(slug);
  if (!route) return null;
  const f = facts(route);
  return (
    <span className="mt-1 block">
      <span className="flex flex-wrap gap-x-4 font-semibold">
        {route.nights && <span>{f.line}</span>}
        <span>{f.price}</span>
      </span>
      <span className="block text-sm text-muted-foreground">{f.covers}</span>
    </span>
  );
}

function Credit({ image }: { image: ArticleImage }) {
  const { i18n } = useTranslation();
  const text = `${homeText(i18n.language).photo}: ${image.credit}`;
  return (
    <p className="mt-1 text-[11px] text-muted-foreground">
      {image.creditUrl ? (
        <a
          href={image.creditUrl}
          target="_blank"
          rel="noopener noreferrer license"
          className="hover:text-primary"
        >
          {text}
        </a>
      ) : (
        text
      )}
    </p>
  );
}
