import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AdminNav,
  AdminShell,
  btn,
  btnPrimary,
  focusRing,
  madridToday,
  OWNER_ONLY,
  nights,
  panel,
  sectionOfHash,
  type Section,
} from "@/components/admin/AdminNav";
import { BookingsScreen, type OrderAction } from "@/components/admin/BookingsScreen";
import {
  CalendarScreen,
  type BlocksState,
  type ClosedDays,
} from "@/components/admin/CalendarScreen";
import { MessageDialog, type MessageTo } from "@/components/admin/MessageDialog";
import { ChangeDialog } from "@/components/admin/ChangeDialog";
import { ReceivedDialog, type Received } from "@/components/admin/ReceivedDialog";
import { TodayScreen } from "@/components/admin/TodayScreen";
import { buildOrders, tasksOf, type OrderFilter, type Task } from "@/lib/admin-orders";
import { RentalRegister } from "@/components/admin/RentalRegister";
import { StatsScreen, type StatsFilter } from "@/components/admin/StatsScreen";
import { ArticlesScreen } from "@/components/admin/ArticlesScreen";
import { mayLeave } from "@/components/admin/site-editing";
import { CampersScreen } from "@/components/admin/CampersScreen";
import { DesignScreen } from "@/components/admin/DesignScreen";
import { FinanceScreen, type FinanceFilter } from "@/components/admin/FinanceScreen";
import { GuestReviews } from "@/components/admin/GuestReviews";
import { GuestPlacesScreen } from "@/components/admin/GuestPlacesScreen";
import { createFileRoute } from "@tanstack/react-router";
import { ActaEditor } from "@/components/admin/ActaEditor";
import { OwnerSignature } from "@/components/admin/OwnerSignature";
import { StaffAccess, type StaffList } from "@/components/admin/StaffAccess";
import { HandoverWizard } from "@/components/admin/HandoverWizard";
import { InvoiceDialog } from "@/components/admin/InvoiceDialog";
import { OrderView } from "@/components/admin/OrderView";
import {
  formFromParsed,
  GmailSetup,
  ImportsPanel,
  missingFields,
  YescapaPaste,
  type ImportDraft,
  type Parsed,
} from "@/components/admin/YescapaImport";
import { LoginDialog } from "@/components/LoginDialog";
import { loadAuth, logout as logoutAccount, openLogin, useAuth } from "@/lib/auth";
import { vehicleByPlate } from "../../shared/vehicles.js";
import {
  Check,
  ChevronRight,
  Copy,
  Loader2,
  LogOut,
  MessageCircle,
  RefreshCw,
  X,
} from "lucide-react";
import { EXTRA_LABELS } from "../../shared/acta.js";

