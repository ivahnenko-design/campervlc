// «Дизайн»: which look the public site wears. The owner can open any of them first: a
// cookie shows it in this browser only (src/lib/design.ts).
import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { DESIGNS, type SiteDesign } from "../../../shared/site-design.js";
import { DESIGN_NAMES } from "@/data/design-names";
import { setDesignPreview } from "@/lib/design";
import { AdminMenu, btn, btnPrimary, panel } from "./AdminNav";
import { ApiError, Dialog } from "./site-editing";

type Api = (path: string, init?: RequestInit) => Promise<Response>;
interface State {
  design: SiteDesign;
  changedAt: string | null;
  etag: string | null;
}

const say = (err: unknown) => {
  const code = err instanceof ApiError ? err.code : "";
  if (code === "changed")
    return "Дизайн уже сменили в другом окне. Показано, как сейчас: проверьте и повторите.";
  if (code === "unauthorized") return "Вход закончился. Обновите страницу и войдите снова.";
  return "Не получилось. Проверьте связь и попробуйте еще раз.";
};

export function DesignScreen({ api }: { api: Api }) {
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [asking, setAsking] = useState<SiteDesign | null>(null);
  const [busy, setBusy] = useState(false);

  const ask = useCallback(
    async (init?: RequestInit) => {
      const res = await api(init ? "" : "view=design", init);
      const data = await res.json().catch(() => ({}));
      if (!res.ok)
        throw new ApiError(res.status === 401 ? "unauthorized" : data.code || "", "", res.status);
      return data as State;
    },
    [api],
  );
  const load = useCallback(async () => {
    try {
      setState(await ask());
      setError("");
    } catch (err) {
      setError(say(err));
    }
  }, [ask]);
  useEffect(() => void load(), [load]);

  const switchOn = async (design: SiteDesign) => {
    setBusy(true);
    setError("");
    setDone("");
    try {
      setState(
        await ask({
          method: "POST",
          body: JSON.stringify({ action: "design_set", design, etag: state?.etag ?? null }),
        }),
      );
      setDesignPreview(null);
      setDone(`Включен «${DESIGN_NAMES[design].name}». Гости увидят его в течение пары минут.`);
    } catch (err) {
      const text = say(err);
      if (err instanceof ApiError && err.code === "changed") await load();
      setError(text);
    } finally {
      setBusy(false);
      setAsking(null);
    }
  };

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-4 pb-28 pt-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl">Дизайн сайта</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Меняется только внешний вид для гостей. Цены, брони, тексты маршрутов и админка остаются
            теми же. Вернуть прежний вид можно в любой момент.
          </p>
        </div>
        <AdminMenu />
      </div>
      <div aria-live="polite">
        {error && (
          <p className="mt-4 rounded-lg border border-destructive p-3 text-sm">
            {error}{" "}
            {!state && (
              <button
                type="button"
                onClick={() => void load()}
                className="min-h-11 font-semibold underline"
              >
                Повторить
              </button>
            )}
          </p>
        )}
        {done && <p className="mt-4 rounded-lg border border-emerald-500 p-3 text-sm">{done}</p>}
      </div>
      {!state && !error && <Loader2 className="mt-10 h-6 w-6 animate-spin" aria-label="Загрузка" />}
      {state && (
        <ul className="mt-5 grid gap-4 sm:grid-cols-2">
          {DESIGNS.map((id) => {
            const live = state.design === id;
            const { name, note } = DESIGN_NAMES[id];
            return (
              <li
                key={id}
                className={`${panel} flex flex-col ${live ? "outline-2 outline-primary" : ""}`}
              >
                <img
                  src={`/images/admin/design-${id}.jpg`}
                  alt={`Главная страница, дизайн «${name}»`}
                  width={960}
                  height={600}
                  loading="lazy"
                  className="h-auto w-full rounded-lg border border-border"
                />
                <h2 className="mt-3 text-lg font-semibold">
                  {name}
                  {live && (
                    <span className="ml-2 text-sm font-semibold text-emerald-500">
                      Сейчас на сайте
                    </span>
                  )}
                </h2>
                <p className="mb-4 mt-1 text-sm text-muted-foreground">{note}</p>
                <div className="mt-auto flex flex-wrap gap-2">
                  <a href="/" target="_blank" onClick={() => setDesignPreview(id)} className={btn}>
                    Посмотреть
                  </a>
                  {!live && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setAsking(id)}
                      className={btnPrimary}
                    >
                      Включить на сайте
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {asking && (
        <Dialog
          title={`Включить «${DESIGN_NAMES[asking].name}»?`}
          busy={busy}
          onClose={() => setAsking(null)}
        >
          <p className="text-sm">Все гости сайта увидят этот дизайн в течение пары минут.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void switchOn(asking)}
              className={btnPrimary}
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-label="Сохраняем" />
              ) : (
                "Включить"
              )}
            </button>
            <button type="button" disabled={busy} onClick={() => setAsking(null)} className={btn}>
              Отмена
            </button>
          </div>
        </Dialog>
      )}
    </main>
  );
}
