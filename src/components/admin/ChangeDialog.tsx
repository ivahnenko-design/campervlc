// Dates, times and extras of a site booking changed by staff. The server prices it
// (shared/booking-changes.js); nothing is saved before the second button.
import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { EXTRA_LABELS } from "../../../shared/acta.js";
import {
  EXCLUSIVE_EXTRA_GROUPS,
  TIME_OPTIONS,
  asksMountainTrip,
  extrasFor,
  parseIsoDate,
} from "../../../shared/pricing.js";
import { btn, btnPrimary, focusRing, money } from "./AdminNav";

export interface ChangeTarget {
  id: string;
  vehicleId?: string;
  guestName: string;
  startDate: string;
  endDate: string;
  pickupTime: string | null;
  returnTime: string | null;
  extraIds: string[];
  mountainTrip?: boolean | null;
}
interface Side {
  startDate: string;
  endDate: string;
  pickupTime: string;
  returnTime: string;
  nights: number;
  extraIds: string[];
}
interface Plan {
  before: Side & { totalWithIva: number; balanceDue: number };
  after: Side;
  newTotal: number;
  retention: number;
  retentionPct: number;
  settlement: { type: "refund" | "charge" | "balance" | "none"; amount: number };
  newBalanceDue: number;
  handBack: number;
}
interface Problem {
  code: string;
  dates?: string[];
}

const PROBLEM: Record<string, string> = {
  no_changes: "Ничего не изменено.",
  invalid_dates: "Проверьте даты: возврат должен быть позже выдачи.",
  invalid_time: "Проверьте время.",
  in_past: "Нельзя перенести на прошедший день.",
  finished: "Поездка уже закончилась.",
  cancelled: "Бронь отменена.",
  beyond_max_date: "На эти даты бронь еще не открыта.",
  mountain_trip_required: "Зимние даты: отметьте, едет ли гость во Францию или Андорру.",
  pending_payment:
    "Гость сам меняет бронь и сейчас платит. Подождите полчаса и попробуйте еще раз.",
};
const ERROR: Record<string, string> = {
  invoiced: "По этой брони уже выставлен счет: менять ее нельзя.",
  contract_signed: "Договор уже подписан клиентом: даты и допы изменить нельзя.",
  availability_unavailable:
    "Календарь Yescapa не отвечает, занятость не проверить. Попробуйте позже.",
  amount_changed: "Сумма изменилась, пока окно было открыто. Проверьте новую и подтвердите.",
  conflict: "Бронь только что изменили. Закройте окно и откройте заказ заново.",
  refund_owner_only: "Здесь нужен возврат денег на карту. Это может сделать только владелец.",
  refund_unallocated: "Возврат больше, чем оплачено картой. Бронь не изменена.",
  payment_error: "Stripe не ответил. Нажмите кнопку еще раз: второго возврата не будет.",
  forbidden: "Это бронь другой машины.",
};
const labels = EXTRA_LABELS as Record<string, { ru: string }>;
const field = `mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-base text-foreground ${focusRing}`;
const ruDay = (d: string) => d.split("-").reverse().join(".");
const trip = (s: Side) =>
  `${ruDay(s.startDate)} ${s.pickupTime} → ${ruDay(s.endDate)} ${s.returnTime}, ночей: ${s.nights}`;
const names = (ids: string[]) =>
  ids
    .filter((id) => labels[id])
    .map((id) => labels[id].ru)
    .join(", ") || "без допов";
const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");

