// "Статистика" (owner only): how full the campers are, what a night brings, where guests come
// from. Nothing is typed in here: it is counted from the orders and "Финансы".
import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { EXTRA_LABELS } from "../../../shared/acta.js";
import { FLEET } from "@/data/fleet";
import type { Move } from "@/lib/admin-finance";
import {
  count,
  gapsOf,
  shiftPeriod,
  statsOf,
  type Closed,
  type Input,
  type StatOrder,
} from "@/lib/admin-stats";
import { btn, focusRing, madridToday, panel } from "./AdminNav";

type Api = (path: string, init?: RequestInit) => Promise<Response>;

const MONTHS = [
  "Январь",
  "Февраль",
  "Март",
  "Апрель",
  "Май",
  "Июнь",
  "Июль",
  "Август",
  "Сентябрь",
  "Октябрь",
  "Ноябрь",
  "Декабрь",
];
const SOURCES: Record<string, string> = {
  web: "Сайт",
  yescapa: "Yescapa",
  other: "Вписаны вручную",
};
const LANGUAGES: Record<string, string> = {
  es: "Испанский",
  en: "Английский",
  de: "Немецкий",
  it: "Итальянский",
  nl: "Нидерландский",
  ru: "Русский",
  uk: "Украинский",
  pl: "Польский",
  fr: "Французский",
};
const euro = (n: number) =>
  `${Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0")}\u00a0€`;
const nightsText = (n: number) => count(n, "ночь", "ночи", "ночей");
const rentalsText = (n: number) => count(n, "аренда", "аренды", "аренд");
const day = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("ru-RU", { day: "numeric", month: "long" });
const brand = (id: string) => FLEET.find((c) => c.id === id)?.vehicle.brand || id;
const periodName = (p: string) =>
  p.length === 4 ? `${p} год` : `${MONTHS[Number(p.slice(5)) - 1]} ${p.slice(0, 4)}`;

export interface StatsFilter {
  /** "" = the current year. */
  period: string;
  /** "" = all campers. */
  vehicleId: string;
}

