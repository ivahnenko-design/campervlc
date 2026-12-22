// First screen of the admin: where the campers are, what to do now, what comes next by day.
import { useState } from "react";
import { ChevronRight, Plus, RefreshCw } from "lucide-react";
import {
  agendaOf,
  camperNow,
  pickupNote,
  type CamperNow,
  type Order,
  type Task,
} from "@/lib/admin-orders";
import { btn, btnPrimary, fmtDate, fmtDay, focusRing, money, panel } from "./AdminNav";
import type { BlocksState, CamperName, ClosedDays } from "./CalendarScreen";

const STATE: Record<CamperNow["state"], { text: string; dot: string }> = {
  home: { text: "На месте", dot: "bg-emerald-500" },
  out: { text: "У гостя", dot: "bg-primary" },
  late: { text: "Возврат не оформлен", dot: "bg-destructive" },
  waiting: { text: "Выдача не оформлена", dot: "bg-destructive" },
  closed: { text: "Закрыта", dot: "bg-muted-foreground" },
  unknown: { text: "Нет данных", dot: "bg-muted-foreground" },
};
const h2 = "mb-2 font-sans text-sm font-semibold text-muted-foreground";
/** "Сегодня" instead of the date, when it is today. */
const when = (iso: string, today: string) => (iso === today ? "сегодня" : fmtDay(iso));

