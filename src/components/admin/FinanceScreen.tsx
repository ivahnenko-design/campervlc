// "Финансы" (owner only): what came in and went out in one month. Expenses and the
// payouts from Yescapa are typed in here; everything else comes from the orders.
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Loader2, Plus } from "lucide-react";
import { parseAmount } from "../../../shared/amount.js";
import {
  financeCsv,
  movesOf,
  shiftMonth,
  totalsOf,
  type Move,
  type Waiting,
} from "@/lib/admin-finance";
import { btn, btnPrimary, fmtDate, fmtRange, focusRing, madridToday, panel } from "./AdminNav";

type Api = (path: string, init?: RequestInit) => Promise<Response>;
interface View {
  rows: Move[];
  waiting: Waiting[];
  mismatch: string[];
}
export interface FinanceFilter {
  /** "2026-12"; empty: this month. */
  month: string;
  /** "" = all */
  vehicleId: string;
}
interface Vehicle {
  id: string;
  name: string;
}

const field = `mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-base text-foreground ${focusRing}`;
const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");

const ERROR: Record<string, string> = {
  bad_amount: "Проверьте сумму: больше нуля, не больше двух знаков после запятой.",
  bad_date: "Проверьте дату: она не может быть позже сегодняшней.",
  no_text: "Напишите, за что расход.",
  already_paid: "Выплата по этой аренде уже вписана. Закройте окно и обновите страницу.",
  already_saved:
    "Первая запись уже сохранена, новые данные не записаны. Закройте окно и обновите страницу.",
};

const monthTitle = (month: string) => {
  const text = fmtDate(`${month}-01`, { month: "long", year: "numeric" }).replace(/ г$/, "");
  return text[0].toUpperCase() + text.slice(1);
};
/** "820,50 €", but "64 €" */
const money = (n: number) =>
  `${n.toLocaleString("ru-RU", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })} €`;
const signed = (n: number) => (n < 0 ? `−${money(-n)}` : money(n));

