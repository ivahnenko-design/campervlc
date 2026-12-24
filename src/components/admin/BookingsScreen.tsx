// All orders with search and filters: a table with a side card on wide screens,
// a list of cards on the phone. The actions themselves live in the admin route.
import { Download, MessageCircle, Plus } from "lucide-react";
import { filterOrders, toCsv, type Order, type OrderFilter } from "@/lib/admin-orders";
import { EXTRA_LABELS } from "../../../shared/acta.js";
import {
  btn,
  btnPrimary,
  fmtRange,
  focusRing,
  money,
  nights,
  panel,
  SOURCE_NAME,
  ToneBadge,
} from "./AdminNav";
import type { CamperName } from "./CalendarScreen";

export type OrderAction =
  | "wizard"
  | "checkin"
  | "checkout"
  | "remind"
  | "message"
  | "payment"
  | "contract"
  | "cancel"
  | "pdf";

const WHEN: [OrderFilter["when"], string][] = [
  ["todo", "Нужно действие"],
  ["future", "Впереди"],
  ["current", "Сейчас"],
  ["past", "Прошедшие"],
  ["cancelled", "Отмененные"],
  ["all", "Все"],
];

const field = `min-h-11 w-full rounded-lg border border-border bg-background px-3 text-base text-foreground sm:text-sm ${focusRing}`;

