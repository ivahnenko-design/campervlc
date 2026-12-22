// Rental register for the police (Real Decreto 933/2021, art. 5): every signed
// contract with the annex II data, shown as a short list and downloaded whole
// as a file Excel opens (CSV with ";"). Rows are kept 3 years after the rental.
import { useEffect, useState } from "react";
import { ArrowLeft, Download, Loader2 } from "lucide-react";
import { registerCsv } from "../../../shared/ses-register.js";
import { AdminMenu } from "@/components/admin/AdminNav";

type Api = (path: string, init?: RequestInit) => Promise<Response>;
type Row = [string, string | number][];

const get = (r: Row, h: string) => String(r.find(([k]) => k === h)?.[1] ?? "");

export function RentalRegister({ api, onBack }: { api: Api; onBack: () => void }) {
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
      <div className="flex items-center justify-between gap-2">
        <button
          onClick={onBack}
          className="flex min-h-11 items-center gap-2 text-sm text-muted-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Назад к заказам
        </button>
        <AdminMenu />
      </div>
      <h1 className="mt-3 font-display text-2xl">Журнал аренд (МВД)</h1>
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
          {rows.map((r) => (
            <li key={get(r, "Nº contrato")} className="px-4 py-3 text-sm">
              <div className="flex justify-between gap-3">
                <span className="font-semibold">
                  {get(r, "Arrendatario y conductor principal: nombre")}{" "}
                  {get(r, "Arrendatario y conductor principal: primer apellido")}
                </span>
                <span className="shrink-0 text-muted-foreground">{get(r, "Nº contrato")}</span>
              </div>
              <div className="text-muted-foreground">
                {get(r, "Recogida: fecha y hora")} → {get(r, "Devolución: fecha y hora")} ·{" "}
                {get(r, "Vehículo: matrícula")}
              </div>
              <div className="text-xs text-muted-foreground">
                МВД: {get(r, "Comunicación MIR: estado") || "не отправлено"} · хранить до{" "}
                {get(r, "Conservar hasta")}
                {missing(r) > 0 && (
                  <span className="text-amber-500"> · пустых важных полей: {missing(r)}</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