export function TodayScreen({
  today,
  orders,
  tasks,
  blocks,
  blocksState,
  incomplete,
  vehicles,
  loading,
  onRefresh,
  onTask,
  onOpen,
  onNew,
  onYescapa,
}: {
  today: string;
  orders: Order[];
  tasks: Task[];
  blocks: ClosedDays[];
  blocksState: BlocksState;
  /** Part of the data did not load: never claim that there is nothing to do. */
  incomplete: boolean;
  vehicles: CamperName[];
  loading: boolean;
  onRefresh: () => void;
  onTask: (task: Task) => void;
  onOpen: (key: string) => void;
  onNew: () => void;
  onYescapa: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const { now, days, later } = agendaOf(orders, tasks, today);
  const city = (id: string | null) =>
    vehicles.length > 1 ? vehicles.find((v) => v.id === id)?.city || "" : "";
  /** Unchecked bookings from the mail: without them "no bookings" would be a lie. */
  const unchecked = (id?: string) =>
    tasks.some((t) => t.action === "import" && (!id || !t.vehicleId || t.vehicleId === id));
  const orderOf = (t: Task) => orders.find((o) => o.key === t.orderKey);
  const date = fmtDate(today, { weekday: "long", day: "numeric", month: "long" });
  const taskDetails = (t: Task) => {
    const o = orderOf(t);
    const day = o
      ? t.action === "return"
        ? `возврат ${when(o.end, today)} ${o.returnTime}`
        : `выдача ${when(o.start, today)} ${o.pickupTime}`
      : t.start && `выдача ${when(t.start, today)}`;
    return [city(t.vehicleId), day && day.trim()].filter(Boolean).join(", ");
  };

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <div className="flex items-center justify-between gap-3">
          <h1 className="min-w-0 font-display text-2xl leading-tight">
            {date.charAt(0).toUpperCase() + date.slice(1)}
          </h1>
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              className={`${btn} w-11 px-0`}
              onClick={onRefresh}
              disabled={loading}
              aria-label="Обновить"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              className={btnPrimary}
              aria-expanded={adding}
              onClick={() => setAdding(!adding)}
            >
              <Plus className="h-4 w-4" /> Заказ
            </button>
          </div>
        </div>
        {adding && (
          <div className={`${panel} mt-3 grid gap-2 sm:grid-cols-2`}>
            <button type="button" className={btn} onClick={onNew}>
              Новый заказ
            </button>
            <button type="button" className={btn} onClick={onYescapa}>
              С Yescapa, по скриншоту
            </button>
          </div>
        )}
      </div>

      <section>
        <h2 className={h2}>{vehicles.length > 1 ? "Где машины" : "Где машина"}</h2>
        <div className={`grid gap-2.5 ${vehicles.length > 1 ? "grid-cols-2" : ""}`}>
          {vehicles.map((v) => {
            const c = camperNow({
              orders,
              blocks,
              vehicleId: v.id,
              today,
              incomplete: incomplete || blocksState !== "ok",
            });
            const lines: { key: string; text: string; name: string; due?: number | null }[] = [];
            if (c.order) {
              lines.push({
                key: c.order.key,
                text:
                  c.state === "waiting"
                    ? `Выдача ${when(c.order.start, today)}`
                    : c.state === "late" || c.state === "unknown"
                      ? `Возврат ${when(c.order.end, today)}`
                      : `Вернется ${when(c.order.end, today)} ${c.order.returnTime}`,
                name: c.order.name,
                // After the signature the pickup line is gone: the debt stays here.
                due: c.order.remaining,
              });
            }
            if (c.next) {
              lines.push({
                key: c.next.key,
                text: `Отдать ${when(c.next.start, today)} ${c.next.pickupTime}`,
                name: c.next.name,
              });
            }
            return (
              <div key={v.id} className={panel}>
                <p className="text-sm text-muted-foreground">{v.city}</p>
                <p className="break-words font-semibold">{v.label.split(" · ")[0]}</p>
                <p className="mt-2 flex items-start gap-2 text-sm font-semibold">
                  <span
                    className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${STATE[c.state].dot}`}
                    aria-hidden
                  />
                  {STATE[c.state].text}
                  {c.until && ` по ${fmtDay(c.until)}`}
                </p>
                {lines.map((l) => (
                  <button
                    key={l.key}
                    type="button"
                    className={`mt-1 block min-h-11 w-full rounded-md py-1 text-left text-sm text-muted-foreground ${focusRing}`}
                    onClick={() => onOpen(l.key)}
                  >
                    {l.text}
                    <span className="block break-words text-foreground">{l.name}</span>
                    {!!l.due && (
                      <span className="block text-amber-500">Должен доплатить {money(l.due)}</span>
                    )}
                  </button>
                ))}
                {!lines.length && c.state !== "unknown" && (
                  <p className="mt-2 text-sm text-muted-foreground">
                    {unchecked(v.id) ? "Есть непроверенная бронь Yescapa" : "Броней впереди нет"}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {incomplete && (
        <p role="status" className="text-sm text-muted-foreground">
          Часть данных не загрузилась, список дел может быть неполным.
        </p>
      )}

      {now.length > 0 && (
        <section>
          <h2 className={h2}>Сделать сейчас</h2>
          <ul className="space-y-2.5">
            {now.map((t) => {
              const o = orderOf(t);
              const body = (
                <>
                  <span className="block break-words font-semibold">{t.title}</span>
                  <span className="block text-sm text-muted-foreground">{taskDetails(t)}</span>
                  {!!o?.remaining && (
                    <span className="block text-sm text-amber-500">
                      Гость должен доплатить {money(o.remaining)}
                    </span>
                  )}
                </>
              );
              return (
                <li key={t.id} className="rounded-xl border border-primary bg-card p-4">
                  {t.orderKey ? (
                    <button
                      type="button"
                      className={`min-h-11 w-full rounded-md text-left ${focusRing}`}
                      onClick={() => onOpen(t.orderKey as string)}
                    >
                      {body}
                    </button>
                  ) : (
                    body
                  )}
                  <button
                    type="button"
                    className={`${btnPrimary} mt-3 w-full sm:w-auto`}
                    onClick={() => onTask(t)}
                  >
                    {t.button}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section>
        <h2 className={h2}>Дальше по дням</h2>
        <div className={panel}>
          {!days.length && (
            <p className="text-sm text-muted-foreground">
              {incomplete
                ? "Список неполный: часть данных не загрузилась."
                : unchecked()
                  ? "Есть непроверенная бронь Yescapa. Проверьте ее, и она появится здесь."
                  : "В ближайшие 14 дней отдавать и забирать машины не нужно."}
            </p>
          )}
          <ul>
            {days.map(({ handover: h, task }) => {
              const give = h.kind === "Выдача";
              const note = give ? pickupNote(h.order) : null;
              return (
                <li
                  key={`${h.order.key}-${h.kind}`}
                  className="border-b border-border py-2 first:pt-0 last:border-0 last:pb-0"
                >
                  <button
                    type="button"
                    className={`flex min-h-11 w-full items-center gap-3 rounded-md py-1 text-left text-sm ${focusRing}`}
                    onClick={() => onOpen(h.order.key)}
                  >
                    <span className="w-20 shrink-0">
                      <strong className="block">
                        {h.date === today ? "Сегодня" : fmtDay(h.date)}
                      </strong>
                      <span className="text-muted-foreground">{h.time}</span>
                    </span>
                    <span className="min-w-0 flex-1 break-words">
                      <strong className="block text-base">
                        {give ? "Отдать машину" : "Забрать машину"}
                      </strong>
                      <span className="block text-muted-foreground">
                        {[h.order.name, city(h.order.vehicleId)].filter(Boolean).join(", ")}
                      </span>
                      {!!h.remaining && (
                        <span className="block text-amber-500">
                          Гость должен доплатить {money(h.remaining)}
                        </span>
                      )}
                      {note && (
                        <span
                          className={`block ${note.ok ? "text-muted-foreground" : "text-amber-500"}`}
                        >
                          {note.text}
                        </span>
                      )}
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
                  </button>
                  {task && (
                    <button
                      type="button"
                      className={`${btn} mb-1 ml-[5.75rem] mt-1`}
                      onClick={() => onTask(task)}
                    >
                      {task.button}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {later.length > 0 && (
        <section>
          <h2 className={h2}>Не срочно</h2>
          <ul className={panel}>
            {later.map((t) => (
              <li
                key={t.id}
                className="flex flex-wrap items-center gap-3 border-b border-border py-3 first:pt-0 last:border-0 last:pb-0"
              >
                <span className="min-w-0 flex-[1_1_200px] break-words text-sm">
                  <span className="block font-semibold">{t.title}</span>
                  <span className="block text-muted-foreground">{taskDetails(t)}</span>
                </span>
                <button type="button" className={btn} onClick={() => onTask(t)}>
                  {t.button}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
