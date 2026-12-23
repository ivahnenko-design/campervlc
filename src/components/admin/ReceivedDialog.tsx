// "Остаток получен": money of a site booking taken by hand (cash, terminal, transfer).
// The mark changes only the balance; no card is charged.
import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { parseAmount } from "../../../shared/amount.js";
import { btn, btnPrimary, focusRing, money } from "./AdminNav";

export interface Received {
  id: string;
  amount: number;
  method: string;
  note?: string;
  at: string;
  by?: string;
  voidedAt?: string;
  voidedBy?: string;
}

export const METHOD: Record<string, string> = {
  cash: "Наличные",
  card: "Карта на месте",
  transfer: "Перевод",
  bizum: "Bizum",
};
const ERROR: Record<string, string> = {
  invoiced: "По этой брони уже выставлен счет: оплату менять нельзя.",
  too_much: "Сумма больше остатка. Возможно, оплату уже отметили: обновите страницу.",
  already_saved:
    "Первая отметка уже сохранена, новые данные не записаны. Закройте окно и проверьте оплату в заказе.",
  busy: "Идет отмена брони или возврат денег. Если через несколько минут не пройдет, проверьте возврат в Stripe.",
  booking_cancelled: "Бронь отменена, оплату отметить нельзя.",
  bad_amount: "Проверьте сумму: больше нуля, не больше двух знаков после запятой.",
  forbidden: "Это бронь другой машины.",
};
const field = `mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-base text-foreground ${focusRing}`;
const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");

export function ReceivedDialog<B>({
  bookingId,
  name,
  due,
  api,
  onClose,
  onSaved,
  onStale,
}: {
  bookingId: string;
  name: string;
  due: number;
  api: (path: string, init?: RequestInit) => Promise<Response>;
  onClose: () => void;
  onSaved: (booking: B) => void;
  /** The server knows more than this screen: reload the bookings. */
  onStale: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [amount, setAmount] = useState(String(due).replace(".", ","));
  const [method, setMethod] = useState("cash");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // One id per window: pressing again after a lost connection is the same mark.
  const paymentId = useRef(newId());
  const sending = useRef(false);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (sending.current) return;
    const value = parseAmount(amount);
    if (!(value > 0)) return setError(ERROR.bad_amount);
    if (value > due) return setError(`Осталось взять ${money(due)}, больше отметить нельзя.`);
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      const res = await api("", {
        method: "POST",
        body: JSON.stringify({
          action: "payment_add",
          bookingId,
          paymentId: paymentId.current,
          amount: value,
          method,
          note,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { booking?: B; code?: string };
      if (res.ok && data.booking) {
        onSaved(data.booking);
        return;
      }
      if (data.code === "already_saved" || data.code === "too_much") onStale();
      setError(ERROR[data.code || ""] || "Не сохранено. Нажмите «Сохранить» еще раз.");
    } catch {
      setError("Нет связи. Нажмите «Сохранить» еще раз: вторая отметка не появится.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="received-title"
      onCancel={(e) => sending.current && e.preventDefault()}
      onClose={() => {
        if (!dialog.current?.isConnected) return;
        if (sending.current) dialog.current.showModal();
        else onClose();
      }}
      className="m-auto max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-md overflow-y-auto rounded-2xl border border-border bg-card p-4 text-foreground backdrop:bg-black/60 sm:p-5"
    >
      <form onSubmit={save} className="space-y-4">
        <div>
          <h2 id="received-title" className="text-lg font-semibold">
            Остаток получен
          </h2>
          <p className="break-words text-sm text-muted-foreground">
            {name} · осталось взять {money(due)}
          </p>
        </div>
        <label className="block text-sm text-muted-foreground">
          Сколько получено, €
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
          Как
          <select
            className={field}
            value={method}
            onChange={(e) => setMethod(e.target.value)}
            disabled={busy}
          >
            {Object.entries(METHOD).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm text-muted-foreground">
          Заметка (не обязательно)
          <input
            className={field}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={200}
            readOnly={busy}
          />
        </label>
        <p className="text-xs text-muted-foreground">
          Это только отметка: с карты гостя ничего не спишется. Залог сюда не входит.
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
