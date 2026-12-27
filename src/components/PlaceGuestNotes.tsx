import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Star, X } from "lucide-react";
import type { PlaceKind } from "@/data/service-places";
import type { LanguageCode } from "@/i18n/language";
import { loadAuth, openLogin, useAuth } from "@/lib/auth";
import {
  UgcError,
  deleteAllMine,
  deleteMine,
  loadMine,
  sendCheck,
  sendPlace,
  sendReview,
  type CheckData,
  type NewPlaceData,
  type PublicData,
  type Submission,
} from "@/lib/places-ugc";
import type { GuestText, PlacesMapText } from "./places-map-text";
import type { PlacesText } from "./service-places-text";

// What guests add on /mapa: the block of a card, the form of a new place and the guest's
// own list. Sending needs the guest's account; what is typed stays in sessionStorage.

export const ring =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background";
export const action = `inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-surface px-3 py-2 text-sm text-foreground hover:border-primary/60 ${ring}`;
const primary = `inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:brightness-110 disabled:opacity-60 ${ring}`;
// 16px on a phone: smaller text makes iPhones zoom into the field.
const field = `mt-1 w-full min-w-0 rounded-xl border border-border/60 bg-surface px-3 py-2 text-base text-foreground lg:text-sm ${ring}`;
const label = "block text-sm text-foreground/85";
const card = "rounded-2xl border border-border/60 bg-surface p-3";

/** "dd.mm.yyyy" by the calendar in Spain, from an ISO time. */
export const day = (iso: string) =>
  new Date(iso)
    .toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" })
    .split("-")
    .reverse()
    .join(".");