export function StatsScreen({
  api,
  orders,
  blocks,
  imports,
  importsFailed,
  vehicleIds,
  filter,
  onFilter,
}: {
  api: Api;
  orders: StatOrder[];
  blocks: Closed[];
  /** Yescapa bookings from the mail that wait for "Проверить". */
  imports: { vehicleId?: string | null; parsed: { startDate?: string; endDate?: string } }[];
  importsFailed: boolean;
  vehicleIds: string[];
  filter: StatsFilter;
  onFilter: (next: StatsFilter) => void;
}) {
  const [moves, setMoves] = useState<Move[] | null>(null);
  const [money, setMoney] = useState<"loading" | "ok" | "failed">("loading");
  const load = useCallback(() => {
    setMoney("loading");
    api("view=finance")
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        setMoves(((await r.json()) as { rows: Move[] }).rows);
        setMoney("ok");
      })
      .catch(() => setMoney("failed"));
  }, [api]);
  useEffect(() => {
    window.scrollTo(0, 0);
    load();
  }, [load]);

  const today = madridToday();
  const period = filter.period || today.slice(0, 4);
  const isMonth = period.length > 4;
  const setPeriod = (next: string) => onFilter({ ...filter, period: next });
  const input: Input = {
    orders,
    blocks,
    moves,
    pending: imports.flatMap(({ vehicleId = null, parsed: { startDate, endDate } }) =>
      startDate ? [{ vehicleId, start: startDate, end: endDate || startDate }] : [],
    ),
    vehicleIds: filter.vehicleId ? [filter.vehicleId] : vehicleIds,
    period,
    today,
  };
  const s = statsOf(input);
  const yearAgo = isMonth ? statsOf({ ...input, period: shiftPeriod(period, -12) }) : null;
  const gaps = isMonth && !importsFailed ? gapsOf(input) : [];
  const unpaid = Object.values(s.unpaid).reduce((a, b) => a + b, 0);
  const euros = (n: number | null) => (money === "ok" && n !== null ? euro(n) : "—");
  const orderCount = s.rentals + s.cancelled;

  return (
    <main className="mx-auto min-h-screen max-w-3xl space-y-4 px-4 pb-28 pt-4">
      <h1 className="font-display text-2xl">Статистика</h1>
      <div
        role="group"
        aria-label="Автодом"
        className="grid auto-cols-fr grid-flow-col rounded-xl bg-muted p-1"
      >
        {["", ...vehicleIds].map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === filter.vehicleId}
            onClick={() => onFilter({ ...filter, vehicleId: id })}
            className={`min-h-11 rounded-lg px-2 text-sm font-medium ${focusRing} ${id === filter.vehicleId ? "bg-card text-foreground" : "text-muted-foreground"}`}
          >
            {id ? brand(id) : "Все"}
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          className={`${btn} w-11 px-0`}
          aria-label={isMonth ? "Прошлый месяц" : "Прошлый год"}
          onClick={() => setPeriod(shiftPeriod(period, -1))}
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <p aria-live="polite" className="text-center font-semibold">
          {periodName(period)}
        </p>
        <button
          type="button"
          className={`${btn} w-11 px-0`}
          aria-label={isMonth ? "Следующий месяц" : "Следующий год"}
          onClick={() => setPeriod(shiftPeriod(period, 1))}
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
      {isMonth && (
        <button
          type="button"
          className={`${btn} w-full`}
          onClick={() => setPeriod(period.slice(0, 4))}
        >
          Весь {period.slice(0, 4)} год
        </button>
      )}

      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Tile
          label="Занято"
          value={s.pct === null ? "—" : `${s.pct}%`}
          note={s.available ? `${nightsText(s.nights)} из ${s.available}` : "броней нет"}
        />
        <Tile
          label="Пришло"
          value={euros(s.money)}
          note={s.perNight !== null && money === "ok" ? `${euro(s.perNight)} за ночь` : ""}
        />
        <Tile
          label="Аренд"
          value={String(s.rentals)}
          note={s.avgNights ? `в среднем ${nightsText(Math.round(s.avgNights))}` : ""}
        />
        {yearAgo ? (
          <Tile
            label="Год назад"
            value={yearAgo.pct === null ? "—" : `${yearAgo.pct}%`}
            note={
              yearAgo.pct === null
                ? "данных нет"
                : `${nightsText(yearAgo.nights)}${money === "ok" ? `, ${euro(yearAgo.money)}` : ""}`
            }
          />
        ) : (
          <Tile
            label="Отмен"
            value={String(s.cancelled)}
            note={s.cancelled ? `из ${count(orderCount, "брони", "броней", "броней")}` : ""}
          />
        )}
      </dl>
      {isMonth && s.cancelled > 0 && (
        <p className="text-sm text-muted-foreground">
          Отмен: {s.cancelled} из {count(orderCount, "брони", "броней", "броней")}.
        </p>
      )}

      {money === "loading" && (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Считаю деньги…
        </p>
      )}
      {money === "failed" && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-destructive">
            Деньги не загрузились, остальные цифры верные.
          </p>
          <button type="button" className={btn} onClick={load}>
            Повторить
          </button>
        </div>
      )}
      {unpaid > 0 && money === "ok" && (
        <div className="space-y-1 text-sm text-amber-500">
          <p>Не все деньги вписаны: {rentalsText(unpaid)}. В цену за ночь они не входят.</p>
          {!!s.unpaid.yescapa && <p>Yescapa, {s.unpaid.yescapa}: впишите выплату в «Финансах».</p>}
          {!!s.unpaid.web && (
            <p>Сайт, {s.unpaid.web}: откройте заказ и нажмите «Остаток получен».</p>
          )}
          {!!s.unpaid.other && (
            <p>Вписаны вручную, {s.unpaid.other}: в договоре нужны сумма и подпись.</p>
          )}
        </div>
      )}

      {!isMonth && (
        <section className={panel} aria-label="Занятые ночи по месяцам">
          <h2 className="font-semibold">Занятые ночи по месяцам</h2>
          <div className="mt-3 flex h-40 items-stretch gap-1 sm:gap-2">
            {MONTHS.map((name, i) => {
              const month = `${period}-${String(i + 1).padStart(2, "0")}`;
              const m = statsOf({ ...input, period: month });
              return (
                <button
                  key={month}
                  type="button"
                  aria-label={`${name}: ${nightsText(m.nights)}`}
                  onClick={() => setPeriod(month)}
                  className={`group flex min-w-0 flex-1 flex-col items-center justify-end gap-1 rounded text-xs ${focusRing}`}
                >
                  <span>{m.nights || ""}</span>
                  <span
                    className="w-full rounded-t bg-primary group-hover:opacity-80"
                    style={{
                      height: `${(m.nights / (31 * input.vehicleIds.length)) * 75}%`,
                      minHeight: 2,
                    }}
                  />
                  <span className="text-muted-foreground">{name[0]}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Нажмите на месяц, чтобы открыть его.</p>
        </section>
      )}

      {gaps.length > 0 && (
        <List title="Свободные дни">
          {gaps.map((g) => (
            <Row
              key={g.vehicleId + g.from}
              title={g.from === g.to ? day(g.from) : `${day(g.from)} – ${day(g.to)}`}
              note={[
                input.vehicleIds.length > 1 && brand(g.vehicleId),
                g.nights >= 60
                  ? "60 ночей и больше"
                  : g.nights
                    ? nightsText(g.nights)
                    : "один день",
              ]
                .filter(Boolean)
                .join(", ")}
              value={g.sells ? "можно сдать" : "короче минимума"}
              muted={!g.sells}
            />
          ))}
        </List>
      )}
      {isMonth && importsFailed && (
        <p role="alert" className="text-sm text-destructive">
          Новые брони Yescapa не загрузились, поэтому свободных дней здесь нет. Обновите страницу.
        </p>
      )}
      {gaps.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Дни, занятые только в Yescapa, здесь не видны, если бронь не перенесена в админку.
          {imports.length > 0 &&
            ` Броней Yescapa ждут проверки: ${imports.length}. Их дни свободными не считаются.`}
        </p>
      )}

      {s.sources.length > 0 && (
        <List title="Откуда пришли">
          {s.sources.map((x) => (
            <Row
              key={x.source}
              title={SOURCES[x.source] || x.source}
              note={`${rentalsText(x.rentals)}, ${nightsText(x.nights)}`}
              value={money === "ok" && !x.money ? "не вписано" : euros(x.money)}
              valueNote={
                x.perNight !== null && money === "ok" ? `${euro(x.perNight)} за ночь` : undefined
              }
            />
          ))}
        </List>
      )}

      {s.lead.long + s.lead.middle + s.lead.short > 0 && (
        <List title="Когда бронируют">
          <Row title="За месяц и больше" value={rentalsText(s.lead.long)} />
          <Row title="За 1–4 недели" value={rentalsText(s.lead.middle)} />
          <Row title="Меньше чем за неделю" value={rentalsText(s.lead.short)} />
        </List>
      )}
      {s.languages.length > 0 && (
        <List title="На каком языке">
          {s.languages.map(([id, n]) => (
            <Row key={id} title={LANGUAGES[id] || id} value={rentalsText(n)} />
          ))}
        </List>
      )}
      {s.extras.length > 0 && (
        <List title="Что берут дополнительно">
          {s.extras.map(([id, n]) => (
            <Row key={id} title={EXTRA_LABELS[id]?.ru || id} value={rentalsText(n)} />
          ))}
        </List>
      )}

      <div className="space-y-1 text-xs text-muted-foreground">
        {s.since && (
          <p>
            Считаем с {day(s.since)}
            {input.vehicleIds.length > 1 ? ", каждую машину с ее первой аренды" : ""}: раньше аренд
            в админке нет.
          </p>
        )}
        {s.closed > 0 && <p>Закрыто вами: {nightsText(s.closed)}. В расчет они не входят.</p>}
        <p>
          Деньги разделены по ночам аренды, поэтому месяц может не совпасть с «Финансами». Для
          Yescapa день брони считается по дню, когда она появилась в админке.
        </p>
      </div>
    </main>
  );
}

function Tile({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className={panel}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-xl font-semibold tabular-nums">{value}</dd>
      {note && <dd className="text-xs text-muted-foreground">{note}</dd>}
    </div>
  );
}

function List({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={panel} aria-label={title}>
      <h2 className="font-semibold">{title}</h2>
      <ul className="mt-1 divide-y divide-border">{children}</ul>
    </section>
  );
}

function Row({
  title,
  note,
  value,
  valueNote,
  muted,
}: {
  title: string;
  note?: string;
  value: string;
  valueNote?: string;
  muted?: boolean;
}) {
  return (
    <li className="flex items-start justify-between gap-3 py-2.5 text-sm">
      <span className="min-w-0">
        <span className="block font-medium">{title}</span>
        {note && <span className="block text-xs text-muted-foreground">{note}</span>}
      </span>
      <span className="shrink-0 text-right tabular-nums">
        <span className={`block ${muted ? "text-muted-foreground" : "font-medium"}`}>{value}</span>
        {valueNote && <span className="block text-xs text-muted-foreground">{valueNote}</span>}
      </span>
    </li>
  );
}
