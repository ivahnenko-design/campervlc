// First screen of the admin: what to do now, two weeks of occupancy, next handovers.
import { ChevronRight, Plus } from "lucide-react";
import { handovers, type Order, type Task } from "@/lib/admin-orders";
import { btn, btnPrimary, fmtDate, fmtDay, focusRing, money, panel } from "./AdminNav";
import { Timeline, type BlocksState, type CamperName, type ClosedDays } from "./CalendarScreen";

const plural = (n: number, one: string, few: string, many: string) => {
  const d = n % 10;
  const h = n % 100;
  return d === 1 && h !== 11 ? one : d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many;
};

export function TodayScreen({
  today,
  orders,
  tasks,
  blocks,
  blocksState,
  incomplete,
  vehicles,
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
  onTask: (task: Task) => void;
  onOpen: (key: string) => void;
  onNew: () => void;
  onYescapa: () => void;
}) {
  const next = handovers(orders, today, 13); // the same 14 days as the timeline
  const camper = (id: string | null) =>
    vehicles.length > 1 ? vehicles.find((v) => v.id === id)?.city || "" : "";
  const urgent = tasks.filter((t) => t.urgency === "now").length;
  const date = fmtDate(today, { weekday: "long", day: "numeric", month: "long" });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl">{date.charAt(0).toUpperCase() + date.slice(1)}</h1>
          {tasks.length > 0 && (
            <p className="text-sm text-muted-foreground">
              {tasks.length} {plural(tasks.length, "дело", "дела", "дел")}
              {urgent > 0 && `, ${urgent} ${plural(urgent, "срочное", "срочных", "срочных")}`}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btn} onClick={onYescapa}>
            <Plus className="h-4 w-4" /> С Yescapa
          </button>
          <button type="button" className={btnPrimary} onClick={onNew}>
            <Plus className="h-4 w-4" /> Новый заказ
          </button>
        </div>
      </div>

      <section className={panel}>
        <h2 className="text-base font-semibold">Что сделать</h2>
        {!tasks.length && (
          <p className="mt-2 text-sm text-muted-foreground">
            {incomplete ? "Список дел неполный: часть данных не загрузилась." : "Срочных дел нет"}
          </p>
        )}
        <ul>
          {tasks.map((t) => {
            const o = t.orderKey ? orders.find((x) => x.key === t.orderKey) : undefined;
            const details = [
              camper(t.vehicleId),
              o
                ? t.action === "return"
                  ? `возврат ${fmtDay(o.end)} ${o.returnTime}`
                  : `выдача ${fmtDay(o.start)} ${o.pickupTime}`
                : t.start
                  ? `выдача ${fmtDay(t.start)}`
                  : "",
            ]
              .filter(Boolean)
              .join(" · ");
            const body = (
              <>
                <span className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 break-words font-semibold">{t.title}</span>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${
                      t.urgency === "now"
                        ? "border-amber-500 text-amber-500"
                        : "border-border text-muted-foreground"
                    }`}
                  >
                    {t.urgency === "now" ? "срочно" : "скоро"}
                  </span>
                </span>
                <span className="block text-sm text-muted-foreground">{details}</span>
              </>
            );
            return (
              <li
                key={t.id}
                className="mt-3 flex flex-wrap items-center gap-3 border-t border-border pt-3"
              >
                {t.orderKey ? (
                  <button
                    type="button"
                    className={`min-h-11 min-w-0 flex-[1_1_240px] rounded-md text-left ${focusRing}`}
                    onClick={() => onOpen(t.orderKey as string)}
                  >
                    {body}
                  </button>
                ) : (
                  <div className="min-w-0 flex-[1_1_240px]">{body}</div>
                )}
                <button
                  type="button"
                  className={`${t.urgency === "now" ? btnPrimary : btn} w-full sm:w-auto`}
                  onClick={() => onTask(t)}
                >
                  {t.button}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {!orders.length && !incomplete && (
        <p className="text-sm text-muted-foreground">Заказов пока нет.</p>
      )}

      <section className={panel}>
        <h2 className="mb-3 text-base font-semibold">Ближайшие 14 дней</h2>
        <Timeline
          orders={orders}
          blocks={blocks}
          blocksState={blocksState}
          vehicles={vehicles}
          start={today}
          days={14}
          onOpen={onOpen}
        />
      </section>

      <section className={panel}>
        <h2 className="text-base font-semibold">Когда отдать и забрать машину</h2>
        {!next.length && (
          <p className="mt-2 text-sm text-muted-foreground">
            {incomplete
              ? "Список неполный: часть данных не загрузилась."
              : "В ближайшие 14 дней отдавать и забирать машины не нужно."}
          </p>
        )}
        <ul>
          {next.map((h) => {
            const give = h.kind === "Выдача";
            const city = camper(h.order.vehicleId);
            return (
              <li key={`${h.order.key}-${h.kind}`} className="border-b border-border last:border-0">
                <button
                  type="button"
                  className={`flex min-h-11 w-full items-center gap-3 py-3 text-left ${focusRing}`}
                  onClick={() => onOpen(h.order.key)}
                >
                  <span className="w-24 shrink-0 text-sm">
                    <strong className="block">{fmtDay(h.date)}</strong>
                    <span className="text-muted-foreground">в {h.time}</span>
                  </span>
                  <span className="min-w-0 flex-1 break-words text-sm">
                    <strong className="block text-base">
                      {give ? "Отдать машину" : "Забрать машину"}
                    </strong>
                    <span className="block text-muted-foreground">
                      {h.order.name}
                      {city && ` · ${city}`}
                    </span>
                    {!!h.remaining && (
                      <span className="block text-amber-500">
                        Гость должен доплатить {money(h.remaining)}
                      </span>
                    )}
                  </span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