export function BookingsScreen({
  today,
  orders,
  vehicles,
  vehicleName,
  filter,
  onFilter,
  selected,
  onSelect,
  onOpen,
  onAction,
  onNew,
  onYescapa,
  incomplete,
}: {
  today: string;
  /** Part of the data did not load. */
  incomplete: boolean;
  orders: Order[];
  vehicles: CamperName[];
  vehicleName: (id: string) => string;
  filter: OrderFilter;
  onFilter: (f: OrderFilter) => void;
  selected: string | null;
  onSelect: (key: string) => void;
  onOpen: (key: string) => void;
  onAction: (action: OrderAction, key: string) => void;
  onNew: () => void;
  onYescapa: () => void;
}) {
  const shown = filterOrders(orders, filter, today);
  const count = (when: OrderFilter["when"]) =>
    filterOrders(orders, { q: "", when, vehicleId: "", source: "" }, today).length;
  const current = shown.find((o) => o.key === selected) || shown[0];
  const several = vehicles.length > 1;
  const camper = (id: string) => vehicles.find((v) => v.id === id)?.city || vehicleName(id);

  function download() {
    const url = URL.createObjectURL(
      new Blob([toCsv(shown, vehicleName)], { type: "text/csv;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `broni-${today}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl">Брони</h1>
          <p className="text-sm text-muted-foreground">
            Впереди: {count("future")}. Нужно действие: {count("todo")}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btn} onClick={download} disabled={!shown.length}>
            <Download className="h-4 w-4" /> Скачать для Excel
          </button>
          <button type="button" className={btn} onClick={onYescapa}>
            <Plus className="h-4 w-4" /> С Yescapa
          </button>
          <button type="button" className={btnPrimary} onClick={onNew}>
            <Plus className="h-4 w-4" /> Новый заказ
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <label className="col-span-2 min-w-0 text-xs text-muted-foreground md:col-span-1">
          Имя, телефон, почта, номер брони
          <input
            type="search"
            className={`${field} mt-1`}
            value={filter.q}
            onChange={(e) => onFilter({ ...filter, q: e.target.value })}
          />
        </label>
        <label className="min-w-0 text-xs text-muted-foreground">
          Период
          <select
            className={`${field} mt-1`}
            value={filter.when}
            onChange={(e) => onFilter({ ...filter, when: e.target.value as OrderFilter["when"] })}
          >
            {WHEN.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {several && (
          <label className="min-w-0 text-xs text-muted-foreground">
            Машина
            <select
              className={`${field} mt-1`}
              value={filter.vehicleId}
              onChange={(e) => onFilter({ ...filter, vehicleId: e.target.value })}
            >
              <option value="">Все</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.city} · {v.label}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="min-w-0 text-xs text-muted-foreground">
          Откуда
          <select
            className={`${field} mt-1`}
            value={filter.source}
            onChange={(e) => onFilter({ ...filter, source: e.target.value })}
          >
            <option value="">Все</option>
            {Object.entries(SOURCE_NAME).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {!shown.length ? (
        <div className="space-y-3 rounded-xl border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">
          <p>
            {orders.length
              ? "По этим фильтрам ничего не найдено."
              : incomplete
                ? "Список неполный: часть данных не загрузилась."
                : "Заказов пока нет."}
          </p>
          {!!orders.length && filter.when !== "all" && (
            <button
              type="button"
              className={btn}
              onClick={() => onFilter({ ...filter, when: "all" })}
            >
              Искать за все время
            </button>
          )}
        </div>
      ) : (
        <>
          <ul className="space-y-2 xl:hidden">
            {shown.map((o) => (
              <li key={o.key}>
                <button
                  type="button"
                  onClick={() => onOpen(o.key)}
                  className={`${panel} block w-full text-left ${focusRing}`}
                >
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 break-words font-semibold">{o.name}</span>
                    <ToneBadge tone={o.tone}>{o.badge}</ToneBadge>
                  </span>
                  <span className="mt-1 block text-sm text-muted-foreground">
                    {fmtRange(o.start, o.end)} · {nights(o.start, o.end)} ноч.
                    {several && ` · ${camper(o.vehicleId)}`} · {SOURCE_NAME[o.source] || o.source}
                    {o.total != null && ` · ${money(o.total)}`}
                  </span>
                  {o.hint && (
                    <span
                      className={`mt-1 block break-words text-sm ${o.todo ? "text-amber-500" : "text-muted-foreground"}`}
                    >
                      {o.hint}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>

          <div className="hidden items-start gap-4 xl:grid xl:grid-cols-[minmax(0,1fr)_300px]">
            <div className={`${panel} overflow-x-auto`}>
              <table className="w-full border-collapse text-sm tabular-nums">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted-foreground">
                    <th scope="col" className="px-2 py-2 font-medium">
                      Гость
                    </th>
                    <th scope="col" className="px-2 py-2 font-medium">
                      Даты
                    </th>
                    {several && (
                      <th scope="col" className="px-2 py-2 font-medium">
                        Машина
                      </th>
                    )}
                    <th scope="col" className="px-2 py-2 font-medium">
                      Откуда
                    </th>
                    <th scope="col" className="px-2 py-2 text-right font-medium">
                      Сумма
                    </th>
                    <th scope="col" className="px-2 py-2 font-medium">
                      Состояние
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((o) => (
                    <tr
                      key={o.key}
                      onClick={() => onSelect(o.key)}
                      className={`cursor-pointer border-b border-border ${o.key === current?.key ? "bg-muted" : "hover:bg-muted/50"}`}
                    >
                      <th scope="row" className="max-w-48 px-2 py-1 text-left">
                        <button
                          type="button"
                          aria-pressed={o.key === current?.key}
                          className={`min-h-11 break-words text-left font-semibold ${focusRing}`}
                          onClick={() => onSelect(o.key)}
                          onDoubleClick={() => onOpen(o.key)}
                        >
                          {o.name}
                        </button>
                      </th>
                      <td className="px-2 py-1">
                        {fmtRange(o.start, o.end)
                          .split(/(?= по )/)
                          .map((part) => (
                            <span key={part} className="block whitespace-nowrap">
                              {part.trim()}
                            </span>
                          ))}
                      </td>
                      {several && <td className="px-2 py-1">{camper(o.vehicleId)}</td>}
                      <td className="px-2 py-1">{SOURCE_NAME[o.source] || o.source}</td>
                      <td className="whitespace-nowrap px-2 py-1 text-right">
                        {o.total == null ? "" : money(o.total)}
                      </td>
                      <td className="px-2 py-1">
                        <ToneBadge tone={o.tone}>{o.badge}</ToneBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {current && (
              <OrderCard
                order={current}
                camper={several ? vehicleName(current.vehicleId) : ""}
                onOpen={onOpen}
                onAction={onAction}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}

function OrderCard({
  order: o,
  camper,
  onOpen,
  onAction,
}: {
  order: Order;
  camper: string;
  onOpen: (key: string) => void;
  onAction: (action: OrderAction, key: string) => void;
}) {
  const status = o.row?.status;
  const unsigned = !!status && status !== "signed" && status !== "cancelled";
  // Cancelled on the site while its contract is still open.
  const dropped = o.cancelled && status !== "cancelled";
  const phone = o.row?.phone || o.booking?.guestPhone || "";
  const email = o.row?.email || o.booking?.guestEmail || "";
  const extras = (o.row?.extras?.length ? o.row.extras : o.booking?.extraIds || [])
    .filter((x) => x !== "cleaning_fee")
    .map((x) => EXTRA_LABELS[x]?.ru || x)
    .join(", ");
  const line = (label: string, value: string, cls = "") => (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={`min-w-0 break-words text-right ${cls}`}>{value}</dd>
    </div>
  );
  const action = (name: OrderAction, label: string, cls = btn) => (
    <button type="button" className={cls} onClick={() => onAction(name, o.key)}>
      {label}
    </button>
  );
  return (
    <aside className={`${panel} flex flex-col gap-3 text-sm`} aria-label="Выбранный заказ">
      <h2 className="break-words text-base font-semibold">{o.name}</h2>
      <p className="text-muted-foreground">
        {fmtRange(o.start, o.end)} · {nights(o.start, o.end)} ноч.
        {camper && ` · ${camper}`}
      </p>
      <div>
        <ToneBadge tone={o.tone}>{o.badge}</ToneBadge>
      </div>
      {o.hint && <p className={o.todo ? "text-amber-500" : "text-muted-foreground"}>{o.hint}</p>}
      <dl className="space-y-1.5">
        {o.pickupTime && line("Выдача в", o.pickupTime)}
        {o.returnTime && line("Возврат в", o.returnTime)}
        {line("Сумма", money(o.total))}
        {!!o.remaining && line("Осталось взять", money(o.remaining), "text-amber-500")}
        {phone && line("Телефон", phone)}
        {email && line("Почта", email)}
        {extras && line("Допы", extras)}
      </dl>
      <button type="button" className={btnPrimary} onClick={() => onOpen(o.key)}>
        Открыть заказ
      </button>
      {!!o.remaining && action("payment", "Остаток получен")}
      {!o.row && !o.cancelled && action("contract", "Создать договор")}
      {unsigned &&
        !dropped &&
        action(
          "wizard",
          status === "guest_signed"
            ? "Поставить мою подпись"
            : status === "verified"
              ? "Продолжить выдачу"
              : "Оформить выдачу",
        )}
      {!dropped &&
        (status === "pending" || status === "submitted") &&
        action(
          "remind",
          status === "pending" ? "Напомнить о договоре" : "Отправить ссылку еще раз",
        )}
      {status === "signed" && (
        <>
          {action("checkin", "Акт выдачи")}
          {action("checkout", "Акт возврата")}
          {action("pdf", "Договор (PDF)")}
        </>
      )}
      {email && action("message", "Написать письмо")}
      {phone && (
        <a
          className={btn}
          href={`https://wa.me/${phone.replace(/\D/g, "")}`}
          target="_blank"
          rel="noreferrer"
        >
          <MessageCircle className="h-4 w-4" /> Написать в WhatsApp
        </a>
      )}
      {unsigned &&
        action("cancel", "Отменить договор", `${btn} border-destructive text-destructive`)}
    </aside>
  );
}
