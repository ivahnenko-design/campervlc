import { useCallback, useEffect, useRef, useState } from "react";
import { money } from "./AdminNav";
import { METHOD, type Received } from "./ReceivedDialog";
import { MirSummary, type SesState } from "./MirSummary";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  ChevronRight,
  FileText,
  Link2,
  Loader2,
  Mail,
  MessageCircle,
  Phone,
  Send,
} from "lucide-react";
import { EXTRA_LABELS } from "../../../shared/acta.js";
import { PORTUGAL_HOLD_EUR } from "../../../shared/pricing.js";
import { todayInZone } from "../../../shared/dates.js";
import { AdminMenu } from "@/components/admin/AdminNav";

// One order = one page: the client, the contract at whatever stage it is, both
// handover reports and the booking itself, all reachable at any time.

type Api = (path: string, init?: RequestInit) => Promise<Response>;

export interface OrderRow {
  id: string;
  number?: string;
  numberDate?: string | null;
  status: string;
  guestName: string;
  guestSurname?: string;
  email: string;
  phone: string;
  source: string;
  bookingRef: string;
  startDate: string;
  endDate: string;
  pickupTime: string;
  returnTime: string;
  priceTotal: number | null;
  language: string;
  extras?: string[];
  vehicleId?: string;
  createdAt?: number;
  signedAt?: number | null;
  guestSignedAt?: number | null;
}
export interface OrderBooking {
  bookingRef: string;
  guestSurname?: string;
  startDate: string;
  endDate: string;
  pickupTime: string | null;
  returnTime: string | null;
  /** The camper came back early on this day (the owner's mark). */
  returnedOn?: string | null;
  nights: number;
  totalWithIva: number;
  depositAmount: number;
  /** Left to collect, without what is already received by hand. */
  remainingAmount: number;
  received?: Received[];
  /** Received by hand beyond what was left to pay. */
  overpaid?: number;
  status?: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  adults: number;
  children: number;
  extraIds: string[];
  portugalTrip?: boolean;
  message: string;
  paymentIntentId: string | null;
}
interface Detail {
  note: string;
  signed: null | { at: number; data: Record<string, string>; guestAt?: number | null };
  submission: null | {
    at: number;
    data: Record<string, string>;
    byStaff?: string | null;
    unsureDocs?: string[];
  };
  verification: null | { at: number; name: string; data: Record<string, string> };
  guestSignature: null | { at: number };
  staffDraft: Record<string, string> | null;
  docsPurgedAt?: number | null;
  docsHold?: boolean;
  docsPurgeAt?: number | null;
  ses?: SesState | null;
  audit: { t: number; ev: string; ip?: string; by?: string; subject?: string }[];
}
interface Acta {
  status: "draft" | "signed";
  datetime: string | null;
  odometerKm: number | null;
  fuel: number | null;
  marks: unknown[];
  photos: unknown[];
  notes: string;
  chargesText?: string;
}

