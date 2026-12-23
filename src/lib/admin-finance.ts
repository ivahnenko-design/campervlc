// Pure logic of the "Финансы" screen: one month, one camper or all, sums and CSV.
// No "@/" imports and no React, so `node --test` can open this file directly.
import { csvCell } from "./admin-orders.ts";

export interface Move {
  id: string;
  date: string;
  kind: "in" | "refund" | "expense";
  /** Guest, or what the expense was for. */
  name: string;
  /** "задаток", "возврат"...; empty for an expense. */
  what: string;
  via: string;
  /** Null: an expense of the whole business. */
  vehicleId: string | null;
  orderKey: string | null;
  /** Euros; money that went out is negative. */
  amount: number;
  /** Typed in by the owner: may be crossed out. */
  entryId?: string;
  voided?: boolean;
}

export interface Waiting {
  contractId: string;
  name: string;
  vehicleId: string;
  orderKey: string;
  startDate: string;
  endDate: string;
}

/** "2026-12" and -1 -> "2026-11" */
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
}

/** `vehicleId` "" = all, the shared expenses included. */
export const movesOf = (rows: Move[], month: string, vehicleId: string) =>
  rows.filter((r) => r.date.startsWith(month) && (!vehicleId || r.vehicleId === vehicleId));

/** In whole cents: euros with fractions do not add up exactly. */
export function totalsOf(rows: Move[]) {
  const sum = (kind: Move["kind"]) =>
    rows.reduce(
      (s, r) => (r.voided || r.kind !== kind ? s : s + Math.round(Math.abs(r.amount) * 100)),
      0,
    );
  const [income, refunds, expenses] = [sum("in"), sum("refund"), sum("expense")];
  return {
    income: income / 100,
    refunds: refunds / 100,
    expenses: expenses / 100,
    left: (income - refunds - expenses) / 100,
  };
}

/** CSV for Excel, oldest first, with the sum at the end; crossed out entries stay out. */
export function financeCsv(rows: Move[], vehicleName: (id: string) => string): string {
  const live = rows.filter((r) => !r.voided).reverse();
  const lines: (string | number)[][] = [
    ["Дата", "За что", "Подробно", "Машина", "Откуда", "Сумма, €"],
    ...live.map((r) => [
      r.date,
      r.name,
      r.what,
      r.vehicleId ? vehicleName(r.vehicleId) : "Общее",
      r.via,
      r.amount,
    ]),
    ["Итого", "", "", "", "", totalsOf(live).left],
  ];
  return "\uFEFF" + lines.map((l) => l.map(csvCell).join(";")).join("\r\n") + "\r\n";
}
