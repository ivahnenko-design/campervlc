// The private terms of the two participants: opening shares, percents, cleaning fee.
// They are saved in the closed storage, never in the code.
import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import type { FinanceSettings } from "@/lib/admin-finance";
import { btn, btnPrimary, focusRing, madridToday } from "./AdminNav";

const field = `mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-base text-foreground ${focusRing}`;
/** "1 234,50" or "-20.5" */
const num = (s: string) => {
  const t = s.replace(/[\s\u00a0€%]/g, "").replace(",", ".");
  return /^-?\d+(\.\d{1,2})?$/.test(t) ? Number(t) : NaN;
};
const show = (n: number | undefined) => (n === undefined ? "" : String(n).replace(".", ","));

export function TermsDialog<V>({
  api,
  saved,
  vehicles,
  onClose,
  onSaved,
}: {
  api: (path: string, init?: RequestInit) => Promise<Response>;
  saved: FinanceSettings | null;
  vehicles: { id: string; name: string }[];
  onClose: () => void;
  onSaved: (view: V) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const last = saved?.terms.reduce((x, t) => (t.from > x.from ? t : x));
  const [f, setF] = useState<Record<string, string>>(() => ({
    a: saved?.names.a || "",
    b: saved?.names.b || "",
    startDate: saved?.startDate || madridToday(),
    from: madridToday(),
    openA: show(saved?.opening.a),
    openB: show(saved?.opening.b),
    sharedA: show(last?.sharedA ?? 50),
    ...Object.fromEntries(
      vehicles.flatMap((v) => {
        const t = last?.vehicles[v.id];
        return [
          [`in-${v.id}`, show(t?.incomeA)],
          [`ex-${v.id}`, show(t?.expenseA)],
          [`cl-${v.id}`, show(t?.cleaning ?? 0)],
        ];
      }),
    ),
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => dialog.current?.showModal(), []);

  const input = (key: string, label: string, type = "text") => (
    <label className="block text-sm text-muted-foreground">
      {label}
      <input
        className={field}
        type={type}
        max={type === "date" ? madridToday() : undefined}
        value={f[key]}
        onChange={(e) => setF({ ...f, [key]: e.target.value })}
        readOnly={busy}
        required
      />
    </label>
  );
  const [a, b] = [f.a.trim() || "первый", f.b.trim() || "второй"];

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await api("", {
        method: "POST",
        body: JSON.stringify({
          action: "finance_settings",
          startDate: f.startDate,
          from: f.from,
          names: { a: f.a, b: f.b },
          opening: { a: num(f.openA), b: num(f.openB) },
          sharedA: num(f.sharedA),
          vehicles: Object.fromEntries(
            vehicles.map((v) => [
              v.id,
              {
                incomeA: num(f[`in-${v.id}`]),
                expenseA: num(f[`ex-${v.id}`]),
                cleaning: num(f[`cl-${v.id}`]),
              },
            ]),
          ),
        }),
      });
      if (res.ok) return onSaved((await res.json()) as V);
      setError(
        res.status === 400
          ? "Проверьте числа: проценты от 0 до 100, не больше двух знаков после запятой. Даты не позже сегодняшней."
          : "Не сохранено. Нажмите «Сохранить» еще раз.",
      );
    } catch {
      setError("Нет ответа. Нажмите «Сохранить» еще раз.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="terms-title"
      onClose={() => dialog.current?.isConnected && onClose()}
      className="m-auto max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-lg overflow-y-auto rounded-2xl border border-border bg-card p-4 text-foreground backdrop:bg-black/60 sm:p-5"
    >
      <form onSubmit={save} className="space-y-4">
        <h2 id="terms-title" className="text-lg font-semibold">
          Условия деления
        </h2>
        <div className="grid grid-cols-2 items-end gap-3">
          {input("a", "Ваше имя")}
          {input("b", "Имя партнера")}
        </div>
        {input("startDate", "Считать операции с этого дня", "date")}
        <div className="grid grid-cols-2 items-end gap-3">
          {input("openA", `${a}: было на начало, €`)}
          {input("openB", `${b}: было на начало, €`)}
        </div>
        {vehicles.map((v) => (
          <fieldset key={v.id} className="border-t border-border pt-3">
            <legend className="pr-2 text-sm font-semibold">{v.name}</legend>
            <div className="grid grid-cols-3 items-end gap-3">
              {input(`in-${v.id}`, `Приход, ${a}, %`)}
              {input(`ex-${v.id}`, `Расход, ${a}, %`)}
              {input(`cl-${v.id}`, `Уборка, ${a}, €`)}
            </div>
          </fieldset>
        ))}
        <div className="border-t border-border pt-3">
          {input("sharedA", `Общие расходы, ${a}, %`)}
        </div>
        {saved && input("from", "Новые проценты действуют с", "date")}
        <p className="text-xs text-muted-foreground">
          Остальное до 100 % получает или платит {b}. Уборка вычитается из аренды до деления.
          {saved && " Новые проценты заменят все, что заданы на эту дату и позже."}
        </p>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={btn} onClick={onClose} disabled={busy}>
            Отмена
          </button>
          <button className={btnPrimary} disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {busy ? "Сохраняю…" : "Сохранить"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