function languageName(code: string, lang: LanguageCode) {
  try {
    return new Intl.DisplayNames([lang], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

// ---------------------------------------------------------------- sessionStorage

function read<T>(key: string): T | null {
  try {
    return JSON.parse(window.sessionStorage.getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}
function write(key: string, value: unknown) {
  try {
    if (value === null) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage closed: the text then lives only in the form.
  }
}

/** A form's fields, kept until they are sent. */
function useDraft<T extends object>(key: string, empty: T) {
  const [value, setValue] = useState<T>(() => ({ ...empty, ...read<Partial<T>>(key) }));
  const patch = (p: Partial<T>) =>
    setValue((v) => {
      const next = { ...v, ...p };
      write(key, next);
      return next;
    });
  return [value, patch] as const;
}

const INTENT = "ugc:open";

/**
 * Runs `start` for a logged-in guest; otherwise opens the login window and runs it
 * once the guest is in (also after a reload of the same page).
 */
export function useAfterLogin(scope: string, start: (what: string) => void) {
  const { user } = useAuth();
  const run = useRef(start);
  run.current = start;
  useEffect(() => {
    if (!user) return;
    const want = read<{ scope: string; what: string }>(INTENT);
    if (want?.scope !== scope) return;
    write(INTENT, null);
    run.current(want.what);
  }, [user, scope]);
  return (what: string) => {
    if (user) return run.current(what);
    write(INTENT, { scope, what });
    openLogin();
  };
}

/** One request at a time, its error as a short text. A lost session asks to log in again. */
function useSend(g: GuestText) {
  const busy = useRef(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const send = async (request: () => Promise<unknown>, done: () => void) => {
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    setError("");
    try {
      await request();
      done();
    } catch (err) {
      const code = err instanceof UgcError ? err.code : "default";
      setError(g.errors[code as keyof GuestText["errors"]] ?? g.errors.default);
      if (code === "login_required") {
        await loadAuth(true);
        openLogin();
      }
    } finally {
      busy.current = false;
      setSending(false);
    }
  };
  return { sending, error, send };
}

function FormButtons({
  g,
  sending,
  error,
  disabled,
  onCancel,
}: {
  g: GuestText;
  sending: boolean;
  error: string;
  disabled?: boolean;
  onCancel: () => void;
}) {
  return (
    <>
      <p role="status" className="text-sm text-amber-200">
        {error}
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={sending || disabled} className={primary}>
          {sending ? g.sending : g.send}
        </button>
        <button type="button" onClick={onCancel} className={action}>
          {g.cancel}
        </button>
      </div>
    </>
  );
}

/** Yes, no or not said. */
function Choice({
  title,
  value,
  onChange,
  options,
}: {
  title: string;
  value: string;
  onChange: (value: string) => void;
  options: [string, string][];
}) {
  return (
    <label className={label}>
      {title}
      <select value={value} onChange={(e) => onChange(e.target.value)} className={field}>
        <option value="">-</option>
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

const fromBool = (v: boolean | null) => (v === null ? "" : v ? "1" : "0");
const toBool = (v: string) => (v === "" ? null : v === "1");
const toPrice = (v: string) => {
  const n = Number(v.replace(",", "."));
  return v.trim() && Number.isFinite(n) && n >= 0 ? n : null;
};

function Price({
  g,
  value,
  onChange,
}: {
  g: GuestText;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className={label}>
      {g.priceEur}
      <input
        type="number"
        min={0}
        max={1000}
        step="any"
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={field}
      />
    </label>
  );
}

// ---------------------------------------------------------------- the card's block

function CheckForm({
  placeId,
  lang,
  t,
  pt,
  onSent,
  onCancel,
}: {
  placeId: string;
  lang: LanguageCode;
  t: PlacesMapText;
  pt: PlacesText;
  onSent: () => void;
  onCancel: () => void;
}) {
  const g = t.guest;
  const key = `ugc:check:${placeId}`;
  const [f, set] = useDraft(key, {
    water: null as CheckData["water"],
    grey: null as CheckData["grey"],
    black: null as CheckData["black"],
    overnight: null as CheckData["overnight"],
    fee: null as CheckData["fee"],
    price: "",
  });
  const { sending, error, send } = useSend(g);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void send(
      () => sendCheck({ ...f, placeId, lang, price: toPrice(f.price) }),
      () => {
        write(key, null);
        onSent();
      },
    );
  };
  const works: [string, string][] = [
    ["1", g.works],
    ["0", g.broken],
  ];
  return (
    <form onSubmit={submit} className={`${card} mt-3 space-y-3`}>
      <div className="grid grid-cols-2 gap-2">
        {(["water", "grey", "black"] as const).map((k) => (
          <Choice
            key={k}
            title={pt.filters[k]}
            value={fromBool(f[k])}
            onChange={(v) => set({ [k]: toBool(v) })}
            options={works}
          />
        ))}
        <Choice
          title={g.night}
          value={fromBool(f.overnight)}
          onChange={(v) => set({ overnight: toBool(v) })}
          options={[
            ["1", t.yes],
            ["0", t.no],
          ]}
        />
        <Choice
          title={g.fee}
          value={f.fee ?? ""}
          onChange={(v) => set({ fee: (v || null) as CheckData["fee"] })}
          options={[
            ["free", g.free],
            ["paid", t.paid],
          ]}
        />
        <Price g={g} value={f.price} onChange={(price) => set({ price })} />
      </div>
      <p className="text-xs text-muted-foreground">{g.replaces}</p>
      <FormButtons g={g} sending={sending} error={error} onCancel={onCancel} />
    </form>
  );
}

function ReviewForm({
  placeId,
  lang,
  g,
  onSent,
  onCancel,
}: {
  placeId: string;
  lang: LanguageCode;
  g: GuestText;
  onSent: () => void;
  onCancel: () => void;
}) {
  const key = `ugc:review:${placeId}`;
  const [f, set] = useDraft(key, { rating: 0, text: "" });
  const { sending, error, send } = useSend(g);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void send(
      () => sendReview({ placeId, lang, rating: f.rating, text: f.text.trim() }),
      () => {
        write(key, null);
        onSent();
      },
    );
  };
  return (
    <form onSubmit={submit} className={`${card} mt-3 space-y-3`}>
      <fieldset>
        <legend className={label}>{g.rating}</legend>
        <div className="flex">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-label={g.stars(n)}
              aria-pressed={f.rating === n}
              onClick={() => set({ rating: n })}
              className={`rounded p-2 ${ring}`}
            >
              <Star
                className={`h-6 w-6 ${n <= f.rating ? "fill-primary text-primary" : "text-muted-foreground"}`}
              />
            </button>
          ))}
        </div>
      </fieldset>
      <label className={label}>
        {g.reviewText}
        <textarea
          rows={4}
          maxLength={1000}
          value={f.text}
          onChange={(e) => set({ text: e.target.value })}
          className={field}
        />
      </label>
      <p className="text-xs text-muted-foreground">{g.replaces}</p>
      <FormButtons g={g} sending={sending} error={error} disabled={!f.rating} onCancel={onCancel} />
    </form>
  );
}

/** "From travellers" of a card: what was approved and the two buttons. */
export function PlaceGuestNotes({
  placeId,
  data,
  lang,
  t,
  pt,
}: {
  placeId: string;
  data: PublicData;
  lang: LanguageCode;
  t: PlacesMapText;
  pt: PlacesText;
}) {
  const g = t.guest;
  const [form, setForm] = useState<"" | "check" | "review">("");
  const [sent, setSent] = useState(false);
  const start = useAfterLogin(placeId, (what) => {
    setSent(false);
    setForm(what as "check" | "review");
  });
  const check = data.checks[placeId];
  const reviews = data.reviews[placeId] ?? [];
  const marks: [string, string][] = [];
  if (check) {
    for (const k of ["water", "grey", "black"] as const)
      if (check[k] !== null && check[k] !== undefined)
        marks.push([pt.filters[k], check[k] ? g.works : g.broken]);
    if (check.overnight !== null && check.overnight !== undefined)
      marks.push([g.night, check.overnight ? t.yes : t.no]);
    if (check.fee) marks.push([g.fee, check.fee === "free" ? g.free : t.paid]);
    if (check.price !== null && check.price !== undefined)
      marks.push([t.price, `${check.price} €`]);
  }
  const done = () => {
    setForm("");
    setSent(true);
  };
  return (
    <section className="mt-5 border-t border-border/40 pt-3">
      <h3 className="text-sm font-semibold text-foreground">{g.title}</h3>
      {check && (
        <>
          <p className="mt-2 text-sm text-emerald-200">
            {g.checkedBy}: {day(check.date)}
          </p>
          <dl className="text-sm">
            {marks.map(([name, value]) => (
              <div
                key={name}
                className="flex justify-between gap-3 border-b border-border/40 py-1.5"
              >
                <dt className="text-foreground/85">{name}</dt>
                <dd className="text-foreground">{value}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      {reviews.length > 0 && (
        <ul className="mt-2 space-y-2">
          {reviews.map((r, i) => (
            <li key={i} className={card}>
              <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">{r.name || g.anonymous}</span>
                <span>{day(r.date)}</span>
                <span role="img" aria-label={g.stars(r.rating)} className="inline-flex">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star
                      key={n}
                      className={`h-3.5 w-3.5 ${n <= r.rating ? "fill-primary text-primary" : ""}`}
                    />
                  ))}
                </span>
                {r.text && r.lang && r.lang !== lang && <span>{languageName(r.lang, lang)}</span>}
              </p>
              {r.text && (
                <p
                  lang={r.lang || undefined}
                  className="mt-1 whitespace-pre-wrap break-words text-sm text-foreground/90"
                >
                  {r.text}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          aria-expanded={form === "check"}
          onClick={() => start("check")}
          className={action}
        >
          {g.checkButton}
        </button>
        <button
          type="button"
          aria-expanded={form === "review"}
          onClick={() => start("review")}
          className={action}
        >
          {g.reviewButton}
        </button>
      </div>
      <p role="status" className="mt-2 text-sm text-emerald-200">
        {sent ? g.sent : ""}
      </p>
      {form === "check" && (
        <CheckForm
          placeId={placeId}
          lang={lang}
          t={t}
          pt={pt}
          onSent={done}
          onCancel={() => setForm("")}
        />
      )}
      {form === "review" && (
        <ReviewForm
          placeId={placeId}
          lang={lang}
          g={g}
          onSent={done}
          onCancel={() => setForm("")}
        />
      )}
    </section>
  );
}

// ---------------------------------------------------------------- a new place

const PLACE_KINDS: PlaceKind[] = ["area", "camping", "service", "day_parking"];
const PLACE_DRAFT = "ugc:place";

// The same two boxes as the server checks: mainland with the Balearics, and the Canaries.
const inSpain = ({ lat, lon }: { lat: number; lon: number }) =>
  (lat >= 35.15 && lat <= 43.9 && lon >= -9.4 && lon <= 4.4) ||
  (lat >= 27.5 && lat <= 29.5 && lon >= -18.3 && lon <= -13.3);

/** The panel of "Add a place": first the point (map or own location), then the form. */
export function AddPlacePanel({
  point,
  onLocate,
  onClose,
  lang,
  t,
  pt,
}: {
  point: { lat: number; lon: number } | null;
  onLocate: (point: { lat: number; lon: number }) => void;
  onClose: () => void;
  lang: LanguageCode;
  t: PlacesMapText;
  pt: PlacesText;
}) {
  const g = t.guest;
  const [f, set] = useDraft(PLACE_DRAFT, {
    kind: "area" as PlaceKind,
    name: "",
    town: "",
    water: null as NewPlaceData["water"],
    grey: null as NewPlaceData["grey"],
    black: null as NewPlaceData["black"],
    electricity: null as NewPlaceData["electricity"],
    overnight: null as NewPlaceData["overnight"],
    fee: null as NewPlaceData["fee"],
    price: "",
    text: "",
  });
  const { sending, error, send } = useSend(g);
  const [sent, setSent] = useState(false);
  const [noLocation, setNoLocation] = useState(false);
  const locate = () => {
    setNoLocation(false);
    if (!("geolocation" in navigator)) return setNoLocation(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => onLocate({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      () => setNoLocation(true),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!point || !inSpain(point)) return;
    void send(
      () =>
        sendPlace({
          ...f,
          ...point,
          lang,
          name: f.name.trim(),
          town: f.town.trim(),
          text: f.text.trim(),
          price: toPrice(f.price),
        }),
      () => {
        write(PLACE_DRAFT, null);
        setSent(true);
      },
    );
  };
  const yesNo: [string, string][] = [
    ["1", t.yes],
    ["0", t.no],
  ];
  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-6 pt-1 lg:pt-3">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-display text-xl text-foreground">{g.addPlace}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.close}
          className={`${action} shrink-0 p-2`}
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      {sent ? (
        <p role="status" className="mt-3 text-sm text-emerald-200">
          {g.sent}
        </p>
      ) : (
        <>
          <p className="mt-2 text-sm text-muted-foreground">
            {g.pickPoint}
            {point && (
              <span className="block text-foreground">
                {g.point}: {point.lat.toFixed(5)}, {point.lon.toFixed(5)}
              </span>
            )}
          </p>
          <button type="button" onClick={locate} className={`${action} mt-2`}>
            {g.myLocation}
          </button>
          <p role="status" className="mt-1 text-sm text-amber-200">
            {noLocation ? g.locationFail : ""}
          </p>
          {point && (
            <form onSubmit={submit} className="mt-2 space-y-3">
              <label className={label}>
                {g.type}
                <select
                  value={f.kind}
                  onChange={(e) => set({ kind: e.target.value as PlaceKind })}
                  className={field}
                >
                  {PLACE_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {pt.kinds[k]}
                    </option>
                  ))}
                </select>
              </label>
              <label className={label}>
                {g.name}
                <input
                  required
                  value={f.name}
                  maxLength={80}
                  onChange={(e) => set({ name: e.target.value })}
                  className={field}
                />
              </label>
              <label className={label}>
                {g.town}
                <input
                  value={f.town}
                  maxLength={60}
                  onChange={(e) => set({ town: e.target.value })}
                  className={field}
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(["water", "grey", "black", "electricity"] as const).map((k) => (
                  <Choice
                    key={k}
                    title={k === "electricity" ? pt.electricity : pt.filters[k]}
                    value={fromBool(f[k])}
                    onChange={(v) => set({ [k]: toBool(v) })}
                    options={yesNo}
                  />
                ))}
                <Choice
                  title={g.night}
                  value={f.overnight ?? ""}
                  onChange={(v) => set({ overnight: (v || null) as NewPlaceData["overnight"] })}
                  options={[
                    ["yes", t.yes],
                    ["no", t.no],
                  ]}
                />
                <Choice
                  title={g.fee}
                  value={f.fee ?? ""}
                  onChange={(v) => set({ fee: (v || null) as NewPlaceData["fee"] })}
                  options={[
                    ["free", g.free],
                    ["paid", t.paid],
                  ]}
                />
                <Price g={g} value={f.price} onChange={(price) => set({ price })} />
              </div>
              <label className={label}>
                {g.description}
                <textarea
                  rows={3}
                  maxLength={500}
                  value={f.text}
                  onChange={(e) => set({ text: e.target.value })}
                  className={field}
                />
              </label>
              <FormButtons
                g={g}
                sending={sending}
                error={inSpain(point) ? error : g.outside}
                disabled={!inSpain(point)}
                onCancel={onClose}
              />
            </form>
          )}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- the guest's own

/** "My contributions": the status of each, delete one or all. */
export function MyNotes({
  t,
  placeName,
  onOpen,
}: {
  t: PlacesMapText;
  /** The name of a place on the map, if it is there. */
  placeName: (placeId: string) => string | null;
  onOpen: (placeId: string) => void;
}) {
  const g = t.guest;
  const [items, setItems] = useState<Submission[] | null>(null);
  const [failed, setFailed] = useState(false);
  const { sending, error, send } = useSend(g);
  useEffect(() => {
    loadMine()
      .then(setItems)
      .catch(() => setFailed(true));
  }, []);
  const remove = (id: string) => {
    if (!window.confirm(g.removeConfirm)) return;
    void send(
      () => deleteMine(id),
      () => setItems((list) => list!.filter((x) => x.id !== id)),
    );
  };
  const removeAll = () => {
    if (!window.confirm(g.removeAllConfirm)) return;
    void send(deleteAllMine, () => setItems([]));
  };
  let body: ReactNode;
  if (failed) body = <p className="mt-2 text-sm text-amber-200">{g.mineFail}</p>;
  else if (!items) body = <p className="mt-2 text-sm text-muted-foreground">…</p>;
  else if (!items.length)
    body = <p className="mt-2 text-sm text-muted-foreground">{g.mineEmpty}</p>;
  else
    body = (
      <>
        <ul className="mt-2 space-y-2">
          {items.map((x) => {
            const name = placeName(x.placeId);
            const own = x.kind === "place" ? x.data.name : "";
            return (
              <li key={x.id} className={`${card} text-sm`}>
                <p className="text-foreground">
                  {g.kinds[x.kind]}
                  {(name || own) && ": "}
                  {name ? (
                    <button
                      type="button"
                      onClick={() => onOpen(x.placeId)}
                      className={`underline ${ring}`}
                    >
                      {name}
                    </button>
                  ) : (
                    own
                  )}
                </p>
                <p className="text-xs text-muted-foreground">
                  {day(x.updatedAt)} · {g.status[x.status]}
                </p>
                {x.data.text && (
                  <p className="mt-1 line-clamp-2 break-words text-xs text-foreground/80">
                    {x.data.text}
                  </p>
                )}
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => remove(x.id)}
                  className={`${action} mt-2 py-1 text-xs`}
                >
                  {g.remove}
                </button>
              </li>
            );
          })}
        </ul>
        <button type="button" disabled={sending} onClick={removeAll} className={`${action} mt-2`}>
          {g.removeAll}
        </button>
      </>
    );
  return (
    <section className="mt-2">
      <h2 className="text-sm font-semibold text-foreground">{g.mine}</h2>
      {body}
      <p role="status" className="text-sm text-amber-200">
        {error}
      </p>
    </section>
  );
}