export function ChangeDialog({
  booking,
  owner,
  api,
  onClose,
  onSaved,
}: {
  booking: ChangeTarget;
  owner: boolean;
  api: (path: string, init?: RequestInit) => Promise<Response>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [form, setForm] = useState({
    startDate: booking.startDate,
    endDate: booking.endDate,
    pickupTime: booking.pickupTime || "10:00",
    returnTime: booking.returnTime || "10:00",
    extraIds: booking.extraIds.filter((id) => labels[id]),
    mountainTrip: booking.mountainTrip ?? null,
  });
  const [waive, setWaive] = useState(false);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const sending = useRef(false);
  // One id per reviewed change: pressing again after a lost connection is the same change.
  const changeId = useRef(newId());

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  function edit(patch: Partial<typeof form>) {
    setForm((f) => ({ ...f, ...patch }));
    setPlan(null);
    setError("");
    changeId.current = newId();
  }
  function toggle(id: string) {
    if (form.extraIds.includes(id))
      return edit({ extraIds: form.extraIds.filter((x) => x !== id) });
    const group =
      (EXCLUSIVE_EXTRA_GROUPS as readonly (readonly string[])[]).find((g) => g.includes(id)) || [];
    edit({ extraIds: [...form.extraIds.filter((x) => !group.includes(x)), id] });
  }

  async function send(step: "preview" | "apply", waiveRetention = waive) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      const { mountainTrip, ...rest } = form;
      const res = await api("", {
        method: "POST",
        body: JSON.stringify({
          action: "booking_change",
          step,
          bookingId: booking.id,
          change: { ...rest, ...(mountainTrip === null ? {} : { mountainTrip }) },
          changeId: changeId.current,
          waiveRetention,
          ...(step === "apply" ? { confirm: true, expectedNewTotal: plan?.newTotal } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        plan?: Plan;
        result?: string;
        code?: string;
        errors?: Problem[];
      };
      if (data.plan) setPlan(data.plan);
      if (res.ok) {
        if (data.result === "applied") setSaved(true);
        return;
      }
      setError(
        data.errors
          ?.map((e) =>
            e.code === "unavailable"
              ? `Дни заняты: ${(e.dates || []).map(ruDay).join(", ")}.`
              : PROBLEM[e.code] || "Так изменить нельзя.",
          )
          .join(" ") ||
          ERROR[data.code || ""] ||
          "Не получилось. Попробуйте еще раз.",
      );
    } catch {
      setError("Нет связи. Нажмите еще раз: изменение не выполнится дважды.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  const start = parseIsoDate(form.startDate);
  const end = parseIsoDate(form.endDate);
  const winter = !!start && !!end && end > start && asksMountainTrip(start, end, booking.vehicleId);
  const noRefund = plan?.settlement.type === "refund" && !owner;
  const datesMoved =
    plan &&
    (plan.before.startDate !== plan.after.startDate || plan.before.endDate !== plan.after.endDate);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="change-title"
      onCancel={(e) => sending.current && e.preventDefault()}
      onClose={() => {
        if (!dialog.current?.isConnected) return;
        if (sending.current) dialog.current.showModal();
        else if (saved) onSaved();
        else onClose();
      }}
      className="m-auto max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-lg overflow-y-auto rounded-2xl border border-border bg-card p-4 text-foreground backdrop:bg-black/60 sm:p-5"
    >
      <h2 id="change-title" className="text-lg font-semibold">
        {saved ? "Бронь изменена" : "Изменить даты и допы"}
      </h2>
      <p className="break-words text-sm text-muted-foreground">{booking.guestName}</p>

      {saved && plan ? (
        <div className="mt-4 space-y-3 text-sm">
          <p>{trip(plan.after)}</p>
          <p>
            {plan.settlement.type === "refund"
              ? `Гостю возвращается на карту ${money(plan.settlement.amount)}.`
              : plan.newBalanceDue > 0
                ? `Осталось взять ${money(plan.newBalanceDue)}. Ссылка на оплату картой уже в письме гостю.`
                : "Доплаты нет."}
          </p>
          {plan.handBack > 0 && (
            <p>Наличными получено лишнее: {money(plan.handBack)}. Верните гостю сами.</p>
          )}
          <p className="text-muted-foreground">
            Гость получил письмо. Договор этой брони исправлен. Если вы создавали его вручную,
            поправьте его сами.
          </p>
          {datesMoved && (
            <p className="rounded-lg border border-amber-500/50 p-3">
              Исправьте даты в календаре Yescapa.
            </p>
          )}
          <button type="button" className={`${btnPrimary} w-full`} onClick={onSaved}>
            Готово
          </button>
        </div>
      ) : (
        <form
          className="mt-4 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void send(plan && !noRefund ? "apply" : "preview");
          }}
        >
          <fieldset disabled={busy} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  ["startDate", "Выдача"],
                  ["pickupTime", "Время"],
                  ["endDate", "Возврат"],
                  ["returnTime", "Время"],
                ] as const
              ).map(([k, label]) => (
                <label key={k} className="block min-w-0 text-sm text-muted-foreground">
                  {label}
                  {k.endsWith("Date") ? (
                    <input
                      type="date"
                      required
                      className={field}
                      value={form[k]}
                      onChange={(e) => edit({ [k]: e.target.value })}
                    />
                  ) : (
                    <select
                      aria-label={k === "pickupTime" ? "Время выдачи" : "Время возврата"}
                      className={field}
                      value={form[k]}
                      onChange={(e) => edit({ [k]: e.target.value })}
                    >
                      {TIME_OPTIONS.map((x: string) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  )}
                </label>
              ))}
            </div>
            {winter && (
              <fieldset className="rounded-lg border border-border p-3 text-sm">
                <legend className="px-1">Гость едет во Францию или Андорру?</legend>
                <div className="flex gap-6">
                  {[true, false].map((yes) => (
                    <label key={String(yes)} className="flex min-h-11 items-center gap-2">
                      <input
                        type="radio"
                        name="mountain"
                        className="h-5 w-5 accent-primary"
                        checked={form.mountainTrip === yes}
                        onChange={() => edit({ mountainTrip: yes })}
                      />
                      {yes ? "Да, нужны цепи" : "Нет"}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            <fieldset>
              <legend className="text-sm text-muted-foreground">Допы (цены без IVA)</legend>
              <div className="mt-1 divide-y divide-border">
                {extrasFor(booking.vehicleId)
                  .filter((x: { id: string; mandatory?: boolean }) => !x.mandatory)
                  .map((x: { id: string; price: number; perNight?: boolean }) => {
                    const forced = x.id === "snow_chains" && winter && form.mountainTrip === true;
                    return (
                      <label key={x.id} className="flex min-h-11 items-center gap-3 text-sm">
                        <input
                          type="checkbox"
                          className="h-5 w-5 accent-primary"
                          checked={forced || form.extraIds.includes(x.id)}
                          disabled={forced}
                          onChange={() => toggle(x.id)}
                        />
                        <span className="min-w-0 flex-1">{labels[x.id]?.ru || x.id}</span>
                        <span className="whitespace-nowrap text-muted-foreground">
                          {x.price} €{x.perNight ? " за ночь" : ""}
                        </span>
                      </label>
                    );
                  })}
              </div>
            </fieldset>
          </fieldset>

          {plan && (
            <section
              aria-label="Расчет"
              className="space-y-2 rounded-xl border border-primary/50 p-3 text-sm"
            >
              <p className="text-muted-foreground">
                Было: {trip(plan.before)}. {names(plan.before.extraIds)}.{" "}
                {money(plan.before.totalWithIva)}
              </p>
              <p>
                Станет: {trip(plan.after)}. {names(plan.after.extraIds)}.{" "}
                <strong>{money(plan.newTotal)}</strong>
              </p>
              {plan.retention > 0 && (
                <p>
                  Удержание за убранные ночи по условиям ({plan.retentionPct}%):{" "}
                  {money(plan.retention)}
                </p>
              )}
              {owner && (plan.retention > 0 || waive) && (
                <label className="flex min-h-11 items-center gap-3">
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-primary"
                    checked={waive}
                    disabled={busy}
                    onChange={(e) => {
                      setWaive(e.target.checked);
                      changeId.current = newId();
                      void send("preview", e.target.checked);
                    }}
                  />
                  Не удерживать
                </label>
              )}
              <p className="text-base font-semibold">
                {plan.settlement.type === "refund"
                  ? `Вернется гостю на карту: ${money(plan.settlement.amount)}`
                  : `Останется взять с гостя: ${money(plan.newBalanceDue)}`}
              </p>
              {plan.handBack > 0 && (
                <p>Наличными получено лишнее: {money(plan.handBack)}. Верните гостю сами.</p>
              )}
              {noRefund && <p className="text-destructive">{ERROR.refund_owner_only}</p>}
            </section>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className={btn} onClick={onClose} disabled={busy}>
              Отмена
            </button>
            {!noRefund && (
              <button className={btnPrimary} disabled={busy}>
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                {!plan
                  ? "Посчитать"
                  : plan.settlement.type === "refund"
                    ? `Изменить и вернуть ${money(plan.settlement.amount)}`
                    : "Изменить и написать гостю"}
              </button>
            )}
          </div>
        </form>
      )}
    </dialog>
  );
}
