// "Финансы" (owner only): what came in and went out in one month. Expenses and the
// payouts from Yescapa are typed in here; everything else comes from the orders.
import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, ChevronLeft, ChevronRight, Download, Loader2, Plus } from "lucide-react";
import { parseAmount } from "../../../shared/amount.js";
import {
  financeCsv,
  lastOwnerOf,
  movesOf,
  shiftMonth,
  totalsOf,
  type FinanceSettings,
  type Move,
  type Owner,
  type Shares,
  type Waiting,
} from "@/lib/admin-finance";
import { btn, btnPrimary, fmtDate, fmtRange, focusRing, madridToday, panel } from "./AdminNav";
import { TermsDialog } from "./FinanceTerms";

type Api = (path: string, init?: RequestInit) => Promise<Response>;
interface View {
  rows: Move[];
  waiting: Waiting[];
  mismatch: string[];
  settings?: FinanceSettings;
  shares?: Shares;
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

/** A photo is made smaller; a PDF goes as it is. */
async function invoiceData(file: File): Promise<string> {
  if (file.type === "application/pdf") {
    if (file.size > 3_000_000) throw new Error("big");
    return new Promise((done, fail) => {
      const reader = new FileReader();
      reader.onload = () =>
        done(`data:application/pdf;base64,${String(reader.result).split(",")[1]}`);
      reader.onerror = () => fail(new Error("read"));
      reader.readAsDataURL(file);
    });
  }
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, 2200 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}

const KINDS = {
  expense: "Расход",
  salary: "Зарплата или налог с нее",
  tax: "Налог фирмы",
  back: "Возврат от магазина, другой приход",
  personal: "Взял себе",
  income: "Внес свои деньги",
} as const;
type Kind = keyof typeof KINDS;

const ERROR: Record<string, string> = {
  bad_owner: "Выберите, чьи это деньги.",
  bad_period: "Проверьте период налога.",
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
  const [terms, setTerms] = useState(false);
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

  const split =
    view?.shares && view.settings ? { shares: view.shares, names: view.settings.names } : null;
  const start = view?.settings?.startDate || "";
  const notShared = view?.shares
    ? view.rows.filter((x) => view.shares!.undivided.includes(x.id))
    : [];
  const isEarly = (x: Move) => x.type === "tax" && !!x.from && x.from < start;
  const early = notShared.filter(isEarly).map((x) => x.name);
  const undivided = notShared.filter((x) => !isEarly(x)).map((x) => x.name);
  const feeUnknown = !!split && view!.rows.some((r) => r.noFee && r.date >= start);
  const cleaningOf = (row: Move) => {
    if (!view?.settings || !row.rentalKey || row.kind !== "in" || row.cancelled) return null;
    const part = view.shares?.byRow[row.id];
    if (!part) return null;
    if (!view.settings.terms.some((t) => (t.vehicles[row.vehicleId || ""]?.cleaning || 0) > 0))
      return null;
    const off = view.settings.noCleaning.includes(row.rentalKey);
    return off || part.fee ? { off } : null;
  };

  async function toggleCleaning(row: Move, off: boolean) {
    setBusyId(row.id);
    try {
      const res = await api("", {
        method: "POST",
        body: JSON.stringify({ action: "finance_cleaning", rentalKey: row.rentalKey, off }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setView((await res.json()) as View);
    } catch {
      window.alert("Не получилось. Проверьте связь и попробуйте еще раз.");
    } finally {
      setBusyId("");
    }
  }

  async function openFile(fileId: string) {
    const tab = window.open("", "_blank"); // opened by the press itself, or the phone blocks it
    try {
      const res = await api(`view=finance-file&file=${fileId}`);
      if (!res.ok) throw new Error(String(res.status));
      const url = URL.createObjectURL(await res.blob());
      if (tab) tab.location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      tab?.close();
      window.alert("Не удалось открыть фактуру. Попробуйте еще раз.");
    }
  }

  const download = () => {
    const blob = new Blob([financeCsv(rows, vehicleName, split)], {
      type: "text/csv;charset=utf-8",
    });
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
          rows={view?.rows || []}
          names={view?.settings?.names || null}
          startDate={start}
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
      {terms && (
        <TermsDialog<View>
          api={api}
          saved={view?.settings || null}
          vehicles={vehicles}
          onClose={() => setTerms(false)}
          onSaved={(next) => {
            setView(next);
            setTerms(false);
          }}
        />
      )}
      <h1 className="font-display text-2xl">Финансы</h1>

      {view && !failed && (
        <section aria-label="Доли" className={panel}>
          {split ? (
            <>
              <dl className="grid gap-3 sm:grid-cols-3">
                <Total label="Деньги фирмы сейчас" value={signed(split.shares.total)} />
                <Total label={split.names.a} value={signed(split.shares.a)} strong />
                <Total label={split.names.b} value={signed(split.shares.b)} strong />
              </dl>
              {feeUnknown && (
                <p role="alert" className="mt-3 text-sm text-amber-500">
                  Комиссию Stripe по части оплат узнать не удалось, доли чуть завышены. Откройте
                  раздел позже.
                </p>
              )}
              {early.length > 0 && (
                <p role="alert" className="mt-3 text-sm text-amber-500">
                  Не разделено: {early.join(", ")}. Период налога начался до начала учета.
                  Зачеркните запись и внесите две: часть каждого через «Кто платит».
                </p>
              )}
              {undivided.length > 0 && (
                <p role="alert" className="mt-3 text-sm text-amber-500">
                  Пока не разделено: {undivided.join(", ")}. За этот период нет прибыли, или для
                  машины не заданы проценты.
                </p>
              )}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              Чтобы видеть, сколько денег чьи, задайте условия деления.
            </p>
          )}
          <button type="button" className={`${btn} mt-3`} onClick={() => setTerms(true)}>
            Условия деления
          </button>
        </section>
      )}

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
                    share={
                      split?.shares.byRow[r.id]
                        ? `${split.names.a} ${signed(split.shares.byRow[r.id].a)} · ${split.names.b} ${signed(split.shares.byRow[r.id].b)}`
                        : split && !r.voided && r.date < start
                          ? "До начала учета, в доли не входит"
                          : ""
                    }
                    onFile={r.fileId ? () => void openFile(r.fileId!) : null}
                    cleaning={cleaningOf(r)}
                    onCleaning={(off) => void toggleCleaning(r, off)}
                    onOpen={r.orderKey && canOpen(r.orderKey) ? () => onOpen(r.orderKey!) : null}
                    onCross={r.entryId && !r.voided ? () => void cross(r) : null}
                  />
                ))}
              </ul>
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              {rows.some((r) => r.noFee)
                ? "Комиссия Stripe вычтена не из всех оплат картой."
                : "Комиссия Stripe из оплат картой уже вычтена."}{" "}
              Залоги сюда не входят.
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

const small = `min-h-11 shrink-0 px-3 text-xs text-muted-foreground underline ${focusRing}`;

function MoveRow({
  row,
  vehicle,
  busy,
  share,
  onFile,
  cleaning,
  onCleaning,
  onOpen,
  onCross,
}: {
  row: Move;
  vehicle: string;
  busy: boolean;
  share: string;
  onFile: (() => void) | null;
  cleaning: { off: boolean } | null;
  onCleaning: (off: boolean) => void;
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
        {share && <span className="block text-muted-foreground">{share}</span>}
      </span>
      <span
        className={`shrink-0 tabular-nums ${row.voided ? "line-through opacity-60" : "font-semibold"}`}
      >
        {signed(row.amount)}
      </span>
    </>
  );
  return (
    <li className="flex flex-wrap items-center text-sm">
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
      {(onFile || cleaning || onCross) && (
        <span className="-mt-2 flex w-full px-1 pb-1">
          {onFile && (
            <button type="button" onClick={onFile} className={small}>
              Фактура
            </button>
          )}
          {cleaning && (
            <button
              type="button"
              onClick={() => onCleaning(!cleaning.off)}
              disabled={busy}
              className={small}
            >
              {busy ? "…" : cleaning.off ? "Вернуть плату за уборку" : "Без платы за уборку"}
            </button>
          )}
          {onCross && (
            <button type="button" onClick={onCross} disabled={busy} className={small}>
              {busy ? "…" : "Зачеркнуть"}
            </button>
          )}
        </span>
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
  rows,
  names,
  startDate,
  onClose,
  onSaved,
}: {
  api: Api;
  rental: Waiting | null;
  vehicles: Vehicle[];
  vehicleId: string;
  rows: Move[];
  /** Null until the terms are saved: then nobody is asked whose it is. */
  names: { a: string; b: string } | null;
  startDate: string;
  /** `unsure`: a save failed without a clear answer. */
  onClose: (unsure: boolean) => void;
  onSaved: (view: View, date: string, vehicleId: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(madridToday());
  const [text, setText] = useState("");
  const [vehicle, setVehicle] = useState(vehicleId);
  const [kind, setKind] = useState<Kind>("expense");
  const [owner, setOwner] = useState<Owner | "">("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [invoice, setInvoice] = useState<{ fileId: string; number: string } | null>(null);
  const [reading, setReading] = useState(false);
  const [note, setNote] = useState("");
  const [twice, setTwice] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // One id per window: pressing again after a lost connection is the same entry.
  const entryId = useRef(newId());
  const byVehicle = kind === "expense" || kind === "back";
  const sending = useRef(false);
  const unsure = useRef(false);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  async function attach(file: File | undefined) {
    if (!file) return;
    setReading(true);
    setNote("");
    setError("");
    if (invoice) {
      // Nothing of the previous invoice may stay under the new file.
      setText("");
      setAmount("");
      setOwner("");
    }
    setDate("");
    setInvoice(null);
    setTwice(false);
    try {
      const res = await api("", {
        method: "POST",
        body: JSON.stringify({ action: "finance_file", file: await invoiceData(file) }),
      });
      if (!res.ok) throw new Error(res.status === 413 ? "big" : String(res.status));
      const { fileId, read } = (await res.json()) as {
        fileId: string;
        read: { seller: string; date: string; total: number | null; number: string } | null;
      };
      setInvoice({ fileId, number: read?.number || "" });
      if (read?.seller) {
        setText(read.seller);
        const before = lastOwnerOf(rows, read.seller);
        if (before) setOwner(before);
      }
      if (read?.date && read.date <= madridToday()) setDate(read.date);
      if (read?.total) setAmount(String(read.total).replace(".", ","));
      setNote(
        read?.seller && read.date && read.total
          ? "Фактура прочитана. Проверьте поля."
          : "Фактура сохранена, но прочиталась не вся. Заполните пустые поля.",
      );
    } catch (err) {
      setError(
        (err as Error).message === "big"
          ? "Файл больше 3 МБ. Сфотографируйте фактуру или сожмите PDF."
          : "Файл не загрузился. Нужны фото или PDF. Попробуйте еще раз.",
      );
    } finally {
      setReading(false);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (sending.current || reading) return;
    const value = parseAmount(amount);
    if (!(value > 0)) return setError(ERROR.bad_amount);
    if (kind === "tax" && !owner && from < startDate)
      return setError(
        "Учет начат позже этого периода, прибыль за него неполная. Внесите налог двумя записями: в «Кто платит» выберите человека и впишите его часть.",
      );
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
            : {
                kind: kind === "income" || kind === "back" ? "income" : "expense",
                text,
                vehicleId: byVehicle ? vehicle || null : null,
                ...(kind === "income" ? { type: "personal" } : byVehicle ? {} : { type: kind }),
                ...(kind === "tax" && !owner ? { from, to } : owner ? { owner } : {}),
                ...(invoice ? { fileId: invoice.fileId, invoiceNo: invoice.number } : {}),
                twice,
              }),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as View & { code?: string };
      if (res.ok && data.rows)
        return onSaved(data, date, rental ? rental.vehicleId : byVehicle ? vehicle : "");
      if (res.status === 401)
        return setError("Вход закончился. Обновите страницу и войдите снова.");
      if (data.code === "same_invoice") {
        setTwice(true);
        return setError(
          "Эта фактура уже есть в списке. Если это другой расход, нажмите «Сохранить» еще раз.",
        );
      }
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
          <label className={`${btn} w-full cursor-pointer`}>
            {reading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Camera className="h-4 w-4" aria-hidden="true" />
            )}
            {reading ? "Читаю фактуру…" : invoice ? "Заменить фактуру" : "Фото или PDF фактуры"}
            <input
              type="file"
              accept="image/*,application/pdf"
              className="sr-only"
              disabled={busy || reading}
              onChange={(e) => {
                void attach(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
        )}
        {note && (
          <p role="status" className="text-sm text-muted-foreground">
            {note}
          </p>
        )}
        {!rental && names && (
          <label className="block text-sm text-muted-foreground">
            Что это
            <select
              className={field}
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as Kind);
                setOwner("");
              }}
              disabled={busy}
            >
              {Object.entries(KINDS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        )}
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
        {!rental && names && kind === "tax" && !owner && (
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                ["За период с", from, setFrom],
                ["по", to, setTo],
              ] as const
            ).map(([label, value, set]) => (
              <label key={label} className="block text-sm text-muted-foreground">
                {label}
                <input
                  type="date"
                  className={field}
                  value={value}
                  max={madridToday()}
                  onChange={(e) => set(e.target.value)}
                  readOnly={busy}
                  required
                />
              </label>
            ))}
          </div>
        )}
        {!rental && byVehicle && vehicles.length > 1 && (
          <label className="block text-sm text-muted-foreground">
            Машина
            <select
              className={field}
              value={vehicle}
              onChange={(e) => setVehicle(e.target.value)}
              disabled={busy}
            >
              <option value="">Без машины</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {!rental && names && (
          <label className="block text-sm text-muted-foreground">
            {kind === "expense" ? "Чей расход" : kind === "tax" ? "Кто платит" : "Чьи деньги"}
            <select
              className={field}
              value={owner === "shared" && !vehicle ? "" : owner}
              onChange={(e) => setOwner(e.target.value as Owner | "")}
              disabled={busy}
              required={!byVehicle && kind !== "tax"}
            >
              <option value="">
                {kind === "tax"
                  ? "Оба, по прибыли за период"
                  : !byVehicle
                    ? "Выберите"
                    : vehicle
                      ? "По условиям машины"
                      : "Общий"}
              </option>
              {byVehicle && vehicle && <option value="shared">Общий</option>}
              <option value="a">{names.a}</option>
              <option value="b">{names.b}</option>
            </select>
          </label>
        )}
        {names && date && date < startDate && (
          <p role="status" className="text-sm text-amber-500">
            Это раньше начала учета: запись останется в списке, но доли не изменит.
          </p>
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
          <button className={btnPrimary} disabled={busy || reading}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {busy ? "Сохраняю…" : "Сохранить"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