export function FinanceScreen({
  api,
  vehicles,
  filter,
  onFilter,
  canOpen,
  onOpen,
}: {
  api: Api;
  vehicles: Vehicle[];
  /** Kept outside: coming back from an order shows the same month and camper. */
  filter: FinanceFilter;
  onFilter: (next: FinanceFilter) => void;
  canOpen: (key: string) => boolean;
  onOpen: (key: string) => void;
}) {
  const [view, setView] = useState<View | null>(null);
  const [failed, setFailed] = useState(false);
  const { vehicleId } = filter;
  const month = filter.month || madridToday().slice(0, 7);
  const setMonth = (next: string) => onFilter({ ...filter, month: next });
  const [adding, setAdding] = useState<Waiting | "expense" | null>(null);
  const [busyId, setBusyId] = useState("");

  const load = useCallback(() => {
    setFailed(false);
    api("view=finance")
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        setView((await r.json()) as View);
      })
      .catch(() => setFailed(true));
  }, [api]);
  useEffect(() => {
    window.scrollTo(0, 0);
    load();
  }, [load]);

  const vehicleName = (id: string) => vehicles.find((v) => v.id === id)?.name || id;
  const rows = view ? movesOf(view.rows, month, vehicleId) : [];
  const total = totalsOf(rows);
  const waiting = (view?.waiting || []).filter((w) => !vehicleId || w.vehicleId === vehicleId);
  const thisMonth = month >= madridToday().slice(0, 7);

  const download = () => {
    const blob = new Blob([financeCsv(rows, vehicleName)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `finansy-${month}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  async function cross(row: Move) {
    if (!window.confirm(`Зачеркнуть «${row.name}», ${signed(row.amount)}?`)) return;
    setBusyId(row.id);
    try {
      const res = await api("", {
        method: "POST",
        body: JSON.stringify({ action: "finance_void", entryId: row.entryId }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setView((await res.json()) as View);
    } catch {
      window.alert("Не получилось. Проверьте связь и попробуйте еще раз.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <main className="mx-auto min-h-screen max-w-3xl space-y-4 px-4 pb-28 pt-4">
      {adding && (
        <EntryDialog
          api={api}
          rental={adding === "expense" ? null : adding}
          vehicles={vehicles}
          vehicleId={vehicleId}
          onClose={(unsure) => {
            setAdding(null);
            if (unsure) load(); // the answer was lost: the entry may be saved
          }}
          onSaved={(next, date, savedVehicle) => {
            setView(next);
            // The new line has to be on the screen.
            onFilter({
              month: date.slice(0, 7),
              vehicleId: savedVehicle === vehicleId ? vehicleId : "",
            });
            setAdding(null);
          }}
        />
      )}
      <h1 className="font-display text-2xl">Финансы</h1>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            className={`${btn} w-11 px-0`}
            aria-label="Прошлый месяц"
            onClick={() => setMonth(shiftMonth(month, -1))}
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <p aria-live="polite" className="w-36 text-center font-semibold">
            {monthTitle(month)}
          </p>
          <button
            type="button"
            className={`${btn} w-11 px-0`}
            aria-label="Следующий месяц"
            disabled={thisMonth}
            onClick={() => setMonth(shiftMonth(month, 1))}
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        {vehicles.length > 1 && (
          <select
            aria-label="Машина"
            className={`min-h-11 w-full rounded-lg border border-border bg-background px-3 text-base sm:w-auto ${focusRing}`}
            value={vehicleId}
            onChange={(e) => onFilter({ ...filter, vehicleId: e.target.value })}
          >
            <option value="">Все машины</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {failed && (
        <div role="alert" className={`${panel} text-sm`}>
          <p>Не удалось загрузить деньги. Суммы не показаны, чтобы не ошибиться.</p>
          <button type="button" className={`${btn} mt-3`} onClick={load}>
            Повторить
          </button>
        </div>
      )}
      {!view && !failed && (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" /> Считаю…
        </p>
      )}

      {view && !failed && (
        <>
          <dl className={`${panel} grid gap-3 sm:grid-cols-3`}>
            <Total label="Пришло" value={money(total.income)} />
            <Total
              label="Возвраты и расходы"
              value={money(Math.round((total.refunds + total.expenses) * 100) / 100)}
            />
            <Total label="Осталось" value={signed(total.left)} strong />
          </dl>

          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnPrimary} onClick={() => setAdding("expense")}>
              <Plus className="h-4 w-4" aria-hidden="true" /> Добавить расход
            </button>
            <button type="button" className={btn} onClick={download} disabled={!rows.length}>
              <Download className="h-4 w-4" aria-hidden="true" /> Скачать для Excel
            </button>
          </div>

          {view.mismatch.length > 0 && (
            <p role="alert" className="text-sm text-amber-500">
              Проверьте оплату в заказе: {view.mismatch.join(", ")}. Платежи не сходятся с суммой
              брони, бронь сайта не найдена или в договоре нет суммы.
            </p>
          )}

          {waiting.length > 0 && (
            <section aria-labelledby="waiting-title">
              <h2 id="waiting-title" className="mb-2 font-semibold">
                Ждем выплату от Yescapa
              </h2>
              <ul className="divide-y divide-border rounded-xl border border-border">
                {waiting.map((w) => (
                  <li
                    key={w.contractId}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                  >
                    <span className="min-w-0">
                      <span className="block break-words font-semibold">{w.name}</span>
                      <span className="block text-muted-foreground">
                        {fmtRange(w.startDate, w.endDate)} · {vehicleName(w.vehicleId)}
                      </span>
                    </span>
                    <button
                      type="button"
                      className={`${btn} shrink-0`}
                      onClick={() => setAdding(w)}
                    >
                      Вписать
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="moves-title">
            <h2 id="moves-title" className="mb-2 font-semibold">
              Движение денег
            </h2>
            {rows.length === 0 ? (
              <p className="text-sm text-muted-foreground">В этом месяце движений нет.</p>
            ) : (
              <ul className="divide-y divide-border rounded-xl border border-border">
                {rows.map((r) => (
                  <MoveRow
                    key={r.id}
                    row={r}
                    vehicle={r.vehicleId ? vehicleName(r.vehicleId) : "Общее"}
                    busy={busyId === r.id}
                    onOpen={r.orderKey && canOpen(r.orderKey) ? () => onOpen(r.orderKey!) : null}
                    onCross={r.entryId && !r.voided ? () => void cross(r) : null}
                  />
                ))}
              </ul>
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              Оплата картой показана до комиссии Stripe. Залоги сюда не входят.
            </p>
          </section>
        </>
      )}
    </main>
  );
}

function Total({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 sm:block">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className={`text-2xl font-bold tabular-nums ${strong ? "text-primary" : ""}`}>{value}</dd>
    </div>
  );
}

function MoveRow({
  row,
  vehicle,
  busy,
  onOpen,
  onCross,
}: {
  row: Move;
  vehicle: string;
  busy: boolean;
  onOpen: (() => void) | null;
  onCross: (() => void) | null;
}) {
  const body = (
    <>
      <span className={`min-w-0 flex-1 ${row.voided ? "line-through opacity-60" : ""}`}>
        <span className="block break-words font-semibold">
          {row.name}
          {row.what && <span className="font-normal">, {row.what}</span>}
        </span>
        <span className="block text-muted-foreground">
          {fmtDate(row.date, { day: "numeric", month: "short" })} · {vehicle} · {row.via}
        </span>
      </span>
      <span
        className={`shrink-0 tabular-nums ${row.voided ? "line-through opacity-60" : "font-semibold"}`}
      >
        {signed(row.amount)}
      </span>
    </>
  );
  return (
    <li className="flex items-center text-sm">
      {onOpen ? (
        <button
          type="button"
          onClick={onOpen}
          className={`flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left hover:bg-muted ${focusRing}`}
        >
          {body}
        </button>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3">{body}</div>
      )}
      {onCross && (
        <button
          type="button"
          onClick={onCross}
          disabled={busy}
          className={`min-h-11 shrink-0 px-3 text-xs text-muted-foreground underline ${focusRing}`}
        >
          {busy ? "…" : "Зачеркнуть"}
        </button>
      )}
    </li>
  );
}

/** An expense, or (with `rental`) the payout for one Yescapa rental. */
function EntryDialog({
  api,
  rental,
  vehicles,
  vehicleId,
  onClose,
  onSaved,
}: {
  api: Api;
  rental: Waiting | null;
  vehicles: Vehicle[];
  vehicleId: string;
  /** `unsure`: a save failed without a clear answer. */
  onClose: (unsure: boolean) => void;
  onSaved: (view: View, date: string, vehicleId: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(madridToday());
  const [text, setText] = useState("");
  const [vehicle, setVehicle] = useState(vehicleId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // One id per window: pressing again after a lost connection is the same entry.
  const entryId = useRef(newId());
  const sending = useRef(false);
  const unsure = useRef(false);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (sending.current) return;
    const value = parseAmount(amount);
    if (!(value > 0)) return setError(ERROR.bad_amount);
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      const res = await api("", {
        method: "POST",
        body: JSON.stringify({
          action: "finance_add",
          entryId: entryId.current,
          amount: value,
          date,
          ...(rental
            ? { kind: "payout", contractId: rental.contractId }
            : { kind: "expense", text, vehicleId: vehicle || null }),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as View & { code?: string };
      if (res.ok && data.rows) return onSaved(data, date, rental ? rental.vehicleId : vehicle);
      if (res.status === 401)
        return setError("Вход закончился. Обновите страницу и войдите снова.");
      if (!ERROR[data.code || ""]) throw new Error(String(res.status));
      setError(ERROR[data.code || ""]);
    } catch {
      unsure.current = true;
      setError("Нет ответа. Нажмите «Сохранить» еще раз: вторая запись не появится.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="entry-title"
      onCancel={(e) => sending.current && e.preventDefault()}
      onClose={() => {
        if (!dialog.current?.isConnected) return;
        if (sending.current) dialog.current.showModal();
        else onClose(unsure.current);
      }}
      className="m-auto max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-md overflow-y-auto rounded-2xl border border-border bg-card p-4 text-foreground backdrop:bg-black/60 sm:p-5"
    >
      <form onSubmit={save} className="space-y-4">
        <div>
          <h2 id="entry-title" className="text-lg font-semibold">
            {rental ? "Выплата от Yescapa" : "Расход"}
          </h2>
          {rental && (
            <p className="break-words text-sm text-muted-foreground">
              {rental.name} · {fmtRange(rental.startDate, rental.endDate)}
            </p>
          )}
        </div>
        {!rental && (
          <label className="block text-sm text-muted-foreground">
            За что
            <input
              className={field}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Мойка, газ, ремонт"
              maxLength={120}
              readOnly={busy}
              required
            />
          </label>
        )}
        <label className="block text-sm text-muted-foreground">
          {rental ? "Сколько пришло на счет, €" : "Сумма, €"}
          <input
            className={field}
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            readOnly={busy}
            required
          />
        </label>
        <label className="block text-sm text-muted-foreground">
          {rental ? "Когда пришло" : "Дата"}
          <input
            type="date"
            className={field}
            value={date}
            max={madridToday()}
            onChange={(e) => setDate(e.target.value)}
            readOnly={busy}
            required
          />
        </label>
        {!rental && vehicles.length > 1 && (
          <label className="block text-sm text-muted-foreground">
            Машина
            <select
              className={field}
              value={vehicle}
              onChange={(e) => setVehicle(e.target.value)}
              disabled={busy}
            >
              <option value="">Общий расход</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            className={btn}
            onClick={() => onClose(unsure.current)}
            disabled={busy}
          >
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