const FUEL = ["пусто", "¼", "½", "¾", "полный"];
const SOURCE: Record<string, string> = { yescapa: "Yescapa", web: "Сайт", other: "Другое" };
const DOC_TYPE: Record<string, string> = {
  passport: "Паспорт",
  dni: "DNI",
  nie: "NIE / TIE",
  id_card: "ID-карта",
};
const SEX_RU: Record<string, string> = { M: "мужской", F: "женский", X: "другое / не указан" };
const FIELDS: [string, string][] = [
  ["fullName", "Имя и фамилия"],
  ["birthDate", "Дата рождения"],
  ["sex", "Пол"],
  ["nationality", "Гражданство"],
  ["docSupport", "Номер бланка"],
  ["docNumber", "Номер документа"],
  ["docExpiry", "Документ до"],
  ["street", "Адрес"],
  ["city", "Город"],
  ["postalCode", "Индекс"],
  ["country", "Страна"],
  ["licenseNumber", "Права №"],
  ["licenseCountry", "Права выданы"],
  ["licenseIssued", "Права: дата выдачи"],
  ["licenseBSince", "Категория B с"],
  ["licenseExpiry", "Права до"],
  ["extraDriverName", "Второй водитель"],
  ["extraDriverSex", "Его пол"],
  ["extraDriverDocType", "Его документ (тип)"],
  ["extraDriverDoc", "Его документ"],
  ["extraDriverDocExpiry", "Его документ до"],
  ["extraDriverBirthDate", "Его дата рождения"],
  ["extraDriverNationality", "Его гражданство"],
  ["extraDriverStreet", "Его адрес"],
  ["extraDriverCity", "Его город"],
  ["extraDriverPostalCode", "Его индекс"],
  ["extraDriverCountry", "Его страна"],
  ["extraDriverPhone", "Его телефон"],
  ["extraDriverLicense", "Его права"],
  ["extraDriverLicCountry", "Его права выданы"],
  ["extraDriverBSince", "Его категория B с"],
  ["extraDriverLicExpiry", "Его права до"],
];
const DOC_SLOTS: [string, string][] = [
  ["idFront", "Документ"],
  ["idBack", "Оборот"],
  ["licenseFront", "Права"],
  ["licenseBack", "Права, оборот"],
];
const EVENT: Record<string, string> = {
  created: "Создан",
  link_reissued: "Новая ссылка клиенту",
  viewed: "Клиент открыл ссылку",
  contract_read: "Клиент прочитал договор",
  submitted: "Клиент отправил данные",
  resubmitted: "Клиент исправил данные",
  filled_by_staff: "Данные ввёл сотрудник",
  verified: "Данные сверены с оригиналами",
  unverified: "Сверка отменена",
  kiosk_opened: "Телефон передан клиенту",
  code_sent: "Отправлен код",
  code_wrong: "Неверный код",
  guest_signed: "Клиент подписал",
  signed_without_code: "Подпись без кода из письма",
  signed: "Подписан обеими сторонами",
  signed_resent: "Подписанный договор отправлен ещё раз",
  name_corrected: "Исправлено имя клиента",
  cancelled: "Отменён",
  docs_read: "Распознавание документов",
  message: "Письмо клиенту",
};

const card = "rounded-2xl border border-border p-4";
const primary =
  "flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-base font-semibold text-primary-foreground";
const rowBtn =
  "flex min-h-12 w-full items-center justify-between gap-2 rounded-xl border border-border px-4 text-left text-base";
const chip = "inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-3 text-sm";
const digits = (p: string) => p.replace(/[^\d]/g, "");
const day = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("ru-RU", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
const ts = (t: number) =>
  new Date(t).toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
const date = (t: number) =>
  new Date(t).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });
const wall = (v: string | null) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})$/.exec(v || "");
  return m ? `${m[3]}.${m[2]} ${m[4]}` : "";
};

