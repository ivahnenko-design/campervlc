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
  /** What Stripe kept (already taken off), or: not known yet. */
  fee?: number;
  noFee?: boolean;
  rentalKey?: string;
  cancelled?: boolean;
  owner?: Owner;
  type?: "salary" | "personal" | "tax";
  /** The period of a company tax. */
  from?: string;
  to?: string;
  fileId?: string;
  /** Typed in by the owner: may be crossed out. */
  entryId?: string;
  voided?: boolean;
}

export type Owner = "shared" | "a" | "b";

export interface Terms {
  from: string;
  sharedA: number;
  vehicles: Record<string, { incomeA: number; expenseA: number; cleaning: number }>;
}
export interface FinanceSettings {
  startDate: string;
  names: { a: string; b: string };
  opening: { a: number; b: number };
  terms: Terms[];
  noCleaning: string[];
}
export interface Shares {
  /** `fee`: the cleaning fee was taken from this line. */
  byRow: Record<string, { a: number; b: number; fee?: boolean }>;
  a: number;
  b: number;
  total: number;
  undivided: string[];
}

/** Whose the last expense from the same seller was. */
export const lastOwnerOf = (rows: Move[], seller: string): Owner | null => {
  const key = seller.trim().toLowerCase();
  if (!key) return null;
  const row = rows.find(
    (r) => r.kind === "expense" && !r.voided && !r.type && r.name.toLowerCase() === key,
  );
  return row?.owner || null;
};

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
    rows.reduce((s, r) => (r.voided || r.kind !== kind ? s : s + Math.round(r.amount * 100)), 0) *
    (kind === "in" ? 1 : -1);
  const [income, refunds, expenses] = [sum("in"), sum("refund"), sum("expense")];
  return {
    income: income / 100,
    refunds: refunds / 100 || 0,
    expenses: expenses / 100 || 0,
    left: (income - refunds - expenses) / 100,
  };
}

/** CSV for Excel, oldest first, with the sum at the end; crossed out entries stay out. */
export function financeCsv(
  rows: Move[],
  vehicleName: (id: string) => string,
  split?: { shares: Shares; names: { a: string; b: string } } | null,
): string {
  const live = rows.filter((r) => !r.voided).reverse();
  const lines: (string | number)[][] = [
    [
      "Дата",
      "За что",
      "Подробно",
      "Машина",
      "Откуда",
      "Сумма, €",
      ...(split ? [split.names.a, split.names.b] : []),
    ],
    ...live.map((r) => [
      r.date,
      r.name,
      r.what,
      r.vehicleId ? vehicleName(r.vehicleId) : "Общее",
      r.via,
      r.amount,
      ...(split ? [split.shares.byRow[r.id]?.a ?? "", split.shares.byRow[r.id]?.b ?? ""] : []),
    ]),
    ["Итого", "", "", "", "", totalsOf(live).left],
  ];
  return "\uFEFF" + lines.map((l) => l.map(csvCell).join(";")).join("\r\n") + "\r\n";
}
