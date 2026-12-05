// Client entry (TanStack Start picks up src/client.tsx): the default one, plus loading
// the page's interface language before hydration. Translations are no longer in the
// main bundle (src/i18n/index.ts), and React must not hydrate before they are there.
import { StrictMode, startTransition } from "react";
import { hydrateRoot } from "react-dom/client";
import { StartClient } from "@tanstack/react-start/client";
import { loadPageLanguage } from "./i18n";

void loadPageLanguage().then(() => {
  startTransition(() => {
    hydrateRoot(
      document,
      <StrictMode>
        <StartClient />
      </StrictMode>,
    );
  });
});
