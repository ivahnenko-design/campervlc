// Rental register for the police (Real Decreto 933/2021, art. 5): every signed
// contract with the annex II data, shown as a short list and downloaded whole
// as a file Excel opens (CSV with ";"). Rows are kept 3 years after the rental.
import { useEffect, useState } from "react";
import { ChevronRight, Download, Loader2 } from "lucide-react";
import { registerCsv } from "../../../shared/ses-register.js";
import { focusRing } from "@/components/admin/AdminNav";

type Api = (path: string, init?: RequestInit) => Promise<Response>;
type Row = [string, string | number][];

const get = (r: Row, h: string) => String(r.find(([k]) => k === h)?.[1] ?? "");

/** The file for the police keeps the Spanish words; the screen speaks Russian. */
const MIR_RU: Record<string, [string, string]> = {
  Aceptada: ["принято", "text-emerald-500"],
  Enviada: ["отправлено, ждём ответа", "text-amber-500"],
  Rechazada: ["отклонено", "text-destructive"],
  "Pendiente: faltan datos": ["не отправлено, не хватает данных", "text-destructive"],
  "No enviada": ["не отправлено, нет связи", "text-destructive"],
};

export function RentalRegister({
  api,
  orderOf,
  onOpen,
}: {
  api: Api;
  /** The key of the order with this contract number; none for rentals before the admin. */
  orderOf: (number: string) => string | null;
  onOpen: (key: string) => void;
}) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
    api("view=register")
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        setRows(((await r.json()) as { rows: Row[] }).rows);
      })
      .catch(() => setFailed(true));
  }, [api]);

  const download = () => {
    if (!rows) return;
    const blob = new Blob([registerCsv(rows)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `registro-alquileres-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const missing = (r: Row) =>
    [
      "Arrendatario y conductor principal: sexo",
      "Arrendatario y conductor principal: permiso número",
      "Pago: fecha",
    ].filter((h) => !get(r, h)).length;

  return (
    <main className="mx-auto min-h-screen max-w-xl bg-background px-4 pb-24 pt-4 text-foreground">
      <h1 className="font-display text-2xl">Журнал аренд (МВД)</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Registro documental, Real Decreto 933/2021: все подписанные договоры с данными для полиции.
        Хранится 3 года после аренды. Покажите или отправьте файл, если попросят Policía или Guardia
        Civil.
      </p>
      <button
        onClick={download}
        disabled={!rows?.length}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-3 font-semibold text-primary-foreground disabled:opacity-40"
      >
        <Download className="h-5 w-5" /> Скачать журнал (Excel)
      </button>
      {!rows && !failed && <Loader2 className="mx-auto mt-6 h-6 w-6 animate-spin" />}
      {failed && (
        <p className="mt-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          Не удалось загрузить журнал. Проверьте связь и откройте ещё раз.
        </p>
      )}
      {rows && rows.length === 0 && (
        <p className="mt-4 text-sm text-muted-foreground">Подписанных договоров пока нет.</p>
      )}
      {rows && rows.length > 0 && (
        <ul className="mt-4 divide-y divide-border rounded-xl border border-border">
          {rows.map((r) => {
            const number = get(r, "Nº contrato");
            // Old rentals typed in by hand have numbers of their own: never another guest's order.
            const old = get(r, "Origen del registro").startsWith("Histórico");
            const key = old ? null : orderOf(number);
            const state = get(r, "Comunicación MIR: estado");
            const [label, tone] = MIR_RU[state] || [state || "не отправлено", ""];
            const body = (
              <span className="block min-w-0 flex-1">
                <span className="flex justify-between gap-3">
                  <span className="font-semibold">
                    {get(r, "Arrendatario y conductor principal: nombre")}{" "}
                    {get(r, "Arrendatario y conductor principal: primer apellido")}
                  </span>
                  <span className="shrink-0 text-muted-foreground">{number}</span>
                </span>
                <span className="block text-muted-foreground">
                  {get(r, "Recogida: fecha y hora")} → {get(r, "Devolución: fecha y hora")} ·{" "}
                  {get(r, "Vehículo: matrícula")}
                </span>
                <span className="block text-xs text-muted-foreground">
                  МВД: <span className={tone}>{label}</span> · хранить до{" "}
                  {get(r, "Conservar hasta")}
                  {missing(r) > 0 && (
                    <span className="text-amber-500"> · пустых важных полей: {missing(r)}</span>
                  )}
                </span>
              </span>
            );
            return (
              <li key={number} className="text-sm">
                {key ? (
                  <button
                    type="button"
                    onClick={() => onOpen(key)}
                    className={`flex w-full items-center gap-2 px-4 py-3 text-left hover:bg-muted ${focusRing}`}
                  >
                    {body}
                    <ChevronRight
                      className="h-5 w-5 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </button>
                ) : (
                  <div className="px-4 py-3">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
