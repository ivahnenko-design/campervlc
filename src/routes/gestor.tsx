// The camper manager's entry (/gestor): log in, see the bookings of your own camper,
// one big button per booking for the next step. Phone first, Russian or Spanish
// (?lang=ru / ?lang=es). The steps themselves (pickup wizard, handover reports, order
// page) open in /admin/contratos with a deep link and come back here.
// What a manager may see is decided by the server (api/_lib/staff.js): his campers only.
import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { CalendarX2, ChevronRight, Loader2, LogOut, RefreshCw } from "lucide-react";
import { LoginDialog } from "@/components/LoginDialog";
import { loadAuth, logout as logoutAccount, openLogin, useAuth } from "@/lib/auth";
import { getVehicle } from "../../shared/vehicles.js";

export const Route = createFileRoute("/gestor")({
  head: () => ({
    meta: [
      { title: "Gestor | Camper Retreat" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: Gestor,
});

type L = "ru" | "es";

const TX = {
  ru: {
    title: "Мой автодом",
    login: "Войти",
    loginHint: "Код на e-mail, Google или ключ доступа (passkey). Используйте e-mail, который вы дали владельцу.",
    noAccess: (e: string) => `У аккаунта ${e} нет доступа. Напишите владельцу, чтобы он добавил этот e-mail.`,
    otherAccount: "Войти другим аккаунтом",
    loadError: "Не удалось загрузить. Проверьте интернет и обновите.",
    refresh: "Обновить",
    logout: "Выйти",
    owner: "Вы владелец: видите все автодомы.",
    notBookable: "Автодом пока не открыт для бронирования на сайте. Брони появятся здесь.",
    soon: "Ближайшие",
    now: "Сейчас в аренде",
    past: "Прошедшие",
    showPast: (n: number) => `Показать прошедшие (${n})`,
    empty: "Пока нет бронирований.",
    nights: (n: number) => `${n} ноч.`,
    step: {
      booking: "Бронь с сайта, договора ещё нет",
      pending: "Договор не оформлен",
      submitted: "Клиент прислал данные",
      verified: "Выдача начата",
      guest_signed: "Клиент подписал, нужна ваша подпись",
      signed: "Договор подписан",
      returnDue: "Нужно оформить возврат",
      returned: "Возврат оформлен",
    },
    action: {
      start: "Начать выдачу",
      continue: "Продолжить выдачу",
      sign: "Подписать договор",
      checkout: "Оформить возврат",
      open: "Открыть",
      booking: "Открыть бронь",
    },
    dates: {
      title: "Закрытые даты",
      hint: "Сдали напрямую, сервис или своя поездка: закройте дни, и на сайте их никто не купит. В календаре сайта они станут занятыми в течение часа, оплата закрывается сразу.",
      none: "Закрытых дат нет.",
      add: "Закрыть даты",
      camper: "Автодом",
      from: "С",
      to: "По (включительно)",
      note: "Пометка для себя, без данных клиента",
      save: "Закрыть",
      cancel: "Отмена",
      open: "Открыть снова",
      sure: "Да, открыть даты",
      contract: "Новый договор для прямой аренды",
      booked: (d: string) => `Эти дни уже заняты бронью с сайта: ${d}. Даты не закрыты.`,
      errors: {
        dates_invalid: "Проверьте даты: день «по» не может быть раньше дня «с».",
        dates_past: "Эти даты уже прошли.",
        dates_too_long: "Слишком длинный период, максимум 190 дней.",
        other: "Не сохранилось. Проверьте интернет и попробуйте ещё раз.",
      },
    },
    full: "Полная админка",
  },
  es: {
    title: "Mi autocaravana",
    login: "Entrar",
    loginHint: "Código por e-mail, Google o llave de acceso (passkey). Usa el e-mail que diste al propietario.",
    noAccess: (e: string) => `La cuenta ${e} no tiene acceso. Pide al propietario que añada este e-mail.`,
    otherAccount: "Entrar con otra cuenta",
    loadError: "No se pudo cargar. Revisa la conexión y actualiza.",
    refresh: "Actualizar",
    logout: "Salir",
    owner: "Eres el propietario: ves todas las autocaravanas.",
    notBookable: "La autocaravana aún no se puede reservar en la web. Las reservas aparecerán aquí.",
    soon: "Próximas",
    now: "Alquiladas ahora",
    past: "Pasadas",
    showPast: (n: number) => `Ver pasadas (${n})`,
    empty: "Todavía no hay reservas.",
    nights: (n: number) => `${n} noches`,
    step: {
      booking: "Reserva de la web, sin contrato todavía",
      pending: "Contrato sin rellenar",
      submitted: "El cliente ha enviado sus datos",
      verified: "Entrega empezada",
      guest_signed: "El cliente ha firmado, falta tu firma",
      signed: "Contrato firmado",
      returnDue: "Falta la devolución",
      returned: "Devolución hecha",
    },
    action: {
      start: "Empezar la entrega",
      continue: "Seguir con la entrega",
      sign: "Firmar el contrato",
      checkout: "Hacer la devolución",
      open: "Abrir",
      booking: "Abrir la reserva",
    },
    dates: {
      title: "Fechas cerradas",
      hint: "Alquiler directo, taller o viaje propio: cierra los días y nadie podrá reservarlos en la web. El calendario se actualiza en menos de una hora; el pago se bloquea al momento.",
      none: "No hay fechas cerradas.",
      add: "Cerrar fechas",
      camper: "Autocaravana",
      from: "Desde",
      to: "Hasta (incluido)",
      note: "Nota para ti, sin datos del cliente",
      save: "Cerrar",
      cancel: "Cancelar",
      open: "Volver a abrir",
      sure: "Sí, abrir las fechas",
      contract: "Nuevo contrato para un alquiler directo",
      booked: (d: string) => `Estos días ya tienen una reserva de la web: ${d}. No se han cerrado.`,
      errors: {
        dates_invalid: "Revisa las fechas: el último día no puede ser anterior al primero.",
        dates_past: "Esas fechas ya han pasado.",
        dates_too_long: "Periodo demasiado largo, máximo 190 días.",
        other: "No se ha guardado. Revisa la conexión e inténtalo otra vez.",
      },
    },
    full: "Panel completo",
  },
} as const;

interface Me {
  role: "owner" | "manager";
  email: string | null;
  vehicles: { id: string; name: string; city: string; plate: string; label: string }[];
}
interface ContractRow {
  id: string;
  vehicleId: string;
  status: string;
  guestName: string;
  bookingRef: string;
  startDate: string;
  endDate: string;
  pickupTime: string;
  returnTime: string;
}
interface BookingRow {
  id: string;
  vehicleId: string;
  bookingRef: string;
  status: string;
  startDate: string;
  endDate: string;
  pickupTime: string | null;
  guestName: string;
}
interface BlockRow {
  id: string;
  vehicleId: string;
  startDate: string;
  endDate: string;
  note: string;
}
interface Item {
  key: string;
  name: string;
  vehicleId: string;
  start: string;
  end: string;
  time: string;
  step: keyof (typeof TX)["ru"]["step"];
  action: keyof (typeof TX)["ru"]["action"];
  href: string;
}

const todayIso = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
const dm = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}` : iso);
const nightsOf = (a: string, b: string) => Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000));

const btn = "inline-flex items-center justify-center gap-2 rounded-xl border border-border px-3 py-2 text-sm";
const btnPrimary =
  "inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3.5 text-base font-semibold text-primary-foreground";

/** Days closed by hand (direct rental, service, own trip): list, add, open again. */
function ClosedDates({ t, vehicles, canContract, get, refresh }: { refresh: boolean; t: (typeof TX)[L]; vehicles: Me["vehicles"]; canContract: boolean; get: (scope: "admin", path: string) => Promise<Response> }) {
  const d = t.dates;
  const [rows, setRows] = useState<BlockRow[] | null>(null);
  const [form, setForm] = useState<{ vehicleId: string; startDate: string; endDate: string; note: string } | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await get("admin", "view=blocks");
      if (!r.ok) throw new Error();
      setRows(((await r.json()) as { blocks: BlockRow[] }).blocks);
    } catch {
      setMsg(t.loadError);
    }
  }, [get, t]);
  // Also when the page's own "refresh" button finishes loading.
  useEffect(() => {
    if (!refresh) void load();
  }, [load, refresh]);

  const post = async (body: Record<string, string>) => {
    setBusy(true);
    setMsg("");
    try {
      const r = await fetch("/api/contract?scope=admin", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (r.ok) {
        setForm(null);
        setAsking(null);
        await load();
        return;
      }
      const j = (await r.json().catch(() => ({}))) as { code?: string; dates?: string[] };
      setMsg(
        j.code === "dates_booked"
          ? d.booked((j.dates || []).map(dm).join(", "))
          : d.errors[(j.code || "other") as keyof typeof d.errors] || d.errors.other,
      );
    } catch {
      setMsg(d.errors.other);
    } finally {
      setBusy(false);
    }
  };

  const today = todayIso();
  const shown = (rows || []).filter((r) => r.endDate >= today);
  const field = "mt-1 w-full rounded-xl border border-border bg-background px-3 py-3 text-base text-foreground [color-scheme:dark]";
  return (
    <section className="mt-8">
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">{d.title}</h2>
      <p className="mb-3 text-sm text-muted-foreground">{d.hint}</p>
      {rows && shown.length === 0 && <p className="mb-3 text-sm text-muted-foreground">{d.none}</p>}
      <ul className="space-y-2">
        {shown.map((r) => (
          <li key={r.id} className="rounded-xl border border-border px-4 py-3">
            <p className="font-semibold">
              {dm(r.startDate)} → {dm(r.endDate)}
              {vehicles.length > 1 ? ` · ${vehicles.find((v) => v.id === r.vehicleId)?.city || ""}` : ""}
            </p>
            {r.note && <p className="text-sm text-muted-foreground">{r.note}</p>}
            {asking === r.id ? (
              <div className="mt-2 flex gap-2">
                <button className={btn} disabled={busy} onClick={() => void post({ action: "block_remove", id: r.id })}>
                  {d.sure}
                </button>
                <button className={btn} disabled={busy} onClick={() => setAsking(null)}>
                  {d.cancel}
                </button>
              </div>
            ) : (
              <button className="mt-1 py-2 text-sm underline" onClick={() => setAsking(r.id)}>
                {d.open}
              </button>
            )}
          </li>
        ))}
      </ul>
      {msg && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {msg}
        </p>
      )}
      {form ? (
        <form
          className="mt-3 space-y-3 rounded-2xl border border-border p-4"
          onSubmit={(e) => {
            e.preventDefault();
            void post({ action: "block_add", ...form });
          }}
        >
          {vehicles.length > 1 && (
            <label className="block text-sm">
              {d.camper}
              <select className={field} value={form.vehicleId} onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} · {v.city}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="block text-sm">
            {d.from}
            <input type="date" required min={today} className={field} value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
          </label>
          <label className="block text-sm">
            {d.to}
            <input type="date" required min={form.startDate || today} className={field} value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
          </label>
          <label className="block text-sm">
            {d.note}
            <input type="text" maxLength={80} className={field} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </label>
          <button type="submit" className={btnPrimary} disabled={busy}>
            {busy && <Loader2 className="h-5 w-5 animate-spin" />} {d.save}
          </button>
          <button type="button" className={`${btn} w-full`} disabled={busy} onClick={() => setForm(null)}>
            {d.cancel}
          </button>
        </form>
      ) : (
        vehicles.length > 0 && (
          <button
            className={`${btn} mt-3 w-full py-3`}
            onClick={() => {
              setMsg("");
              setForm({ vehicleId: vehicles[0].id, startDate: "", endDate: "", note: "" });
            }}
          >
            <CalendarX2 className="h-4 w-4" /> {d.add}
          </button>
        )
      )}
      {canContract && (
        <a href="/admin/contratos" className={`${btn} mt-2 w-full py-3`}>
          {d.contract}
        </a>
      )}
    </section>
  );
}

function Gestor() {
  const { i18n } = useTranslation();
  const lang: L = i18n.language?.startsWith("ru") || i18n.language?.startsWith("uk") ? "ru" : "es";
  const t = TX[lang];
  const auth = useAuth();
  const [phase, setPhase] = useState<"checking" | "login" | "noaccess" | "ready">("checking");
  const [me, setMe] = useState<Me | null>(null);
  const [contracts, setContracts] = useState<ContractRow[]>([]);
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [returned, setReturned] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [showPast, setShowPast] = useState(false);

  const get = useCallback(
    (scope: "admin" | "acta", path: string) =>
      fetch(`/api/contract?scope=${scope}${path ? `&${path}` : ""}`, {
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
      }),
    [],
  );

  useEffect(() => {
    void loadAuth();
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const meRes = await get("admin", "view=me");
      if (meRes.status === 401 || meRes.status === 503) {
        setPhase(auth.user ? "noaccess" : "login");
        return;
      }
      if (!meRes.ok) throw new Error();
      setMe((await meRes.json()) as Me);
      const [c, b, a] = await Promise.all([get("admin", ""), get("admin", "view=bookings"), get("acta", "view=summary")]);
      if (!c.ok) throw new Error();
      setContracts(((await c.json()) as { contracts: ContractRow[] }).contracts);
      if (b.ok) setBookings(((await b.json()) as { bookings: BookingRow[] }).bookings);
      if (a.ok) {
        const j = (await a.json()) as { actas: { contractId: string; kind: string; status: string }[] };
        setReturned(new Set(j.actas.filter((x) => x.kind === "checkout" && x.status === "signed").map((x) => x.contractId)));
      }
      setPhase("ready");
    } catch {
      setError(true);
      setPhase((p) => (p === "checking" ? "login" : p));
    } finally {
      setLoading(false);
    }
  }, [get, auth.user]);

  useEffect(() => {
    if (auth.loaded) void load();
  }, [auth.loaded, auth.user, load]);

  const logout = useCallback(() => {
    setMe(null);
    setContracts([]);
    setBookings([]);
    setPhase("login");
    if (auth.user) void logoutAccount().catch(() => {});
  }, [auth.user]);

  const link = useCallback(
    (params: Record<string, string>) => `/admin/contratos?${new URLSearchParams({ ...params, from: "gestor", lang }).toString()}`,
    [lang],
  );

  const groups = useMemo(() => {
    const today = todayIso();
    const items: Item[] = [];
    const refs = new Set<string>();
    for (const c of contracts) {
      if (c.status === "cancelled") continue;
      if (c.bookingRef) refs.add(`${c.vehicleId}:${c.bookingRef.toUpperCase()}`);
      const base = { key: c.id, name: c.guestName, vehicleId: c.vehicleId, start: c.startDate, end: c.endDate, time: c.pickupTime };
      if (c.status === "signed") {
        const done = returned.has(c.id);
        items.push(
          done
            ? { ...base, step: "returned", action: "open", href: link({ id: c.id }) }
            : c.endDate <= today
              ? { ...base, step: "returnDue", action: "checkout", href: link({ id: c.id, acta: "checkout" }) }
              : { ...base, step: "signed", action: "open", href: link({ id: c.id }) },
        );
      } else if (c.status === "guest_signed") {
        items.push({ ...base, step: "guest_signed", action: "sign", href: link({ id: c.id }) });
      } else {
        const started = c.status === "verified";
        items.push({
          ...base,
          step: c.status === "submitted" ? "submitted" : started ? "verified" : "pending",
          action: started ? "continue" : "start",
          href: link({ id: c.id, start: "1" }),
        });
      }
    }
    for (const b of bookings) {
      if (b.status === "cancelled" || refs.has(`${b.vehicleId}:${(b.bookingRef || "").toUpperCase()}`)) continue;
      items.push({
        key: `b:${b.id}`,
        name: b.guestName || b.bookingRef,
        vehicleId: b.vehicleId,
        start: b.startDate,
        end: b.endDate,
        time: b.pickupTime || "",
        step: "booking",
        action: "booking",
        href: link({ booking: b.id }),
      });
    }
    const by = (a: Item, b: Item) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0);
    const done = (i: Item) => i.step === "returned" || (i.end < today && i.step !== "returnDue");
    return {
      now: items.filter((i) => !done(i) && i.start <= today).sort(by),
      soon: items.filter((i) => !done(i) && i.start > today).sort(by),
      past: items.filter(done).sort((a, b) => -by(a, b)),
    };
  }, [contracts, bookings, returned, link]);

  const langSwitch = (
    <div className="flex gap-1 text-xs">
      {(["ru", "es"] as const).map((l) => (
        <a
          key={l}
          href={`/gestor?lang=${l}`}
          className={`rounded-md px-2 py-1 ${l === lang ? "bg-foreground text-background" : "text-muted-foreground"}`}
        >
          {l.toUpperCase()}
        </a>
      ))}
    </div>
  );

  if (phase !== "ready") {
    return (
      <main className="mx-auto max-w-sm bg-background px-4 py-12 text-foreground">
        <div className="flex items-center justify-between">
          <h1 className="font-display text-2xl">{t.title}</h1>
          {langSwitch}
        </div>
        <p className="mt-1 text-sm text-muted-foreground">Camper Retreat</p>
        {phase === "checking" && <Loader2 className="mt-8 h-6 w-6 animate-spin text-muted-foreground" />}
        {phase === "login" && (
          <>
            <button className={`${btnPrimary} mt-8`} onClick={() => openLogin()}>
              {t.login}
            </button>
            <p className="mt-3 text-sm text-muted-foreground">{t.loginHint}</p>
          </>
        )}
        {phase === "noaccess" && (
          <div className="mt-8 rounded-2xl border border-border p-4 text-sm">
            <p>{t.noAccess(auth.user?.email || "")}</p>
            <button className={`${btn} mt-4`} onClick={logout}>
              <LogOut className="h-4 w-4" /> {t.otherAccount}
            </button>
          </div>
        )}
        {error && <p className="mt-4 text-sm text-destructive">{t.loadError}</p>}
        <LoginDialog />
      </main>
    );
  }

  const myVehicles = me?.vehicles || [];
  const notBookable = me?.role === "manager" && myVehicles.length > 0 && myVehicles.every((v) => !getVehicle(v.id)?.active);
  const showCamper = myVehicles.length > 1;
  const card = (i: Item, highlight = false) => (
    <li key={i.key} className={`rounded-2xl border p-4 ${highlight ? "border-primary bg-primary/10" : "border-border"}`}>
      <p className="text-lg font-semibold leading-tight">{i.name}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        {dm(i.start)}
        {i.time ? ` ${i.time}` : ""} → {dm(i.end)} · {t.nights(nightsOf(i.start, i.end))}
        {showCamper ? ` · ${myVehicles.find((v) => v.id === i.vehicleId)?.city || ""}` : ""}
      </p>
      <p className="mt-1 text-sm">{t.step[i.step]}</p>
      <a href={i.href} className={`${btnPrimary} mt-3`}>
        {t.action[i.action]} <ChevronRight className="h-5 w-5" />
      </a>
    </li>
  );

  return (
    <main className="mx-auto max-w-md bg-background px-4 pb-16 pt-6 text-foreground">
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h1 className="font-display text-2xl">{t.title}</h1>
          <p className="truncate text-sm text-muted-foreground">
            {myVehicles.map((v) => `${v.name} · ${v.city}`).join(" / ")}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          {langSwitch}
          <div className="flex gap-2">
            <button className={btn} onClick={() => void load()} disabled={loading} aria-label={t.refresh}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button className={btn} onClick={logout} aria-label={t.logout}>
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {me?.role === "owner" && <p className="mt-3 text-xs text-muted-foreground">{t.owner}</p>}
      {notBookable && <p className="mt-4 rounded-xl bg-muted px-3 py-2 text-sm">{t.notBookable}</p>}
      {error && <p className="mt-4 text-sm text-destructive">{t.loadError}</p>}

      {groups.now.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">{t.now}</h2>
          <ul className="space-y-3">{groups.now.map((i) => card(i, true))}</ul>
        </section>
      )}
      <section className="mt-6">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">{t.soon}</h2>
        {groups.soon.length === 0 && groups.now.length === 0 && (
          <p className="rounded-xl border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">{t.empty}</p>
        )}
        <ul className="space-y-3">{groups.soon.map((i) => card(i))}</ul>
      </section>
      {groups.past.length > 0 && (
        <section className="mt-6">
          {showPast ? (
            <>
              <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">{t.past}</h2>
              <ul className="space-y-3">{groups.past.map((i) => card(i))}</ul>
            </>
          ) : (
            <button className={`${btn} w-full`} onClick={() => setShowPast(true)}>
              {t.showPast(groups.past.length)}
            </button>
          )}
        </section>
      )}
      <ClosedDates t={t} vehicles={myVehicles} canContract={!notBookable} get={get} refresh={loading} />
      <p className="mt-10 text-center text-xs">
        <a href="/admin/contratos" className="text-muted-foreground underline">
          {t.full}
        </a>
      </p>
      <LoginDialog />
    </main>
  );
}
