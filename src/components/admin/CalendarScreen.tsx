// Occupancy by day, one track per camper. <Timeline> is also used on "Сегодня".
import { ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, timeline, type Bar, type Order } from "@/lib/admin-orders";
import { btn, btnPrimary, fmtDate, fmtDay, focusRing, madridToday, panel } from "./AdminNav";

export interface ClosedDays {
  id: string;
  vehicleId: string;
  startDate: string;
  endDate: string;
}
/** Closed days: still loading, loaded, or failed (then free days cannot be trusted). */
export type BlocksState = "loading" | "ok" | "failed";
export interface CamperName {
  id: string;
  city: string;
  label: string;
}

const BAR_CLS: Record<Bar["tone"], string> = {
  todo: "border-amber-500 bg-amber-500/20",
  wait: "border-muted-foreground bg-muted",
  ok: "border-emerald-500 bg-emerald-500/20",
  muted: "border-border bg-muted/50 text-muted-foreground",
  closed: "border-dashed border-muted-foreground text-muted-foreground",
};

export function Timeline({
  orders,
  blocks,
  blocksState,
  vehicles,
  start,
  days,
  onOpen,
}: {
  orders: Order[];
  blocks: ClosedDays[];
  blocksState: BlocksState;
  vehicles: CamperName[];
  start: string;
  days: number;
  onOpen: (key: string) => void;
}) {
  const dates = Array.from({ length: days }, (_, i) => addDays(start, i));
  const today = madridToday();
  const columns = { gridTemplateColumns: `repeat(${days}, minmax(44px, 1fr))` };
  return (
    <div className="space-y-2">
      {blocksState === "loading" && (
        <p className="text-sm text-muted-foreground">Закрытые даты еще загружаются.</p>
      )}
      {blocksState === "failed" && (
        <p role="alert" className="text-sm text-amber-500">
          Закрытые даты не загрузились: свободные дни здесь могут быть заняты. Обновите страницу.
        </p>
      )}
      <div
        className={`overflow-x-auto pb-2 ${focusRing}`}
        tabIndex={0}
        role="region"
        aria-label="Занятость по дням"
      >
        <div className="space-y-2" style={{ minWidth: days * 48 }}>
          <div className="grid gap-1 text-xs text-muted-foreground" style={columns}>
            {dates.map((d, i) => (
              <span key={d} className={d === today ? "font-bold text-primary" : ""}>
                <span className="block">{fmtDate(d, { weekday: "short" })}</span>
                <span className="block whitespace-nowrap">
                  {i === 0 || d.endsWith("-01")
                    ? fmtDate(d, { day: "numeric", month: "short" })
                    : Number(d.slice(8))}
                </span>
              </span>
            ))}
          </div>
          {vehicles.map((v) => {
            const { bars, lanes } = timeline({ orders, blocks, vehicleId: v.id, start, days });
            return (
              <div key={v.id} className="space-y-1">
                {vehicles.length > 1 && (
                  <p className="sticky left-0 w-fit text-sm text-muted-foreground">
                    {v.city} · {v.label}
                  </p>
                )}
                <div
                  className="grid gap-1 rounded-lg bg-background/60"
                  style={{ ...columns, gridTemplateRows: `repeat(${Math.max(lanes, 1)}, 44px)` }}
                >
                  {bars.map((b) => {
                    const style = {
                      gridColumn: `${b.from + 1} / ${b.to + 2}`,
                      gridRow: b.lane + 1,
                    };
                    const cls = `min-w-0 overflow-clip rounded-md border px-2 text-left text-xs ${BAR_CLS[b.tone]} ${
                      b.clippedStart ? "rounded-l-none border-l-0" : ""
                    } ${b.clippedEnd ? "rounded-r-none border-r-0" : ""}`;
                    const title = `${b.label}, ${fmtDay(dates[b.from])} по ${fmtDay(dates[b.to])}`;
                    const text = (
                      <span className="sticky left-2 inline-block max-w-full truncate align-middle">
                        {b.label}
                      </span>
                    );
                    return b.orderKey ? (
                      <button
                        key={b.key}
                        type="button"
                        className={`${cls} ${focusRing}`}
                        style={style}
                        title={title}
                        aria-label={title}
                        onClick={() => onOpen(b.orderKey as string)}
                      >
                        {text}
                      </button>
                    ) : (
                      <div
                        key={b.key}
                        className={`${cls} leading-[42px]`}
                        style={style}
                        title={title}
                      >
                        {text}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const DAYS = 42;

export function CalendarScreen({
  orders,
  blocks,
  blocksState,
  vehicles,
  offset,
  onOffset,
  onOpen,
  onNew,
}: {
  orders: Order[];
  blocks: ClosedDays[];
  blocksState: BlocksState;
  vehicles: CamperName[];
  /** Days from today to the first column. */
  offset: number;
  onOffset: (days: number) => void;
  onOpen: (key: string) => void;
  onNew: () => void;
}) {
  const start = addDays(madridToday(), offset);
  const day = (iso: string) => fmtDate(iso, { day: "numeric", month: "long" });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl">Календарь</h1>
          <p className="text-sm text-muted-foreground">
            {day(start)} по {day(addDays(start, DAYS - 1))}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btn} onClick={() => onOffset(offset - DAYS)}>
            <ChevronLeft className="h-4 w-4" /> Раньше
          </button>
          <button type="button" className={btn} onClick={() => onOffset(0)}>
            Сегодня
          </button>
          <button type="button" className={btn} onClick={() => onOffset(offset + DAYS)}>
            Позже <ChevronRight className="h-4 w-4" />
          </button>
          <button type="button" className={btnPrimary} onClick={onNew}>
            Новый заказ
          </button>
        </div>
      </div>
      <section className={panel}>
        <Timeline
          orders={orders}
          blocks={blocks}
          blocksState={blocksState}
          vehicles={vehicles}
          start={start}
          days={DAYS}
          onOpen={onOpen}
        />
      </section>
      <p className="text-sm text-muted-foreground">
        Дни, занятые только в Yescapa, здесь не видны, если бронь не перенесена в админку.
      </p>
    </div>
  );
}