export const Route = createFileRoute("/admin/contratos")({
  head: () => ({
    meta: [
      { title: "Админка | Camper Retreat VLC" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: Admin,
});

// ── types ───────────────────────────────────────────────────────────────────

type Status = "pending" | "submitted" | "verified" | "guest_signed" | "signed" | "cancelled";

interface Row {
  id: string;
  extras?: string[];
  number?: string;
  vehicleId: string;
  status: Status;
  guestName: string;
  email: string;
  phone: string;
  source: string;
  bookingRef: string;
  startDate: string;
  endDate: string;
  pickupTime: string;
  returnTime: string;
  priceTotal: number | null;
  createdAt: number;
  viewedAt: number | null;
  signedAt: number | null;
  submittedAt?: number | null;
  verifiedAt?: number | null;
  guestSignedAt?: number | null;
  language: string;
}

interface Booking {
  id: string;
  vehicleId: string;
  bookingRef: string;
  status: string;
  startDate: string;
  endDate: string;
  pickupTime: string | null;
  returnTime: string | null;
  returnedOn?: string | null;
  nights: number;
  totalWithIva: number;
  depositAmount: number;
  remainingAmount: number;
  received?: Received[];
  overpaid?: number;
  prepaymentOption: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  language?: string;
  adults: number;
  children: number;
  extraIds: string[];
  message: string;
  paymentIntentId: string | null;
}

type Form = typeof EMPTY & { vehicleId?: string };

/** What the server says about the logged-in staff member (GET ?view=me). */
interface Me {
  role: "owner" | "manager";
  email: string | null;
  via: "token" | "session";
  vehicles: { id: string; name: string; city: string; plate: string; label: string }[];
  multiVehicle: boolean;
  staff: StaffList | null;
  /** Name given by the owner to a manager added in the admin. */
  name?: string;
  /** The saved signature of the person logged in, and the name printed next to it. */
  hasSignature?: boolean;
  signerName?: string;
}
interface Feed {
  id: string;
  label: string;
  city: string;
  url: string | null;
}

// ── helpers ─────────────────────────────────────────────────────────────────

const TOKEN_KEY = "campervlcAdminToken";
const EMPTY = {
  guestName: "",
  email: "",
  phone: "",
  source: "yescapa",
  language: "es",
  startDate: "",
  endDate: "",
  pickupTime: "10:00",
  returnTime: "10:00",
  priceTotal: "",
  bookingRef: "",
  /** km_200 / km_unlimited (mileage plan; none = 100 km/day) and booked options. */
  extras: [] as string[],
};

const OPTION_KEYS = [
  "bedding",
  "towels",
  "bicycle",
  "sup_board",
  "bbq",
  "festival",
  "extra_driver",
  "pet",
  "snow_chains",
];

const inputCls = `min-h-11 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-base text-foreground outline-none focus:border-primary sm:text-sm ${focusRing}`;
const iconBtn = `-m-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${focusRing}`;
const rowLink = `flex w-full items-center justify-between gap-3 text-left text-sm ${panel} ${focusRing}`;

const digits = (s: string) => s.replace(/\D/g, "");

const WA_TEXT: Record<string, (name: string, link: string) => string> = {
  es: (n, l) =>
    `Hola ${n}, aquí tienes el contrato de alquiler: léelo y envía tus datos y fotos de tus documentos antes de la recogida (5 min). Lo firmamos juntos en la recogida: ${l}`,
  en: (n, l) =>
    `Hello ${n}, here is your rental contract: please read it and send your details and photos of your documents before pickup (5 min). We sign it together at pickup: ${l}`,
  ru: (n, l) =>
    `Здравствуйте, ${n}! Договор аренды: прочитайте его и отправьте свои данные и фото документов до получения (5 минут). Подпишем вместе при выдаче: ${l}`,
  uk: (n, l) =>
    `Вітаємо, ${n}! Договір оренди: прочитайте його та надішліть свої дані й фото документів до отримання (5 хвилин). Підпишемо разом під час видачі: ${l}`,
};
const waLink = (phone: string, lang: string, name: string, link: string) =>
  `https://wa.me/${digits(phone)}?text=${encodeURIComponent((WA_TEXT[lang] || WA_TEXT.en)(name.split(" ")[0], link))}`;

// ── small components ────────────────────────────────────────────────────────

function LinkBox({
  link,
  phone,
  lang,
  name,
  onClose,
}: {
  link: string;
  phone: string;
  lang: string;
  name: string;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-xl border border-primary/40 bg-primary/5 p-3">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium">Ссылка для подписи</p>
        <button
          onClick={onClose}
          aria-label="Закрыть"
          className={`${iconBtn} text-muted-foreground`}
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <p className="mt-1 break-all text-xs text-muted-foreground">{link}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          className={btn}
          onClick={() => {
            void navigator.clipboard.writeText(link).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            });
          }}
        >
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{" "}
          {copied ? "Скопировано" : "Копировать"}
        </button>
        <a className={btn} href={waLink(phone, lang, name, link)} target="_blank" rel="noreferrer">
          <MessageCircle className="h-4 w-4" /> WhatsApp
        </a>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Ссылку видно только сейчас: в системе хранится лишь её отпечаток. Потом можно выпустить
        новую.
      </p>
    </div>
  );
}

// ── page ────────────────────────────────────────────────────────────────────

function Admin() {
  // Login: the site account (email code / Google / passkey) of a staff member;
  // the old shared ADMIN_TOKEN still works as a fallback for the owner.
  const auth = useAuth();
  const [token, setToken] = useState("");
  const [phase, setPhase] = useState<"checking" | "login" | "noaccess" | "ready">("checking");
  const [me, setMe] = useState<Me | null>(null);
  const [showToken, setShowToken] = useState(false);
  const [remember, setRemember] = useState(true);
  const [hashSection, setSection] = useState<Section>("today");
  const [statsFilter, setStatsFilter] = useState<StatsFilter>({ period: "", vehicleId: "" });
  const [financeFilter, setFinanceFilter] = useState<FinanceFilter>({ month: "", vehicleId: "" });
  // The money is for the owner: a manager with this address sees the first screen.
  const section = OWNER_ONLY.includes(hashSection) && me?.role !== "owner" ? "today" : hashSection;
  const [rows, setRows] = useState<Row[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<Form>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [newLink, setNewLink] = useState<{
    id: string;
    link: string;
    phone: string;
    lang: string;
    name: string;
  } | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [bookingsFailed, setBookingsFailed] = useState(false);
  // Days closed by hand (/gestor), for the calendar.
  const [blocks, setBlocks] = useState<ClosedDays[]>([]);
  const [blocksState, setBlocksState] = useState<BlocksState>("loading");
  const [importsFailed, setImportsFailed] = useState(false);
  const [actasFailed, setActasFailed] = useState(false);
  // The email being written; the counter reloads the open order once it is sent.
  const [mail, setMail] = useState<MessageTo | null>(null);
  const [mailsSent, setMailsSent] = useState(0);
  // The booking whose balance is being marked as received.
  const [paying, setPaying] = useState<Booking | null>(null);
  const [changing, setChanging] = useState<Booking | null>(null);
  const [invoicing, setInvoicing] = useState<string | null>(null); // the order key
  // One link at a time: a second click would void the link just sent.
  const sending = useRef(false);
  // Kept here so that they survive opening an order and coming back.
  const [filter, setFilter] = useState<OrderFilter>({
    q: "",
    when: "future",
    vehicleId: "",
    source: "",
  });
  const [selected, setSelected] = useState<string | null>(null);
  const [calOffset, setCalOffset] = useState(0);
  // Private bookings feed for Yescapa / a calendar app (secret key in the URL).
  const [feeds, setFeeds] = useState<Feed[]>([]);
  // Yescapa: screenshot/text import box, email drafts and the Gmail forwarder setup.
  const [showYescapa, setShowYescapa] = useState(false);
  const [imports, setImports] = useState<ImportDraft[]>([]);
  const [importSetup, setImportSetup] = useState<{ key: string; script: string } | null>(null);
  const [importId, setImportId] = useState<string | null>(null);
  // Handover reports: "<contractId>-<kind>" -> draft | signed, and the one open full-screen.
  const [actaStatus, setActaStatus] = useState<Record<string, "draft" | "signed">>({});
  // The open order page: a contract id, or "b:<booking id>" for a booking without a contract.
  const [order, setOrder] = useState<string | null>(null);
  // The pickup wizard (full screen) of one contract.
  const [wizard, setWizard] = useState<string | null>(null);
  const [wizardStep, setWizardStep] = useState<number | undefined>();
  const [actaOpen, setActaOpen] = useState<{
    contractId: string;
    kind: "checkin" | "checkout";
  } | null>(null);

  const storedToken = () => {
    try {
      return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || "";
    } catch {
      return ""; /* storage blocked */
    }
  };
  const forgetToken = () => {
    try {
      localStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(TOKEN_KEY);
    } catch {
      /* ignore */
    }
  };

  // Every admin call: ?scope=admin + the session cookie (same origin), and the
  // legacy token header only when one is saved on this device.
  const api = useCallback(
    (path: string, init: RequestInit = {}) =>
      fetch(`/api/contract?scope=admin${path ? `&${path}` : ""}`, {
        ...init,
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "x-admin-token": token } : {}),
          ...(init.headers || {}),
        },
      }),
    [token],
  );

  // Same credentials, ?scope=acta (handover reports).
  const actaApi = useCallback(
    (path: string, init: RequestInit = {}) =>
      fetch(`/api/contract?scope=acta${path ? `&${path}` : ""}`, {
        ...init,
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "x-admin-token": token } : {}),
          ...(init.headers || {}),
        },
      }),
    [token],
  );

  const loadActas = useCallback(async () => {
    try {
      const r = await actaApi("view=summary");
      if (!r.ok) throw new Error();
      const j = (await r.json()) as {
        actas: { contractId: string; kind: string; status: "draft" | "signed" }[];
      };
      setActaStatus(
        Object.fromEntries(j.actas.map((a) => [`${a.contractId}-${a.kind}`, a.status])),
      );
      setActasFailed(false);
    } catch {
      setActasFailed(true); // the list works without it, but returns look unfinished
    }
  }, [actaApi]);

  useEffect(() => {
    void loadAuth();
    setToken(storedToken());
  }, []);

  // The section lives in the URL hash; a change (menu or "Back") closes the open order.
  const closeScreens = useCallback(() => {
    setOrder(null);
    setWizard(null);
    setWizardStep(undefined);
    setActaOpen(null);
    window.scrollTo(0, 0);
  }, []);
  useEffect(() => {
    let shown = window.location.hash;
    setSection(sectionOfHash(shown));
    const onHash = () => {
      if (window.location.hash === shown) return;
      if (!mayLeave()) {
        const { pathname, search } = window.location;
        window.history.replaceState(window.history.state, "", pathname + search + shown);
        return;
      }
      shown = window.location.hash;
      setSection(sectionOfHash(window.location.hash));
      closeScreens();
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [closeScreens]);

  /** Who am I for the admin: staff role and campers, or the login / no-access screen. */
  const checkAccess = useCallback(async () => {
    try {
      const r = await api("view=me");
      if (r.status === 503) {
        setPhase("login");
        return setNotice({
          kind: "err",
          text: "Доступ в админку не настроен: задайте ADMIN_EMAILS (или ADMIN_TOKEN) в Vercel.",
        });
      }
      if (r.status === 401) {
        if (token) {
          forgetToken();
          setToken("");
          setNotice({
            kind: "err",
            text: "Сохранённый токен не подошёл. Войдите через аккаунт сайта.",
          });
          return;
        }
        setPhase(auth.user ? "noaccess" : "login");
        return;
      }
      if (!r.ok) throw new Error();
      setMe((await r.json()) as Me);
      setPhase("ready");
    } catch {
      setPhase("login");
      setNotice({ kind: "err", text: "Не удалось связаться с сервером. Обновите страницу." });
    }
  }, [api, token, auth.user]);

  // Re-check when the session or the saved token changes (e.g. right after logging in).
  useEffect(() => {
    if (!auth.loaded) return;
    void checkAccess();
  }, [auth.loaded, auth.user, token, checkAccess]);

  const logout = useCallback(() => {
    forgetToken();
    setToken("");
    setMe(null);
    setPhase("login");
    setRows([]);
    setBookings([]);
    setImports([]);
    setFeeds([]);
    setBlocks([]);
    setBlocksState("loading");
    setLoaded(false);
    if (auth.user) void logoutAccount().catch(() => {});
  }, [auth.user]);

  // Apart from the orders: its failure must not break anything else.
  const loadBlocks = useCallback(async () => {
    try {
      const r = await api("view=blocks");
      if (!r.ok) throw new Error();
      setBlocks(((await r.json()) as { blocks: ClosedDays[] }).blocks);
      setBlocksState("ok");
    } catch {
      setBlocksState("failed");
    }
  }, [api]);

  const load = useCallback(async () => {
    setLoading(true);
    void loadBlocks();
    try {
      const [c, b, cal, imp] = await Promise.all([
        api(""),
        api("view=bookings"),
        me?.role === "owner" ? api("view=calendar") : Promise.resolve(null),
        api("view=imports"),
      ]);
      if (c.status === 401) {
        setPhase("login");
        setNotice({ kind: "err", text: "Сессия закончилась, войдите снова." });
        return;
      }
      if (!c.ok) throw new Error();
      setRows(((await c.json()) as { contracts: Row[] }).contracts);
      // Before the first paint of the to-do list: a returned camper is not a task.
      await loadActas();
      if (b.ok) setBookings(((await b.json()) as { bookings: Booking[] }).bookings);
      setBookingsFailed(!b.ok);
      if (cal?.ok) setFeeds(((await cal.json()) as { feeds?: Feed[] }).feeds || []);
      setImportsFailed(!imp.ok);
      if (imp.ok) {
        const j = (await imp.json()) as {
          imports: ImportDraft[];
          setup: { key: string; script: string } | null;
        };
        setImports(j.imports || []);
        setImportSetup(j.setup);
      }
      setLoaded(true);
      setLoadError(false);
    } catch {
      setLoadError(true);
      setNotice({
        kind: "err",
        text: "Не удалось загрузить данные. Проверьте соединение и обновите.",
      });
    } finally {
      setLoading(false);
    }
  }, [api, me, loadActas, loadBlocks]);

  useEffect(() => {
    if (phase === "ready") void load();
  }, [phase, load]);

  // Back from the guest's signature on this device (/admin/contratos?id=…): open that contract.
  const openedFromLink = useRef(false);
  useEffect(() => {
    if (openedFromLink.current || !rows.length) return;
    const id = new URLSearchParams(window.location.search).get("id");
    openedFromLink.current = true;
    const row = id ? rows.find((r) => r.id === id) : null;
    if (!id || !row) return;
    // Back from the guest's signature: straight to the lessor's signature.
    setOrder(id);
    if (row.status === "guest_signed") setWizard(id);
    // From the "pickup in one hour" email: straight into the pickup wizard.
    const params = new URLSearchParams(window.location.search);
    const start = params.get("start") === "1";
    if (start && ["pending", "submitted", "verified"].includes(row.status)) setWizard(id);
    // From the manager's page (/gestor): straight into a handover report.
    const acta = params.get("acta");
    if (acta === "checkin" || acta === "checkout") setActaOpen({ contractId: id, kind: acta });
  }, [rows]);

  // From /gestor: a site booking without a contract yet (?booking=<booking id>).
  const openedBooking = useRef(false);
  useEffect(() => {
    if (openedBooking.current || !bookings.length) return;
    const bid = new URLSearchParams(window.location.search).get("booking");
    openedBooking.current = true;
    if (bid && bookings.some((b) => b.id === bid)) setOrder(`b:${bid}`);
  }, [bookings]);

  /** Opened from the manager's simple page: "back" goes there, not to the full list. */
  const gestorBack = useMemo(() => {
    if (typeof window === "undefined") return null;
    const params = new URLSearchParams(window.location.search);
    if (params.get("from") !== "gestor") return null;
    const lang = params.get("lang");
    return `/gestor${lang ? `?lang=${encodeURIComponent(lang)}` : ""}`;
  }, []);

  function loginWithToken(e: React.FormEvent) {
    e.preventDefault();
    const value = (e.currentTarget as HTMLFormElement).querySelector("input")?.value.trim() || "";
    if (!value) return;
    try {
      (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, value);
    } catch {
      /* ignore */
    }
    setNotice(null);
    setToken(value);
  }

  // ── campers ──
  const myVehicles = me?.vehicles || [];
  const showVehicle = !!me?.multiVehicle; // labels and the select only with several campers
  const vehicleName = (id: string) => myVehicles.find((v) => v.id === id)?.label || id;
  const defaultVehicleId = myVehicles[0]?.id;

  const formError = useMemo(() => {
    if (!form.guestName.trim()) return "Укажите имя клиента";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) return "Укажите e-mail клиента";
    if (!form.startDate || !form.endDate) return "Укажите даты";
    if (form.endDate <= form.startDate) return "Дата возврата должна быть позже выдачи";
    return null;
  }, [form]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (formError) return setNotice({ kind: "err", text: formError });
    setBusy(true);
    setNotice(null);
    try {
      const r = await api("", {
        method: "POST",
        body: JSON.stringify({
          action: "create",
          ...form,
          vehicleId: form.vehicleId || defaultVehicleId,
          ...(importId ? { importId } : {}),
        }),
      });
      const j = (await r.json()) as {
        id?: string;
        link?: string;
        emailSent?: boolean;
        error?: string;
      };
      if (r.status === 403) throw new Error("Нет доступа к этому автодому.");
      if (!r.ok || !j.link || !j.id) throw new Error(j.error || "Ошибка");
      setNewLink({
        id: j.id,
        link: j.link,
        phone: form.phone,
        lang: form.language,
        name: form.guestName,
      });
      setNotice({
        kind: j.emailSent ? "ok" : "err",
        text: j.emailSent
          ? "Договор создан, письмо клиенту отправлено."
          : "Договор создан, но письмо НЕ отправилось. Отправьте ссылку в WhatsApp.",
      });
      setForm(EMPTY);
      setShowForm(false);
      setImportId(null);
      window.scrollTo({ top: 0, behavior: "smooth" });
      await load();
    } catch (err) {
      setNotice({ kind: "err", text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  function applyParsed(p: Parsed, fromImport: string | null, draftVehicleId?: string | null) {
    // The camper: from the email draft, else by the plate Yescapa shows ("Vehículo 1022MPG").
    const byPlate = p.plate ? vehicleByPlate(p.plate)?.id : undefined;
    const wanted = draftVehicleId || byPlate;
    const mine = wanted && myVehicles.some((v) => v.id === wanted) ? wanted : defaultVehicleId;
    setForm({ ...formFromParsed(p), vehicleId: mine });
    setImportId(fromImport);
    setShowYescapa(false);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
    const miss = missingFields(p);
    if (p.plate && wanted !== mine) {
      setNotice({
        kind: "err",
        text: `Номер ${p.plate} не совпадает с вашими автодомами. Проверьте автодом в форме.`,
      });
      return;
    }
    setNotice(
      miss.length
        ? {
            kind: "err",
            text: `Проверьте форму: не нашёл ${miss.join(", ")}. Остальное заполнено.`,
          }
        : {
            kind: "ok",
            text: "Форма заполнена из брони Yescapa. Проверьте данные и создайте договор.",
          },
    );
  }

  /** POST to the admin API; null when the network failed. */
  const post = (body: Record<string, string>) =>
    api("", { method: "POST", body: JSON.stringify(body) }).catch(() => null);

  async function dismissImport(d: ImportDraft) {
    const res = await post({ action: "import_dismiss", importId: d.id });
    if (!res?.ok) return setNotice({ kind: "err", text: "Не удалось скрыть бронь." });
    setImports((xs) => xs.filter((x) => x.id !== d.id));
  }

  async function reissue(r: Row) {
    if (sending.current) return;
    sending.current = true;
    setNotice({ kind: "ok", text: "Отправляю ссылку…" });
    const res = await post({ action: "resend", id: r.id });
    const j = ((await res?.json().catch(() => null)) || {}) as {
      link?: string;
      emailSent?: boolean;
      error?: string;
    };
    sending.current = false;
    if (!res?.ok || !j.link)
      return setNotice({
        kind: "err",
        text: j.error || "Нет ответа сервера. Письмо могло уйти: проверьте, прежде чем повторять.",
      });
    setNewLink({ id: r.id, link: j.link, phone: r.phone, lang: r.language, name: r.guestName });
    setNotice({
      kind: "ok",
      text: j.emailSent
        ? "Новая ссылка отправлена на e-mail клиента. Старая больше не работает."
        : "Новая ссылка создана, письмо не отправилось.",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
    await load();
  }

  async function cancel(r: Row) {
    if (!window.confirm(`Отменить договор для ${r.guestName}? Ссылка перестанет работать.`)) return;
    const res = await post({ action: "cancel", id: r.id });
    if (!res?.ok)
      return setNotice({
        kind: "err",
        text: "Не удалось отменить. Договор, по которому уже есть счет, отменить нельзя.",
      });
    setNotice({ kind: "ok", text: "Договор отменён." });
    await load();
  }

  async function remove(r: Row) {
    if (
      !window.confirm(
        `Удалить договор ${r.guestName} навсегда? Вместе с ним удалятся PDF, подписи, фото документов и акты. Вернуть будет нельзя.`,
      )
    )
      return false;
    const res = await post({ action: "delete", id: r.id });
    if (!res?.ok) {
      setNotice({
        kind: "err",
        text: "Не удалось удалить. Удалить можно только отменённый или тестовый (TEST) договор без счета.",
      });
      return false;
    }
    setNotice({ kind: "ok", text: "Договор удалён." });
    await load();
    return true;
  }

  async function pdf(id: string) {
    const win = window.open("", "_blank");
    const res = await api(`id=${id}&pdf=1`);
    if (!res.ok) {
      win?.close();
      return setNotice({ kind: "err", text: "PDF не найден." });
    }
    const url = URL.createObjectURL(await res.blob());
    if (win) win.location.href = url;
    else window.location.href = url;
  }

  function contractFromBooking(b: Booking) {
    setImportId(null); // a Yescapa draft opened before must not be closed by this contract
    setForm({
      guestName: b.guestName,
      email: b.guestEmail,
      phone: b.guestPhone,
      source: "web",
      language: "en",
      startDate: b.startDate,
      endDate: b.endDate,
      pickupTime: b.pickupTime || "10:00",
      returnTime: b.returnTime || "10:00",
      priceTotal: String(b.totalWithIva ?? ""),
      bookingRef: b.bookingRef,
      vehicleId: b.vehicleId,
      extras: (b.extraIds || []).filter((x) => x !== "cleaning_fee"),
    });
    setShowForm(true);
    setNotice({
      kind: "ok",
      text: "Данные брони подставлены. Проверьте язык клиента и нажмите «Создать».",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ── orders: every contract + every site booking that has no contract yet ──
  const today = madridToday();
  const incomplete = bookingsFailed || importsFailed || actasFailed;
  const orders = useMemo(
    () => buildOrders({ rows, bookings, actaStatus, today }),
    [rows, bookings, actaStatus, today],
  );

  function runAction(action: OrderAction, key: string) {
    const o = orders.find((x) => x.key === key);
    if (!o) return;
    if (action === "message") {
      setMail({
        ref: o.row ? { id: o.row.id } : { bookingId: o.booking?.id || "" },
        name: o.name,
        email: o.row?.email || o.booking?.guestEmail || "",
        language:
          rows.find((x) => x.id === o.row?.id)?.language ||
          bookings.find((x) => x.id === o.booking?.id)?.language ||
          "",
        source: o.source,
      });
      return;
    }
    if (action === "payment") {
      setPaying(bookings.find((x) => x.id === o.booking?.id) || null);
      return;
    }
    if (action === "contract") {
      const b = bookings.find((x) => x.id === o.booking?.id);
      if (b) contractFromBooking(b);
      return;
    }
    const r = rows.find((x) => x.id === o.row?.id);
    if (!r) return;
    if (action === "wizard") setWizard(r.id);
    else if (action === "checkin" || action === "checkout")
      setActaOpen({ contractId: r.id, kind: action });
    else if (action === "pdf") void pdf(r.id);
    else if (action === "cancel") void cancel(r);
    else if (
      window.confirm(
        `Отправить ${r.guestName} новую ссылку на договор? Старая перестанет работать.`,
      )
    )
      void reissue(r);
  }

  /** Owner: the camper came back early (day) or the mark is taken off (null). */
  async function markReturned(
    bookingId: string,
    day: string | null,
  ): Promise<{ ok: boolean; message: string }> {
    const res = await post({ action: "booking_return", bookingId, returnedOn: day || "" });
    const data = (await res?.json().catch(() => null)) as {
      booking?: Booking;
      code?: string;
      dates?: string[];
      stillClosed?: string[];
      calendarOk?: boolean;
    } | null;
    const list = (days: string[]) => days.map((d) => d.split("-").reverse().join(".")).join(", ");
    if (res?.ok && data?.booking) {
      keepBooking(data.booking);
      const said = [];
      if (data.stillClosed?.length)
        said.push(
          `Отметка сохранена, но эти дни ещё закрыты: ${list(data.stillClosed)}. Их держит Yescapa или даты, закрытые вручную. Откройте их там.`,
        );
      if (data.calendarOk === false)
        said.push(
          "Отметка сохранена, но календарь прочитан не полностью. Проверьте позже, открылись ли дни на сайте.",
        );
      return { ok: true, message: said.join(" ") };
    }
    const failed = (message: string) => ({ ok: false, message });
    if (data?.code === "dates_booked") {
      return failed(`Нельзя: эти дни уже заняты (${list(data.dates || [])}).`);
    }
    const why: Record<string, string> = {
      return_date: "Нужна дата от начала аренды до сегодня, раньше дня возврата по брони.",
      availability_unavailable:
        "Не удалось проверить календарь Yescapa. Ничего не изменено, попробуйте позже.",
      conflict: "Бронь только что изменилась. Обновите страницу и повторите.",
      busy: "По брони идет возврат денег. Попробуйте позже.",
      not_signed: "Договор не подписан.",
      booking_cancelled: "Бронь отменена.",
      not_started: "Аренда еще не началась.",
    };
    return failed(
      why[data?.code || ""] || "Не сохранилось. Обновите страницу и попробуйте еще раз.",
    );
  }

  const keepBooking = (b: Booking) => setBookings((all) => all.map((x) => (x.id === b.id ? b : x)));

  async function voidPayment(bookingId: string, paymentId: string, amount: number) {
    if (!window.confirm(`Отменить отметку ${amount} €? Остаток снова станет больше.`)) return;
    const res = await post({ action: "payment_void", bookingId, paymentId });
    const data = res?.ok ? ((await res.json().catch(() => null)) as { booking: Booking }) : null;
    if (data?.booking) keepBooking(data.booking);
    else
      window.alert(
        res?.status === 409
          ? "Отметка не отменена: по брони уже выставлен счет или идет возврат денег."
          : "Отметка не отменена. Обновите страницу и попробуйте еще раз.",
      );
  }

  function runTask(t: Task) {
    if (t.action === "import") {
      const d = imports.find((x) => x.id === t.importId);
      if (d) applyParsed(d.parsed, d.id, d.vehicleId);
      return;
    }
    if (!t.orderKey) return;
    const action: OrderAction =
      t.action === "return"
        ? "checkout"
        : t.action === "remind" || t.action === "contract"
          ? t.action
          : "wizard";
    runAction(action, t.orderKey);
  }

  function openNewOrder() {
    if (!showForm && importId) {
      setForm(EMPTY);
      setImportId(null);
    }
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openYescapa() {
    setShowForm(false);
    setShowYescapa(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const field = (
    k: keyof Form,
    label: string,
    type = "text",
    extra: Record<string, string> = {},
  ) => (
    <label className="block text-sm">
      <span className="mb-1 block text-muted-foreground">{label}</span>
      <input
        className={inputCls}
        type={type}
        value={form[k]}
        onChange={(e) => setForm({ ...form, [k]: e.target.value })}
        {...extra}
      />
    </label>
  );

  // ── login screens ──
  if (phase !== "ready") {
    return (
      <main className="mx-auto max-w-sm bg-background px-4 py-16 text-foreground">
        <h1 className="font-display text-2xl">Админка</h1>
        <p className="mt-1 text-sm text-muted-foreground">Camper Retreat VLC</p>
        {phase === "checking" && (
          <Loader2 className="mt-6 h-5 w-5 animate-spin text-muted-foreground" />
        )}
        {phase === "noaccess" && (
          <div className="mt-6 rounded-xl border border-border p-4 text-sm">
            <p>
              У аккаунта <strong>{auth.user?.email}</strong> нет доступа к админке.
            </p>
            <p className="mt-2 text-muted-foreground">
              Попросите владельца добавить эту почту: «Настройки» → «Доступ к админке», либо войдите
              другим аккаунтом.
            </p>
            <button className={`${btn} mt-4`} onClick={logout}>
              <LogOut className="h-4 w-4" /> Выйти
            </button>
          </div>
        )}
        {phase === "login" && (
          <>
            <button className={`${btnPrimary} mt-6 w-full`} onClick={() => openLogin()}>
              Войти через аккаунт сайта
            </button>
            <p className="mt-2 text-xs text-muted-foreground">
              Код на e-mail, Google или ключ доступа (passkey).
            </p>
            <button
              className={`mt-4 min-h-11 text-xs text-muted-foreground underline ${focusRing}`}
              onClick={() => setShowToken((v) => !v)}
            >
              Войти по токену (старый способ)
            </button>
            {showToken && (
              <form onSubmit={loginWithToken}>
                <input
                  className={`${inputCls} mt-3`}
                  type="password"
                  placeholder="Токен (ADMIN_TOKEN)"
                  autoComplete="current-password"
                />
                <label className="mt-3 flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                  />{" "}
                  Запомнить на этом устройстве
                </label>
                <button className={`${btnPrimary} mt-4 w-full`}>Войти</button>
              </form>
            )}
          </>
        )}
        {notice && <p className="mt-3 text-sm text-destructive">{notice.text}</p>}
        <LoginDialog />
      </main>
    );
  }

  // ── main ──
  const mailDialog = mail && (
    <MessageDialog
      to={mail}
      api={api}
      onClose={() => setMail(null)}
      onSent={() => setMailsSent((n) => n + 1)}
    />
  );
  const payDialog = paying && (
    <ReceivedDialog<Booking>
      key={paying.id}
      bookingId={paying.id}
      name={paying.guestName}
      due={paying.remainingAmount}
      api={api}
      onClose={() => setPaying(null)}
      onStale={() => void load()}
      onSaved={(b) => {
        keepBooking(b);
        setPaying(null);
      }}
    />
  );
  const changeDialog = changing && (
    <ChangeDialog
      booking={changing}
      owner={me?.role === "owner"}
      api={api}
      onClose={() => setChanging(null)}
      onSaved={() => {
        setChanging(null);
        void load();
        setMailsSent((n) => n + 1); // the open order reads its contract again
      }}
    />
  );
  // Every full screen below keeps the menu; choosing a section closes the screen.
  const inShell = (screen: ReactNode, bar = false) => (
    <AdminShell
      bar={bar}
      section={section}
      owner={me?.role === "owner"}
      onNavigate={() => {
        if (wizard) void load();
        if (actaOpen) void loadActas();
        closeScreens();
      }}
    >
      {screen}
    </AdminShell>
  );
  if (actaOpen) {
    return inShell(
      <ActaEditor
        contractId={actaOpen.contractId}
        kind={actaOpen.kind}
        api={actaApi}
        onClose={() => {
          setActaOpen(null);
          setWizard(null);
          setWizardStep(undefined);
          void loadActas();
          if (wizard) void load();
        }}
        onNext={() => {
          setWizardStep(undefined);
          setWizard(actaOpen.contractId);
          setActaOpen(null);
          void loadActas();
        }}
        onBack={() => {
          setWizardStep(1);
          setWizard(actaOpen.contractId);
          setActaOpen(null);
        }}
      />,
    );
  }

  if (wizard) {
    return inShell(
      <HandoverWizard
        api={api}
        actaApi={actaApi}
        contractId={wizard}
        owner={me?.role === "owner"}
        hasSignature={!!me?.hasSignature}
        ownerName={me?.signerName || ""}
        staffName={me?.name || ""}
        startStep={wizardStep}
        onOpenActa={() => setActaOpen({ contractId: wizard, kind: "checkin" })}
        onPdf={() => void pdf(wizard)}
        onClose={() => {
          setWizard(null);
          setWizardStep(undefined);
          void load();
        }}
      />,
    );
  }

  const openOrder = order ? orders.find((o) => o.key === order) : null;
  if (order && openOrder) {
    const r = rows.find((x) => x.id === openOrder.row?.id) || null;
    const booking = bookings.find((x) => x.id === openOrder.booking?.id) || null;
    return inShell(
      <>
        {mailDialog}
        {payDialog}
        {changeDialog}
        {invoicing === order && (
          <InvoiceDialog
            order={r ? { id: r.id } : { bookingId: booking?.id || "" }}
            name={openOrder.name}
            api={api}
            onClose={() => setInvoicing(null)}
          />
        )}
        <OrderView
          key={`${order}-${mailsSent}`}
          onMessage={() => runAction("message", order)}
          onPayment={() => runAction("payment", order)}
          onChange={() => setChanging(booking)}
          onPayLink={async () => {
            const res = await post({ action: "pay_link", bookingId: booking?.id || "" });
            const data = res?.ok
              ? ((await res.json().catch(() => null)) as { url?: string })
              : null;
            return data?.url || null;
          }}
          onInvoice={me?.role === "owner" ? () => setInvoicing(order) : undefined}
          onReturned={
            me?.role === "owner" && booking ? (day) => markReturned(booking.id, day) : undefined
          }
          onVoidPayment={(id, amount) => booking && void voidPayment(booking.id, id, amount)}
          api={api}
          actaApi={actaApi}
          row={r}
          booking={booking}
          dropped={!!r && openOrder.cancelled && r.status !== "cancelled"}
          vehicle={showVehicle ? vehicleName(openOrder.vehicleId) : ""}
          onBack={() => (gestorBack ? window.location.assign(gestorBack) : setOrder(null))}
          onWizard={() => r && setWizard(r.id)}
          onActa={(kind) => r && setActaOpen({ contractId: r.id, kind })}
          onPdf={() => r && void pdf(r.id)}
          onReissue={() => {
            if (!r) return;
            setOrder(null);
            void reissue(r);
          }}
          onCancel={() => {
            if (!r) return;
            void cancel(r).then(() => setOrder(null));
          }}
          onDelete={
            me?.role === "owner"
              ? () => {
                  if (!r) return;
                  void remove(r).then((ok) => ok && setOrder(null));
                }
              : undefined
          }
          onCreateContract={() => {
            if (!booking) return;
            setOrder(null);
            contractFromBooking(booking);
          }}
        />
      </>,
    );
  }

  const vehicles = myVehicles;
  const waiting = loadError ? (
    <div role="alert" className={`${panel} text-sm`}>
      <p>Не удалось загрузить заказы. Проверьте соединение.</p>
      <button className={`${btn} mt-3`} onClick={() => void load()} disabled={loading}>
        Повторить
      </button>
    </div>
  ) : (
    <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="h-5 w-5 animate-spin" /> Загружаю заказы…
    </p>
  );

  if (section === "reviews") return inShell(<GuestReviews api={api} />, true);
  if (section === "places-ugc") return inShell(<GuestPlacesScreen api={api} />, true);
  if (section === "finance") {
    return inShell(
      <FinanceScreen
        api={api}
        vehicles={myVehicles}
        filter={financeFilter}
        onFilter={setFinanceFilter}
        canOpen={(key) => orders.some((o) => o.key === key)}
        onOpen={setOrder}
      />,
      true,
    );
  }
  if (section === "stats") {
    // Half of the data would give numbers that look right: better none.
    if (!loadError && !loading && (bookingsFailed || blocksState === "failed")) {
      return inShell(
        <main className="mx-auto min-h-screen max-w-3xl space-y-4 px-4 pb-28 pt-4">
          <h1 className="font-display text-2xl">Статистика</h1>
          <p role="alert" className="text-sm text-destructive">
            Не все данные загрузились, поэтому цифр нет.
          </p>
          <button type="button" className={btn} onClick={() => void load()}>
            Загрузить еще раз
          </button>
        </main>,
        true,
      );
    }
    return inShell(
      waiting && (loadError || loading || blocksState === "loading") ? (
        <main className="px-4 py-6">{waiting}</main>
      ) : (
        <StatsScreen
          api={api}
          orders={orders}
          blocks={blocks}
          imports={imports}
          importsFailed={importsFailed}
          vehicleIds={myVehicles.map((v) => v.id)}
          filter={statsFilter}
          onFilter={setStatsFilter}
        />
      ),
      true,
    );
  }
  if (section === "campers") return inShell(<CampersScreen api={api} />, true);
  if (section === "design") return inShell(<DesignScreen api={api} />, true);
  if (section === "articles") return inShell(<ArticlesScreen api={api} />, true);
  if (section === "register") {
    return inShell(
      <RentalRegister
        api={api}
        orderOf={(number) =>
          orders.find((o) => o.row && (o.row.number || o.row.id) === number)?.key || null
        }
        onOpen={setOrder}
      />,
      true,
    );
  }

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <AdminNav section={section} owner={me?.role === "owner"} />
      {mailDialog}
      {payDialog}
      <main className="min-w-0 flex-1 space-y-4 px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-4 lg:px-7 lg:pb-16">
        {/* Log out lives in "Настройки" and "Еще"; the today screen has its own header. */}
        {section !== "today" && (
          <div className="flex items-center justify-between gap-2">
            <p className="min-w-0 break-words text-xs text-muted-foreground">
              {me?.email && (
                <>
                  {me.email} ·{" "}
                  {me.role === "owner"
                    ? "владелец"
                    : `менеджер: ${myVehicles.map((v) => v.city).join(", ") || "нет машин"}`}
                </>
              )}
              {me?.role === "manager" && (
                <>
                  {" · "}
                  <a href="/gestor" className="underline">
                    простой вид
                  </a>
                </>
              )}
            </p>
            <div className="flex shrink-0 gap-2">
              <button
                className={`${btn} w-11 px-0`}
                onClick={() => void load()}
                disabled={loading}
                aria-label="Обновить"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              </button>
              {(section === "more" || section === "settings") && (
                <button className={btn} onClick={logout}>
                  <LogOut className="h-4 w-4" /> Выйти
                </button>
              )}
            </div>
          </div>
        )}

        {notice && (
          <div role="status" className="sticky top-2 z-20 rounded-lg bg-background">
            <div
              className={`flex items-start justify-between gap-2 rounded-lg px-3 py-2 text-sm ${notice.kind === "ok" ? "bg-emerald-500/10 text-emerald-500" : "bg-destructive/10 text-destructive"}`}
            >
              <span>{notice.text}</span>
              <button onClick={() => setNotice(null)} aria-label="Скрыть" className={iconBtn}>
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {importsFailed && (
          <p role="alert" className="text-sm text-amber-500">
            Брони Yescapa из почты не загрузились: новая бронь может быть не видна. Обновите
            страницу.
          </p>
        )}
        {actasFailed && (
          <p role="alert" className="text-sm text-amber-500">
            Акты не загрузились: в делах может стоять возврат, который уже оформлен. Обновите
            страницу.
          </p>
        )}
        {bookingsFailed && (
          <p role="alert" className="text-sm text-amber-500">
            Брони сайта не загрузились: в списках есть только договоры. Обновите страницу.
          </p>
        )}

        {newLink && (
          <LinkBox
            link={newLink.link}
            phone={newLink.phone}
            lang={newLink.lang}
            name={newLink.name}
            onClose={() => setNewLink(null)}
          />
        )}

        {showYescapa && !showForm && (
          <YescapaPaste
            onParsed={(p) => applyParsed(p, null)}
            onClose={() => setShowYescapa(false)}
          />
        )}

        {showForm && (
          <form onSubmit={create} className={panel}>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Новый договор</h2>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                aria-label="Закрыть"
                className={iconBtn}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {myVehicles.length > 1 && (
                <label className="block text-sm sm:col-span-2">
                  <span className="mb-1 block text-muted-foreground">Автодом *</span>
                  <select
                    className={inputCls}
                    value={form.vehicleId || defaultVehicleId}
                    onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}
                  >
                    {myVehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.city} · {v.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {field("guestName", "Имя клиента *")}
              {field("email", "E-mail клиента *", "email", { inputMode: "email" })}
              {field("phone", "Телефон (для WhatsApp)", "tel", {
                placeholder: "+34 600 000 000",
              })}
              {field("bookingRef", "Номер брони (Yescapa / сайт)")}
              {field("startDate", "Выдача *", "date")}
              {field("pickupTime", "Время выдачи", "time")}
              {field("endDate", "Возврат *", "date")}
              {field("returnTime", "Время возврата", "time")}
              {field("priceTotal", "Сумма, € (с НДС)", "number", { inputMode: "decimal" })}
              <label className="block text-sm">
                <span className="mb-1 block text-muted-foreground">Пробег</span>
                <select
                  className={inputCls}
                  value={
                    form.extras.includes("km_unlimited")
                      ? "km_unlimited"
                      : form.extras.includes("km_200")
                        ? "km_200"
                        : ""
                  }
                  onChange={(e) =>
                    setForm({
                      ...form,
                      extras: [
                        ...form.extras.filter((x) => !x.startsWith("km_")),
                        ...(e.target.value ? [e.target.value] : []),
                      ],
                    })
                  }
                >
                  <option value="">100 км в сутки (включено)</option>
                  <option value="km_200">200 км в сутки</option>
                  <option value="km_unlimited">Без ограничения</option>
                </select>
              </label>
              <fieldset className="text-sm sm:col-span-2">
                <legend className="mb-1 text-muted-foreground">Доп. опции</legend>
                <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                  {OPTION_KEYS.map((k) => (
                    <label key={k} className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={form.extras.includes(k)}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            extras: e.target.checked
                              ? [...form.extras, k]
                              : form.extras.filter((x) => x !== k),
                          })
                        }
                      />
                      {EXTRA_LABELS[k]?.ru || k}
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="block text-sm">
                <span className="mb-1 block text-muted-foreground">Источник</span>
                <select
                  className={inputCls}
                  value={form.source}
                  onChange={(e) => setForm({ ...form, source: e.target.value })}
                >
                  <option value="yescapa">Yescapa</option>
                  <option value="web">Сайт</option>
                  <option value="other">Другое</option>
                </select>
              </label>
              <label className="block text-sm sm:col-span-2">
                <span className="mb-1 block text-muted-foreground">
                  Язык письма и страницы подписи
                </span>
                <select
                  className={inputCls}
                  value={form.language}
                  onChange={(e) => setForm({ ...form, language: e.target.value })}
                >
                  <option value="es">Испанский</option>
                  <option value="en">Английский</option>
                  <option value="ru">Русский</option>
                  <option value="uk">Украинский</option>
                  <option value="pl">Польский</option>
                  <option value="fr">Французский</option>
                  <option value="de">Немецкий (страница на английском)</option>
                  <option value="it">Итальянский (страница на английском)</option>
                  <option value="nl">Нидерландский (страница на английском)</option>
                </select>
              </label>
            </div>
            {form.startDate && form.endDate && form.endDate > form.startDate && (
              <p className="mt-2 text-sm text-muted-foreground">
                {nights(form.startDate, form.endDate)} ноч.
              </p>
            )}
            <button
              disabled={busy || !!formError}
              className={`${btnPrimary} mt-4 w-full sm:w-auto`}
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Создать и отправить клиенту"}
            </button>
            {formError && <p className="mt-2 text-xs text-muted-foreground">{formError}</p>}
          </form>
        )}

        {section === "more" || section === "settings" ? (
          <div className="max-w-xl text-sm">
            {/* The phone has no sidebar: "Еще" is these links and the settings below. */}
            {section === "more" && (
              <div className="mb-6 space-y-3">
                {me?.role === "owner" && (
                  <a href="#finance" className={rowLink}>
                    <span className="font-semibold">Финансы</span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
                  </a>
                )}
                {me?.role === "owner" && (
                  <a href="#design" className={rowLink}>
                    <span className="font-semibold">Дизайн сайта</span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
                  </a>
                )}
                <a href="#register" className={rowLink}>
                  <span className="font-semibold">Журнал МВД</span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
                </a>
                <a href="#reviews" className={rowLink}>
                  <span className="font-semibold">Оценки гостей</span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
                </a>
              </div>
            )}
            <h1 className="font-display text-2xl">Настройки</h1>
            {feeds.length > 0 && (
              <details className="mt-4 rounded-xl border border-border p-3 text-sm">
                <summary className={`cursor-pointer py-3 font-semibold ${focusRing}`}>
                  Календарь броней сайта (для Yescapa)
                </summary>
                <p className="mt-2 text-muted-foreground">
                  Закрытая ссылка: вставьте её в Yescapa (импорт календаря) или в календарь
                  телефона. Никому больше не передавайте — по ней видны даты всех броней.
                  {feeds.length > 1
                    ? " У каждого автодома своя ссылка: вставьте её в объявление этого автодома."
                    : ""}
                </p>
                {feeds.map((f) =>
                  f.url ? (
                    <div key={f.id} className="mt-2">
                      {feeds.length > 1 && (
                        <p className="mb-1 text-xs text-muted-foreground">{f.label}</p>
                      )}
                      <div className="flex gap-2">
                        <input
                          readOnly
                          value={f.url}
                          className="w-full rounded-md border border-border bg-background px-2 py-1 text-xs"
                          onFocus={(e) => e.currentTarget.select()}
                        />
                        <button
                          className={btn}
                          onClick={() => {
                            void navigator.clipboard?.writeText(f.url || "");
                            setNotice({ kind: "ok", text: "Ссылка на календарь скопирована." });
                          }}
                        >
                          Копировать
                        </button>
                      </div>
                    </div>
                  ) : null,
                )}
              </details>
            )}

            {me?.staff && (
              <StaffAccess
                staff={me.staff}
                vehicles={me.vehicles}
                vehicleName={vehicleName}
                api={api}
                onChange={(added) =>
                  setMe((m) => (m?.staff ? { ...m, staff: { ...m.staff, added } } : m))
                }
              />
            )}

            {me && (
              <OwnerSignature
                api={api}
                has={!!me.hasSignature}
                owner={me.role === "owner"}
                name={me.signerName || ""}
                onSaved={(ok) => {
                  if (ok) setMe((m) => (m ? { ...m, hasSignature: true } : m));
                  setNotice(
                    ok
                      ? { kind: "ok", text: "Подпись сохранена." }
                      : { kind: "err", text: "Не удалось сохранить подпись." },
                  );
                }}
              />
            )}

            <GmailSetup
              setup={importSetup}
              onCopied={() => setNotice({ kind: "ok", text: "Код скрипта скопирован." })}
            />
          </div>
        ) : !loaded ? (
          waiting
        ) : section === "bookings" ? (
          <>
            <ImportsPanel
              imports={imports}
              onUse={(d) => applyParsed(d.parsed, d.id, d.vehicleId)}
              onDismiss={(d) => void dismissImport(d)}
            />
            <BookingsScreen
              incomplete={incomplete}
              today={today}
              orders={orders}
              vehicles={vehicles}
              vehicleName={vehicleName}
              filter={filter}
              onFilter={setFilter}
              selected={selected}
              onSelect={setSelected}
              onOpen={setOrder}
              onAction={runAction}
              onNew={openNewOrder}
              onYescapa={openYescapa}
            />
          </>
        ) : section === "calendar" ? (
          <CalendarScreen
            orders={orders}
            blocks={blocks}
            blocksState={blocksState}
            vehicles={vehicles}
            offset={calOffset}
            onOffset={setCalOffset}
            onNew={openNewOrder}
            onOpen={setOrder}
          />
        ) : (
          <TodayScreen
            incomplete={incomplete}
            today={today}
            orders={orders}
            tasks={tasksOf(orders, imports, today)}
            blocks={blocks}
            blocksState={blocksState}
            vehicles={vehicles}
            loading={loading}
            onRefresh={() => void load()}
            onTask={runTask}
            onOpen={setOrder}
            onNew={openNewOrder}
            onYescapa={openYescapa}
          />
        )}
      </main>
    </div>
  );
}
