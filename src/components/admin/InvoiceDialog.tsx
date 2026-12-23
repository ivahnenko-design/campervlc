// "Счет для гостя": the invoice (factura) of an order, only when the guest asks for one.
import { useCallback, useEffect, useRef, useState } from "react";
import { FileText, Loader2, Send, X } from "lucide-react";
import { parseAmount } from "../../../shared/amount.js";
import { btn, btnPrimary, focusRing, money } from "./AdminNav";

type Customer = { name: string; doc: string; street: string; city: string; country: string };
interface Invoice {
  number: string;
  date: string;
  total: number;
  customer: Customer;
  sent: { at: number; to: string }[];
}
interface View {
  invoice: Invoice | null;
  problem: string | null;
  customer: Customer;
  total: number | null;
  fixedTotal: boolean;
  email: string;
}

const PROBLEM: Record<string, string> = {
  not_started: "Счет можно выставить со дня выдачи: до этого даты и сумма еще могут измениться.",
  balance_due: "Сначала отметьте, что остаток получен.",
  overpaid: "Получено больше, чем нужно. Сначала рассчитайтесь с гостем.",
  cancelled: "Бронь отменена, счет не выставляется.",
  made_by_hand: "На эту поездку счет уже сделан раньше, он в папке facturas.",
  test: "Это тестовый заказ: можно посмотреть черновик, номер не выдается.",
};
const ERROR: Record<string, string> = {
  ...PROBLEM,
  customer_incomplete: "Заполните имя, номер документа, адрес и город.",
  bad_amount: "Проверьте сумму. Например: 1200 или 1200,50.",
  conflict: "Сейчас выставляется другой счет. Нажмите еще раз.",
  total_changed: "Сумма брони изменилась. Закройте окно и откройте его снова.",
  no_email: "В заказе нет почты гостя.",
  forbidden: "Счета выставляет только владелец.",
};
const FIELDS: [keyof Customer, string, boolean][] = [
  ["name", "Имя и фамилия или название фирмы", true],
  ["doc", "NIF, NIE, CIF или номер паспорта", true],
  ["street", "Улица, дом", true],
  ["city", "Индекс и город", true],
  ["country", "Страна", false],
];
const field = `mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-base text-foreground ${focusRing}`;
const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
const exact = (n: number) =>
  `${n.toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const ruDate = (iso: string) => iso.split("-").reverse().join(".");

export function InvoiceDialog({
  order,
  name,
  api,
  onClose,
}: {
  order: { id: string } | { bookingId: string };
  name: string;
  api: (path: string, init?: RequestInit) => Promise<Response>;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [view, setView] = useState<View | null>(null);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [total, setTotal] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const working = useRef(false);
  // One id per press that worked: pressing again after a lost connection is the same email.
  const sendId = useRef(newId());
  const [query] = useState(() => new URLSearchParams({ view: "invoice", ...order }).toString());

  const load = useCallback(async () => {
    setError("");
    try {
      const res = await api(query);
      if (!res.ok) throw new Error();
      const v = (await res.json()) as View;
      setView(v);
      setCustomer(v.customer);
      setTotal(v.total == null ? "" : String(v.total).replace(".", ","));
    } catch {
      setError("Не загрузилось. Проверьте связь и попробуйте еще раз.");
    }
  }, [api, query]);
  useEffect(() => {
    dialog.current?.showModal();
    void load();
  }, [load]);

  const amount = view?.fixedTotal ? Number(view.total) : parseAmount(total);

  /** One request at a time; true when it worked. */
  async function run(what: string, job: () => Promise<Response>, done: (r: Response) => unknown) {
    if (working.current) return;
    working.current = true;
    setBusy(what);
    setError("");
    setNote("");
    try {
      const res = await job();
      if (res.ok) await done(res);
      else {
        const { code = "" } = (await res.json().catch(() => ({}))) as { code?: string };
        setError(
          res.status === 401
            ? "Сессия закончилась. Войдите снова."
            : ERROR[code] || "Не получилось. Попробуйте еще раз.",
        );
      }
    } catch {
      setError(
        what === "send"
          ? "Нет связи. Нажмите еще раз: второе такое же письмо не уйдет."
          : what === "issue"
            ? "Нет связи. Нажмите еще раз: второй счет не появится."
            : "Нет связи. Попробуйте еще раз.",
      );
    } finally {
      working.current = false;
      setBusy("");
    }
  }

  const post = (body: object) =>
    api("", { method: "POST", body: JSON.stringify({ ...order, ...body }) });

  /** The tab opens on the click itself, or the browser blocks it. */
  function openPdf(what: string, job: () => Promise<Response>) {
    if (working.current) return;
    const win = window.open("", "_blank");
    let shown = false;
    void run(what, job, async (res) => {
      const url = URL.createObjectURL(await res.blob());
      if (win) win.location.href = url;
      else window.location.href = url;
      shown = true;
    }).then(() => {
      if (!shown) win?.close();
    });
  }

  function issue(e: React.FormEvent) {
    e.preventDefault();
    if (!(amount > 0)) return setError(ERROR.bad_amount);
    if (
      !window.confirm(
        `Выставить счет на ${exact(amount)}? Он получит номер, изменить или удалить его будет нельзя.`,
      )
    )
      return;
    void run(
      "issue",
      () => post({ action: "invoice_issue", customer, total: amount }),
      async (res) => {
        const { invoice } = (await res.json()) as { invoice: Invoice };
        setView((v) => v && { ...v, invoice });
      },
    );
  }

  function send() {
    if (!view || !window.confirm(`Отправить счет на ${view.email}?`)) return;
    void run(
      "send",
      () => post({ action: "invoice_send", sendId: sendId.current }),
      async (res) => {
        const { invoice } = (await res.json()) as { invoice: Invoice };
        sendId.current = newId();
        setNote(`Отправлено на ${view.email}`);
        setView({ ...view, invoice });
      },
    );
  }

  const close = () => !working.current && onClose();
  const spin = (what: string, icon: React.ReactNode) =>
    busy === what ? <Loader2 className="h-4 w-4 animate-spin" /> : icon;
  const invoice = view?.invoice;

  return (
    <dialog
      ref={dialog}
      aria-labelledby="invoice-title"
      onCancel={(e) => working.current && e.preventDefault()}
      onClose={() => {
        if (!dialog.current?.isConnected) return;
        if (working.current) dialog.current.showModal();
        else onClose();
      }}
      className="m-auto max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-md overflow-y-auto rounded-2xl border border-border bg-card p-4 text-foreground backdrop:bg-black/60 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="invoice-title" className="text-lg font-semibold">
            {invoice ? `Счет ${invoice.number}` : "Счет для гостя"}
          </h2>
          <p className="break-words text-sm text-muted-foreground">
            {invoice
              ? `${invoice.customer.name} · ${money(invoice.total)} · от ${ruDate(invoice.date)}`
              : name}
          </p>
        </div>
        <button
          type="button"
          onClick={close}
          disabled={!!busy}
          aria-label="Закрыть"
          className={`${btn} w-11 shrink-0 px-0`}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {!view && !error && <Loader2 className="mt-4 h-5 w-5 animate-spin" aria-label="Загружаю" />}

      {invoice && view && (
        <div className="mt-4 space-y-3">
          {invoice.sent.length > 0 && (
            <p className="break-words text-sm text-muted-foreground">
              Отправлен гостю:{" "}
              {invoice.sent.map((s) => new Date(s.at).toLocaleDateString("ru-RU")).join(", ")}
            </p>
          )}
          <button
            type="button"
            className={`${btnPrimary} w-full`}
            disabled={!!busy}
            onClick={() => openPdf("open", () => api(`${query}&pdf=1`))}
          >
            {spin("open", <FileText className="h-4 w-4" />)} Открыть PDF
          </button>
          {view.email && (
            <button type="button" className={`${btn} w-full`} disabled={!!busy} onClick={send}>
              {spin("send", <Send className="h-4 w-4" />)}
              {invoice.sent.length ? "Отправить еще раз" : "Отправить гостю"}
            </button>
          )}
        </div>
      )}

      {view && !invoice && customer && (
        <form onSubmit={issue} className="mt-4 space-y-3">
          {view.problem && <p className="text-sm text-amber-500">{PROBLEM[view.problem]}</p>}
          {FIELDS.map(([key, label, required]) => (
            <label key={key} className="block text-sm text-muted-foreground">
              {label}
              <input
                className={field}
                value={customer[key]}
                onChange={(e) => setCustomer({ ...customer, [key]: e.target.value })}
                maxLength={
                  key === "doc" ? 40 : key === "country" ? 60 : key === "street" ? 160 : 120
                }
                required={required}
                readOnly={!!busy}
              />
            </label>
          ))}
          {view.fixedTotal ? (
            <p>
              Сумма с IVA: <strong className="whitespace-nowrap">{money(view.total || 0)}</strong>
            </p>
          ) : (
            <label className="block text-sm text-muted-foreground">
              Сколько заплатил гость, € с IVA
              <input
                className={field}
                inputMode="decimal"
                value={total}
                onChange={(e) => setTotal(e.target.value)}
                required
                readOnly={!!busy}
              />
              <span className="mt-1 block text-xs">
                Проверьте: полная цена для гостя, а не выплата от Yescapa. Залог сюда не входит.
              </span>
            </label>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              className={btn}
              disabled={!!busy}
              onClick={() =>
                openPdf("draft", () => post({ action: "invoice_draft", customer, total: amount }))
              }
            >
              {spin("draft", <FileText className="h-4 w-4" />)} Посмотреть черновик
            </button>
            {!view.problem && (
              <button className={btnPrimary} disabled={!!busy}>
                {spin("issue", null)} Выставить счет
              </button>
            )}
          </div>
        </form>
      )}

      {note && (
        <p role="status" className="mt-3 break-words text-sm">
          {note}
        </p>
      )}
      {error && (
        <div role="alert" className="mt-3 text-sm text-destructive">
          <p>{error}</p>
          {!view && (
            <button type="button" className={`${btn} mt-3`} onClick={() => void load()}>
              Повторить
            </button>
          )}
        </div>
      )}
    </dialog>
  );
}