function Stage({
  done,
  now,
  children,
}: {
  done: boolean;
  now?: boolean;
  children: React.ReactNode;
}) {
  return (
    <li className="flex items-center gap-2.5">
      <span
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs ${done ? "bg-emerald-600 text-white" : now ? "border-2 border-primary" : "border border-border"}`}
      >
        {done && <Check className="h-4 w-4" />}
      </span>
      <span className={done ? "" : now ? "font-semibold" : "text-muted-foreground"}>
        {children}
      </span>
    </li>
  );
}

/** «Автодом вернулся раньше»: the mark and, for the owner, the buttons that set or remove it. */
function EarlyReturn({
  booking,
  canMark,
  onReturned,
}: {
  booking: OrderBooking;
  /** Started, signed and not cancelled. */
  canMark: boolean;
  /** Owner only. Says whether it was saved and what the owner should know. */
  onReturned?: (day: string | null) => Promise<{ ok: boolean; message: string }>;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [note, setNote] = useState("");
  const marked = booking.returnedOn || "";
  // Not later than today and before the last day: there is nothing to free after it.
  const lastNight = new Date(Date.parse(`${booking.endDate}T12:00:00Z`) - 86_400_000)
    .toISOString()
    .slice(0, 10);
  const today = todayInZone(Date.now());
  const max = today < lastNight ? today : lastNight;
  const short = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`;
  const allowed = canMark && !!onReturned && max >= booking.startDate;
  if (!marked && !allowed) return null;

  async function send(next: string | null) {
    const question = next
      ? `Отметить, что автодом вернулся ${short(next)}? Дни после этой даты откроются для брони. Сумма и договор не меняются.`
      : `Снять отметку? Даты снова будут заняты до ${short(booking.endDate)}.`;
    if (!onReturned || !window.confirm(question)) return;
    setBusy(true);
    const { ok, message } = await onReturned(next);
    setBusy(false);
    setProblem(ok ? "" : message);
    setNote(ok ? message : "");
    if (ok) setOpen(false);
  }

  return (
    <div className="mt-3 text-sm">
      {marked && (
        <p className="font-semibold">
          Вернулся {short(marked)}
          {marked < booking.endDate && ". Бронь больше не занимает дни после этой даты."}
        </p>
      )}
      {allowed && !open && (
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            className={chip}
            onClick={() => {
              setValue(marked || max);
              setProblem("");
              setOpen(true);
            }}
          >
            {marked ? "Изменить" : "Автодом вернулся раньше"}
          </button>
          {marked && (
            <button type="button" className={chip} disabled={busy} onClick={() => void send(null)}>
              Снять отметку
            </button>
          )}
        </div>
      )}
      {allowed && open && (
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-muted-foreground">День возврата</span>
            <input
              type="date"
              className="min-h-11 rounded-xl border border-border bg-background px-3 text-base"
              min={booking.startDate}
              max={max}
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </label>
          <button
            type="button"
            className={`${chip} disabled:opacity-40`}
            disabled={busy || !value || value < booking.startDate || value > max}
            onClick={() => void send(value)}
          >
            {busy ? "Сохраняем..." : "Сохранить"}
          </button>
          <button type="button" className={chip} onClick={() => setOpen(false)}>
            Отмена
          </button>
        </div>
      )}
      {note && (
        <p role="status" className="mt-2">
          {note}
        </p>
      )}
      {problem && (
        <p role="alert" className="mt-2 text-destructive">
          {problem}
        </p>
      )}
    </div>
  );
}

function ActaCard({
  title,
  acta,
  locked,
  onOpen,
}: {
  title: string;
  acta: Acta | null;
  locked?: string;
  onOpen: () => void;
}) {
  return (
    <section className={card}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">{title}</h2>
        <span
          className={`rounded-full px-2 py-0.5 text-xs ${acta?.status === "signed" ? "bg-emerald-500/15 text-emerald-500" : acta ? "bg-amber-500/15 text-amber-500" : "bg-muted text-muted-foreground"}`}
        >
          {acta?.status === "signed" ? "Подписан" : acta ? "Черновик" : "Не заполнен"}
        </span>
      </div>
      {acta && (
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-sm">
          {acta.datetime && (
            <>
              <dt className="text-muted-foreground">Когда</dt>
              <dd>{wall(acta.datetime)}</dd>
            </>
          )}
          <dt className="text-muted-foreground">Пробег</dt>
          <dd>{acta.odometerKm != null ? `${acta.odometerKm.toLocaleString("ru-RU")} км` : "—"}</dd>
          <dt className="text-muted-foreground">Топливо</dt>
          <dd>{acta.fuel != null ? FUEL[acta.fuel] : "—"}</dd>
          <dt className="text-muted-foreground">Повреждения</dt>
          <dd>{acta.marks.length ? `${acta.marks.length} отм.` : "нет"}</dd>
          <dt className="text-muted-foreground">Фото</dt>
          <dd>{acta.photos.length || "нет"}</dd>
          {acta.notes && (
            <>
              <dt className="text-muted-foreground">Заметки</dt>
              <dd className="break-words">{acta.notes}</dd>
            </>
          )}
          {acta.chargesText && (
            <>
              <dt className="text-muted-foreground">Удержать</dt>
              <dd className="break-words">{acta.chargesText}</dd>
            </>
          )}
        </dl>
      )}
      <button className={`${rowBtn} mt-3`} onClick={onOpen}>
        <span>
          {acta?.status === "signed"
            ? "Открыть акт и PDF"
            : acta
              ? "Продолжить заполнение"
              : "Заполнить"}
        </span>
        <ChevronRight className="h-5 w-5 text-muted-foreground" />
      </button>
      {locked && <p className="mt-2 text-xs text-muted-foreground">{locked}</p>}
    </section>
  );
}

export function OrderView({
  api,
  actaApi,
  row,
  booking,
  dropped = false,
  vehicle,
  onBack,
  onMessage,
  onPayment,
  onVoidPayment,
  onChange,
  onPayLink,
  onReturned,
  onInvoice,
  onWizard,
  onActa,
  onPdf,
  onReissue,
  onCancel,
  onDelete,
  onCreateContract,
}: {
  api: Api;
  actaApi: Api;
  /** The contract of the order; null: a site booking without a contract yet. */
  row: OrderRow | null;
  booking: OrderBooking | null;
  /** The guest cancelled the booking on the site, the contract is still there. */
  dropped?: boolean;
  vehicle: string;
  onBack: () => void;
  onMessage: () => void;
  onPayment: () => void;
  onVoidPayment: (id: string, amount: number) => void;
  /** Dates, times and extras of the site booking. */
  onChange: () => void;
  onPayLink: () => Promise<string | null>;
  /** Owner only; absent: the early return can not be marked. */
  onReturned?: (day: string | null) => Promise<{ ok: boolean; message: string }>;
  /** Owner only; absent: no invoice button. */
  onInvoice?: () => void;
  onWizard: () => void;
  onActa: (kind: "checkin" | "checkout") => void;
  onPdf: () => void;
  onReissue: () => void;
  onCancel: () => void;
  /** Owner only; absent: no delete button. */
  onDelete?: () => void;
  onCreateContract: () => void;
}) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [actas, setActas] = useState<{ checkin: Acta | null; checkout: Acta | null } | null>(null);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState(false);
  const [sesOn, setSesOn] = useState(false);
  const [payLink, setPayLink] = useState<{ note: string; url?: string } | null>(null);
  async function sharePayLink() {
    const url = await onPayLink();
    if (!url) return setPayLink({ note: "Ссылка не получилась. Обновите страницу." });
    const copied = await navigator.clipboard?.writeText(url).then(
      () => true,
      () => false,
    );
    setPayLink({
      url,
      note: copied
        ? "Ссылка скопирована, отправьте ее гостю. Она всегда показывает текущий остаток."
        : "Скопируйте ссылку и отправьте гостю. Она всегда показывает текущий остаток.",
    });
  }
  const urls = useRef<string[]>([]);
  const id = row?.id;

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [d, a] = await Promise.all([api(`id=${id}&detail=1`), actaApi(`contractId=${id}`)]);
      if (!d.ok) return setFailed(true);
      const dj = (await d.json()) as { contract: Detail; sesOn?: boolean };
      setDetail(dj.contract);
      setSesOn(!!dj.sesOn);
      if (a.ok) {
        const j = (await a.json()) as { checkin: Acta | null; checkout: Acta | null };
        setActas({ checkin: j.checkin, checkout: j.checkout });
      } else setActas({ checkin: null, checkout: null });
      const found: Record<string, string> = {};
      await Promise.all(
        DOC_SLOTS.map(async ([slot]) => {
          const r = await api(`id=${id}&doc=${slot}`).catch(() => null);
          if (!r?.ok) return;
          const u = URL.createObjectURL(await r.blob());
          urls.current.push(u);
          found[slot] = u;
        }),
      );
      setPhotos(found);
    } catch {
      setFailed(true);
    }
  }, [api, actaApi, id]);
  useEffect(() => {
    void load();
    const made = urls.current;
    return () => made.forEach((u) => URL.revokeObjectURL(u));
  }, [load]);

  const [resending, setResending] = useState(false);

  // Always open from the top (the list may have been scrolled).
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const name = row?.guestName || booking?.guestName || "—";
  const phone = row?.phone || booking?.guestPhone || "";
  const email = row?.email || booking?.guestEmail || "";
  const start = row?.startDate || booking?.startDate || "";
  const end = row?.endDate || booking?.endDate || "";
  const status = row?.status || "none";
  const resendSigned = async () => {
    if (
      !window.confirm(
        `Отправить подписанный договор на ${email}? Копия придёт на почту владельца автодома.`,
      )
    )
      return;
    setResending(true);
    try {
      const r = await api("", {
        method: "POST",
        body: JSON.stringify({ action: "send_signed", id }),
      });
      const j = (await r.json().catch(() => ({}))) as { contract?: Detail };
      if (r.ok && j.contract) {
        setDetail(j.contract);
        window.alert("Письмо с договором отправлено.");
      } else window.alert("Письмо не ушло. Попробуйте ещё раз.");
    } catch {
      window.alert("Нет связи. Проверьте в «Истории», ушло ли письмо.");
    } finally {
      setResending(false);
    }
  };
  const unsigned = ["pending", "submitted", "verified", "guest_signed"].includes(status);
  const data =
    detail?.signed?.data ||
    detail?.verification?.data ||
    detail?.staffDraft ||
    detail?.submission?.data ||
    null;
  const hasData = !!data && !!(data.docNumber || "").trim();
  const extras = (row?.extras?.length ? row.extras : booking?.extraIds || []).filter(
    (x) => x !== "cleaning_fee",
  );
  const checkinReady =
    !!actas?.checkin && actas.checkin.odometerKm != null && actas.checkin.fuel != null;
  const verified = ["verified", "guest_signed", "signed"].includes(status);
  const guestSigned = status === "guest_signed" || status === "signed";
  // The first stage that is not done yet.
  const stages = [
    Object.keys(photos).length >= 3,
    verified,
    checkinReady,
    guestSigned,
    status === "signed",
  ];
  // Checked data means the photos were seen, even if they are gone by now.
  const next = stages.findIndex((done, i) => !done && !(i === 0 && verified));

  return (
    <main className="mx-auto min-h-screen max-w-xl bg-background pb-16 text-foreground">
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-border bg-background/95 px-4 py-3 backdrop-blur">
        <button
          aria-label="Назад"
          onClick={onBack}
          className="rounded-full border border-border p-2.5"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold">{name}</h1>
          <p className="truncate text-xs text-muted-foreground">
            {day(start)} {row?.pickupTime || booking?.pickupTime || ""} → {day(end)}{" "}
            {row?.returnTime || booking?.returnTime || ""}
            {vehicle ? ` · ${vehicle}` : ""}
          </p>
        </div>
        <AdminMenu />
      </header>

      <div className="space-y-4 px-4 pt-4">
        {/* ── the one thing to do next ── */}
        {!row && status === "none" && (
          <button className={primary} onClick={onCreateContract}>
            Создать договор →
          </button>
        )}
        {dropped && (
          <p className="rounded-xl bg-muted px-4 py-3 text-sm">
            Гость отменил бронь на сайте, выдавать машину не нужно.
            {unsigned && " Договор можно отменить внизу страницы."}
          </p>
        )}
        {unsigned && !dropped && (
          <button className={primary} onClick={onWizard}>
            {
              [
                "Оформить выдачу →",
                "Далее: данные клиента →",
                "Далее: акт выдачи →",
                "Далее: подпись клиента →",
                "Поставить мою подпись →",
              ][status === "guest_signed" ? 4 : Math.max(0, next)]
            }
          </button>
        )}
        {status === "signed" && !dropped && actas && actas.checkout?.status !== "signed" && (
          <button className={primary} onClick={() => onActa("checkout")}>
            {actas.checkout ? "Продолжить возврат →" : "Оформить возврат →"}
          </button>
        )}
        {status === "signed" && actas?.checkout?.status === "signed" && (
          <p className="rounded-xl border border-emerald-600/40 bg-emerald-600/10 px-4 py-3 text-sm">
            Аренда завершена: договор и возврат подписаны.
          </p>
        )}
        {status === "cancelled" && (
          <p className="rounded-xl bg-muted px-4 py-3 text-sm">Договор отменён.</p>
        )}
        {failed && (
          <p className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            Не удалось загрузить заказ. Проверьте связь и откройте его ещё раз.
          </p>
        )}

        {/* ── money left to collect ── */}
        {booking && booking.remainingAmount > 0 && booking.status !== "cancelled" && (
          <section
            aria-label="Остаток"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/50 p-4"
          >
            <p>
              Осталось взять{" "}
              <strong className="whitespace-nowrap text-amber-500">
                {money(booking.remainingAmount)}
              </strong>
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={chip} onClick={onPayment}>
                <Check className="h-4 w-4" /> Остаток получен
              </button>
              <button type="button" className={chip} onClick={() => void sharePayLink()}>
                <Link2 className="h-4 w-4" /> Ссылка на доплату
              </button>
            </div>
            {payLink && (
              <p role="status" className="w-full text-sm text-muted-foreground">
                {payLink.note}
                {payLink.url && (
                  <span className="mt-1 block break-all select-all">{payLink.url}</span>
                )}
              </p>
            )}
          </section>
        )}

        {booking && !!booking.overpaid && booking.status !== "cancelled" && (
          <p className="rounded-2xl border border-destructive/50 p-4 text-sm text-destructive">
            Получено больше, чем нужно, на {money(booking.overpaid)}. Рассчитайтесь с гостем.
          </p>
        )}

        {/* ── client ── */}
        <section className={card}>
          <h2 className="font-semibold">Клиент</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {phone && (
              <>
                <a className={chip} href={`tel:${phone.replace(/\s/g, "")}`}>
                  <Phone className="h-4 w-4" /> {phone}
                </a>
                <a
                  className={chip}
                  href={`https://wa.me/${digits(phone)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MessageCircle className="h-4 w-4" /> WhatsApp
                </a>
              </>
            )}
            {email && (
              <a className={`${chip} max-w-full`} href={`mailto:${email}`}>
                <Mail className="h-4 w-4 shrink-0" /> <span className="truncate">{email}</span>
              </a>
            )}
            {email && (
              <button type="button" className={chip} onClick={onMessage}>
                <Send className="h-4 w-4" /> Написать письмо
              </button>
            )}
          </div>
          {row && !detail && !failed && <Loader2 className="mt-3 h-5 w-5 animate-spin" />}
          {row && detail && (
            <>
              {hasData && data ? (
                <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-sm">
                  <dt className="text-muted-foreground">Документ</dt>
                  <dd>{DOC_TYPE[data.docType] || data.docType || "—"}</dd>
                  {FIELDS.filter(([k]) => (data[k] || "").trim()).map(([k, label]) => (
                    <div key={k} className="contents">
                      <dt className="text-muted-foreground">{label}</dt>
                      <dd className="break-words">
                        {k === "sex" || k === "extraDriverSex"
                          ? SEX_RU[data[k]] || data[k]
                          : k === "extraDriverDocType"
                            ? DOC_TYPE[data[k]] || data[k]
                            : data[k]}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="mt-3 text-sm text-muted-foreground">
                  Данные документов ещё не введены.
                </p>
              )}
              {hasData && !verified && (
                <p className="mt-2 text-xs text-amber-500">
                  Черновик: ещё не сверено с оригиналами.
                </p>
              )}
              {Object.keys(photos).length > 0 && (
                <div className="mt-3 grid grid-cols-4 gap-2">
                  {DOC_SLOTS.filter(([slot]) => photos[slot]).map(([slot, label]) => (
                    <a
                      key={slot}
                      href={photos[slot]}
                      target="_blank"
                      rel="noreferrer"
                      className="block"
                    >
                      <img
                        src={photos[slot]}
                        alt={label}
                        className="h-16 w-full rounded-lg border border-border object-cover"
                      />
                      <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                        {label}
                      </span>
                    </a>
                  ))}
                </div>
              )}
              {!detail.verification && !!detail.submission?.unsureDocs?.length && (
                <p className="mt-2 text-sm text-amber-500">
                  Посмотрите фото:{" "}
                  {DOC_SLOTS.filter(([slot]) => detail.submission?.unsureDocs?.includes(slot))
                    .map(([, label]) => label)
                    .join("; ")}
                  . Сайт не увидел там документа.
                </p>
              )}
              {detail.docsPurgedAt ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  Фото документов удалены {date(detail.docsPurgedAt)} (срок хранения 12 месяцев).
                  Копия в подписанном договоре сохранена.
                </p>
              ) : Object.keys(photos).length > 0 && detail.docsPurgeAt ? (
                <label className="mt-2 flex items-start gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={!!detail.docsHold}
                    onChange={async (e) => {
                      const hold = e.target.checked;
                      const r = await api("", {
                        method: "POST",
                        body: JSON.stringify({ action: "docs_hold", id, hold }),
                      });
                      if (r.ok) setDetail({ ...detail, docsHold: hold });
                    }}
                  />
                  <span>
                    {detail.docsHold
                      ? "Фото документов не удаляются автоматически (штраф, авария или претензия). Снимите галочку, когда вопрос закрыт."
                      : `Фото документов удалятся автоматически ${date(detail.docsPurgeAt)} Отметьте, если есть штраф, авария или претензия.`}
                  </span>
                </label>
              ) : null}
            </>
          )}
        </section>

        {/* ── contract ── */}
        {row && status !== "cancelled" && (
          <section className={card}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold">Договор</h2>
              {row.number && row.number !== row.id && (
                <span className="font-mono text-xs text-muted-foreground">
                  № {row.number}
                  {row.numberDate ? ` от ${row.numberDate.split("-").reverse().join(".")}` : ""}
                </span>
              )}
            </div>
            <ol className="mt-3 space-y-2 text-sm">
              <Stage done={stages[0]} now={next === 0}>
                Фото документов
              </Stage>
              <Stage done={stages[1]} now={next === 1}>
                Данные сверены с оригиналами
                {detail?.verification ? ` · ${ts(detail.verification.at)}` : ""}
              </Stage>
              <Stage done={stages[2]} now={next === 2}>
                Акт выдачи: пробег и топливо
              </Stage>
              <Stage done={stages[3]} now={next === 3}>
                Подпись клиента
                {detail?.guestSignature
                  ? ` · ${ts(detail.guestSignature.at)}`
                  : detail?.signed?.guestAt
                    ? ` · ${ts(detail.signed.guestAt)}`
                    : ""}
              </Stage>
              <Stage done={stages[4]} now={next === 4}>
                Ваша подпись{detail?.signed ? ` · ${ts(detail.signed.at)}` : ""}
              </Stage>
            </ol>
            {status === "signed" && (
              <button className={`${rowBtn} mt-3`} onClick={onPdf}>
                <span className="flex items-center gap-2">
                  <FileText className="h-5 w-5" /> Открыть договор (PDF)
                </span>
                <ChevronRight className="h-5 w-5 text-muted-foreground" />
              </button>
            )}
            {status === "signed" && (
              <button
                className={`${rowBtn} mt-2 disabled:opacity-40`}
                disabled={resending}
                onClick={() => void resendSigned()}
              >
                <span>{resending ? "Отправляем..." : "Отправить договор клиенту ещё раз"}</span>
                <ChevronRight className="h-5 w-5 text-muted-foreground" />
              </button>
            )}
            {!dropped && (status === "pending" || status === "submitted") && (
              <button className={`${rowBtn} mt-2`} onClick={onReissue}>
                <span>Отправить клиенту ссылку ещё раз</span>
                <ChevronRight className="h-5 w-5 text-muted-foreground" />
              </button>
            )}
          </section>
        )}

        {row && status !== "cancelled" && detail && (
          <MirSummary
            row={{ ...row, guestSurname: row.guestSurname || booking?.guestSurname }}
            data={data}
            guestName={name}
            kmPickup={actas?.checkin?.odometerKm ?? null}
            kmReturn={actas?.checkout?.odometerKm ?? null}
            signed={status === "signed"}
            ses={detail.ses || null}
            sesOn={sesOn}
            onSes={async (action, ine, names) => {
              const r = await api("", {
                method: "POST",
                body: JSON.stringify({
                  action,
                  id,
                  guestIne: ine?.guest,
                  extraIne: ine?.extra,
                  guestNames: names?.guest,
                  extraNames: names?.extra,
                }),
              });
              const j = (await r.json().catch(() => ({}))) as { contract?: Detail; error?: string };
              if (r.ok && j.contract) setDetail(j.contract);
              else window.alert(j.error || "Не получилось. Попробуйте ещё раз.");
            }}
          />
        )}

        {/* ── handover reports ── */}
        {row && !dropped && status !== "cancelled" && actas && (
          <>
            <ActaCard
              title="Акт выдачи"
              acta={actas.checkin}
              locked={unsigned ? "Подписывается вместе с договором (стр. 14)." : undefined}
              onOpen={() => onActa("checkin")}
            />
            <ActaCard
              title="Акт возврата"
              acta={actas.checkout}
              locked={
                status === "signed" ? "После подписи попадает на стр. 15 договора." : undefined
              }
              onOpen={() => onActa("checkout")}
            />
          </>
        )}

        {/* ── the booking itself ── */}
        <section className={card}>
          <h2 className="font-semibold">Заказ</h2>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-sm">
            <dt className="text-muted-foreground">Выдача</dt>
            <dd>
              {day(start)} {row?.pickupTime || booking?.pickupTime || ""}
            </dd>
            <dt className="text-muted-foreground">Возврат</dt>
            <dd>
              {day(end)} {row?.returnTime || booking?.returnTime || ""}
            </dd>
            {vehicle && (
              <>
                <dt className="text-muted-foreground">Автодом</dt>
                <dd>{vehicle}</dd>
              </>
            )}
            <dt className="text-muted-foreground">Источник</dt>
            <dd>
              {row ? SOURCE[row.source] || row.source : "Сайт"}
              {row?.bookingRef || booking?.bookingRef
                ? ` · ${row?.bookingRef || booking?.bookingRef}`
                : ""}
            </dd>
            {(row?.priceTotal != null || booking) && (
              <>
                <dt className="text-muted-foreground">Сумма</dt>
                <dd>{row?.priceTotal ?? booking?.totalWithIva} €</dd>
              </>
            )}
            {booking && (
              <>
                <dt className="text-muted-foreground">Оплата</dt>
                <dd>
                  {booking.remainingAmount <= 0
                    ? "оплачено полностью"
                    : `предоплата ${money(booking.depositAmount)}, осталось взять ${money(booking.remainingAmount)}`}
                </dd>
                {!!booking.received?.length && (
                  <>
                    <dt className="text-muted-foreground">Получено</dt>
                    <dd className="space-y-2">
                      {booking.received.map((p) => (
                        <div key={p.id} className="flex flex-wrap items-center gap-x-3">
                          <span
                            className={`min-w-0 break-words ${p.voidedAt ? "text-muted-foreground line-through" : ""}`}
                          >
                            {money(p.amount)} · {METHOD[p.method] || p.method} ·{" "}
                            {ts(Date.parse(p.at))}
                            {p.by && ` · ${p.by}`}
                            {p.note && ` · ${p.note}`}
                          </span>
                          {p.voidedAt ? (
                            <span className="text-xs text-muted-foreground">
                              отменено {ts(Date.parse(p.voidedAt))}
                              {p.voidedBy && ` · ${p.voidedBy}`}
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="min-h-11 text-sm underline"
                              onClick={() => onVoidPayment(p.id, p.amount)}
                            >
                              Отменить отметку
                            </button>
                          )}
                        </div>
                      ))}
                    </dd>
                  </>
                )}
                {booking.portugalTrip && (
                  <>
                    <dt className="text-muted-foreground">Португалия</dt>
                    <dd className="font-semibold">
                      при выдаче заблокировать на карте ещё {PORTUGAL_HOLD_EUR} €
                    </dd>
                  </>
                )}
                <dt className="text-muted-foreground">Гости</dt>
                <dd>
                  {booking.adults} взр.{booking.children ? ` + ${booking.children} дет.` : ""}
                </dd>
              </>
            )}
            {extras.length > 0 && (
              <>
                <dt className="text-muted-foreground">Опции</dt>
                <dd>
                  {extras
                    .map((x) => (EXTRA_LABELS as Record<string, { ru: string }>)[x]?.ru || x)
                    .join(", ")}
                </dd>
              </>
            )}
            {row && (
              <>
                <dt className="text-muted-foreground">Язык</dt>
                <dd>{row.language.toUpperCase()}</dd>
              </>
            )}
            {detail?.note && (
              <>
                <dt className="text-muted-foreground">Заметка</dt>
                <dd className="break-words">{detail.note}</dd>
              </>
            )}
          </dl>
          {booking &&
            booking.status !== "cancelled" &&
            (status === "guest_signed" || status === "signed" ? (
              <p className="mt-3 text-sm text-muted-foreground">
                Договор подписан: даты и допы уже не меняются.
              </p>
            ) : (
              <button type="button" className={`${chip} mt-3`} onClick={onChange}>
                <CalendarDays className="h-4 w-4" /> Изменить даты и допы
              </button>
            ))}
          {booking && booking.status !== "cancelled" && !dropped && (
            <EarlyReturn
              booking={booking}
              canMark={status === "signed" && booking.startDate <= todayInZone(Date.now())}
              onReturned={onReturned}
            />
          )}
          {booking?.message && (
            <p className="mt-2 text-sm italic text-muted-foreground">«{booking.message}»</p>
          )}
          {booking?.paymentIntentId && (
            <a
              className={`${chip} mt-3`}
              href={`https://dashboard.stripe.com/payments/${booking.paymentIntentId}`}
              target="_blank"
              rel="noreferrer"
            >
              Платёж в Stripe
            </a>
          )}
        </section>

        {onInvoice && (
          <section className={card}>
            <h2 className="font-semibold">Счет для гостя</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Factura в PDF, если гость попросил.
            </p>
            <button type="button" className={`${chip} mt-3`} onClick={onInvoice}>
              <FileText className="h-4 w-4" /> Открыть счет
            </button>
          </section>
        )}

        {detail && detail.audit.length > 0 && (
          <details className={card}>
            <summary className="cursor-pointer font-semibold">История</summary>
            <ol className="mt-2 space-y-0.5 text-xs text-muted-foreground">
              {detail.audit.map((a, i) => (
                <li key={i}>
                  {ts(a.t)} · {EVENT[a.ev] || a.ev}
                  {a.subject && ` «${a.subject}»`}
                  {a.ev === "message" && a.by && ` · ${a.by}`}
                </li>
              ))}
            </ol>
          </details>
        )}

        {unsigned && (
          <button
            className="w-full py-2 text-center text-sm text-muted-foreground underline"
            onClick={onCancel}
          >
            Отменить договор
          </button>
        )}
        {row && onDelete && (status === "cancelled" || /\bTEST\b/.test(row.guestName)) && (
          <button
            className="w-full py-2 text-center text-sm text-destructive underline"
            onClick={onDelete}
          >
            Удалить договор навсегда
          </button>
        )}
      </div>
    </main>
  );
}
