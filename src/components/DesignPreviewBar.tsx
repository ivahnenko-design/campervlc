// Only the owner sees it: the look opened with «Посмотреть» in the admin («Дизайн»).
import { useRouter } from "@tanstack/react-router";
import { setDesignPreview, useDesign, useDesignPreview } from "@/lib/design";
import { DESIGN_NAMES } from "@/data/design-names";
import { DESIGNS, type SiteDesign } from "../../shared/site-design.js";

export function DesignPreviewBar() {
  const router = useRouter();
  const design = useDesign();
  const on = useDesignPreview();
  if (!on) return null;
  const show = (next: SiteDesign | null) => {
    setDesignPreview(next);
    void router.invalidate();
  };
  return (
    <div
      lang="ru"
      className="fixed bottom-20 left-3 sm:bottom-3 z-[70] flex max-w-[calc(100vw-1.5rem)] flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-white/40 bg-[#08111b] px-3 py-1.5 font-sans text-sm text-white shadow-xl"
    >
      <label className="flex items-center gap-2">
        Только вам:
        <select
          value={design}
          onChange={(e) => show(e.target.value as SiteDesign)}
          className="min-h-11 rounded bg-[#08111b] font-semibold text-white"
        >
          {DESIGNS.map((d) => (
            <option key={d} value={d}>
              {DESIGN_NAMES[d].name}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        onClick={() => show(null)}
        className="min-h-11 font-semibold underline underline-offset-4"
      >
        Закрыть
      </button>
    </div>
  );
}
