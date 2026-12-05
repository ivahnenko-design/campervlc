import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ChevronLeft } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ConditionsDocument } from "@/components/ConditionsDocument";
import { resolveLanguage } from "@/i18n/language";
import { fetchConditionsPage } from "@/lib/content.functions";

export const Route = createFileRoute("/condiciones")({
  // The conditions in the page's language, read on the server with the head
  // (title, description, canonical, hreflang) built there.
  loader: () => fetchConditionsPage({ data: { lang: resolveLanguage() } }),
  head: ({ loaderData }) => loaderData?.head ?? {},
  component: ConditionsPage,
});

function ConditionsPage() {
  const { t } = useTranslation();
  const { markdown } = Route.useLoaderData();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main className="mx-auto max-w-3xl px-4 py-24 sm:px-6 sm:py-32 lg:px-8">
        <Link
          to="/"
          className="mb-8 inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ChevronLeft className="h-4 w-4" />
          {t("conditions.back")}
        </Link>
        <ConditionsDocument markdown={markdown} tocTitle={t("conditions.toc")} />
      </main>
      <Footer />
    </div>
  );
}
