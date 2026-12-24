// «Автодома»: photos, description and equipment of the camper cards on the home page.
// The owner types in Russian; every edit is saved as a draft, the site changes only after
// «Опубликовать». Prices, plate, seats and address are not edited here on purpose.
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation, I18nextProvider } from "react-i18next";
import type { i18n as I18n } from "i18next";
import { Loader2, Plus } from "lucide-react";
import {
  copyWidths,
  countChanges,
  isTranslated,
  mapTexts,
  textsOf,
  withRussian,
  type FactKey,
  type FleetContent,
  type FleetEquip,
  type FleetLang,
  type FleetPhoto,
  type FleetText,
  type PhotoPlace,
} from "../../../shared/fleet-content.js";
import { FLEET } from "@/data/fleet";
import { cardFromCode } from "@/lib/fleet-view";
import { CamperCard } from "@/components/Fleet";
import { btn, btnPrimary, focusRing, panel } from "./AdminNav";

type Api = (path: string, init?: RequestInit) => Promise<Response>;
interface Saved {
  draft: FleetContent | null;
  published: FleetContent | null;
  hasPrevious: boolean;
  publishedAt: string | null;
  etag: string | null;
}

const FACTS: [FactKey, string, number][] = [
  ["headline", "Заголовок на сайте", 90],
  ["engine", "Мотор", 140],
  ["gearbox", "Коробка передач", 140],
  ["water", "Бак чистой воды", 140],
  ["fridge", "Холодильник", 140],
  ["sockets", "Розетки", 140],
];
const PLACES: [PhotoPlace, string][] = [
  ["kitchen", "Кухня"],
  ["bedroom", "Спальня"],
  ["outside", "Снаружи"],
];
const LANGS: [FleetLang, string][] = [
  ["es", "Испанский"],
  ["en", "Английский"],
  ["de", "Немецкий"],
  ["it", "Итальянский"],
  ["nl", "Нидерландский"],
  ["uk", "Украинский"],
];
const field = `mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-base text-foreground ${focusRing}`;
const link = `min-h-11 shrink-0 px-1 text-sm font-medium text-primary ${focusRing}`;
const danger = `${btn} text-destructive`;

class ApiError extends Error {
  constructor(public code: string) {
    super(code);
  }
}
const say = (err: unknown) => {
  const code = err instanceof ApiError ? err.code : "";
  if (code === "changed")
    return "Карточку уже изменили в другом окне. Показана последняя версия, повторите правку.";
  if (code === "big_photo") return "Фото слишком большое. Попробуйте другое.";
  if (code === "bad_photo" || code === "photo")
    return "Этот файл не открылся. Нужна обычная фотография.";
  if (code === "bad_card") return "Проверьте текст: он пустой или слишком длинный.";
  if (code === "translate_failed" || code === "translate_off")
    return "Перевод сейчас не получился. Нажмите «Опубликовать» еще раз чуть позже.";
  if (code === "unauthorized") return "Вход закончился. Обновите страницу и войдите снова.";
  return "Не сохранено. Проверьте связь и попробуйте еще раз.";
};

const TRANSLATIONS = import.meta.glob<Record<string, unknown>>("../../i18n/translations/*.json", {
  import: "default",
});

/** The cards as the code has them, in all languages: the first edit starts from here. */
async function loadCodeCards(): Promise<Record<string, FleetContent>> {
  const texts = Object.fromEntries(
    await Promise.all(
      Object.entries(TRANSLATIONS).map(async ([path, load]) => [
        path.slice(path.lastIndexOf("/") + 1, -5),
        await load(),
      ]),
    ),
  ) as Record<string, Record<string, unknown>>;
  const getFor = (lang: FleetLang) => (key: string) => {
    const value = key
      .split(".")
      .reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], texts[lang]);
    return typeof value === "string" ? value : null;
  };
  return Object.fromEntries(FLEET.map((c) => [c.id, cardFromCode(c, getFor)]));
}

/** The photo turned upright, without its GPS mark, as JPEG copies of 480, 960 and up to 1600 px. */
async function photoCopies(file: File) {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
    throw new ApiError("photo");
  });
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const copies: Record<number, string> = {};
  for (const width of [...copyWidths(w), w]) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = Math.round((h * width) / w);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    copies[width] = canvas.toDataURL("image/jpeg", 0.82);
  }
  bmp.close();
  if (w < 100 || h < 100) throw new ApiError("photo");
  return { copies, w, h };
}

type Edit =
  | { what: "fact"; key: FactKey }
  | { what: "beds" }
  | { what: "equip"; at: number }
  | { what: "photo"; at: number };

export function CampersScreen({ api }: { api: Api }) {
  return (
    <main className="mx-auto min-h-screen max-w-5xl px-4 pb-28 pt-4">
      <Campers api={api} />
    </main>
  );
}

function Campers({ api }: { api: Api }) {
  const [camperId, setCamperId] = useState(FLEET[0].id);
  const [code, setCode] = useState<Record<string, FleetContent> | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [edit, setEdit] = useState<Edit | null>(null);
  const [checking, setChecking] = useState(false);
  const [preview, setPreview] = useState(false);
  const [allPhotos, setAllPhotos] = useState(false);
  const wanted = useRef(camperId);

  const call = useCallback(
    async (body: Record<string, unknown>) => {
      const res = await api("", { method: "POST", body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new ApiError(data.code || String(res.status));
      return data;
    },
    [api],
  );

  const load = useCallback(
    async (id: string) => {
      wanted.current = id;
      setFailed(false);
      try {
        const [res, cards] = await Promise.all([api(`view=fleet&vehicle=${id}`), loadCodeCards()]);
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as Saved;
        if (wanted.current !== id) return; // the other camper was chosen meanwhile
        setCode(cards);
        setSaved(data);
      } catch {
        if (wanted.current === id) setFailed(true);
      }
    },
    [api],
  );
  useEffect(() => void load(camperId), [load, camperId]);

  const site = saved && code ? saved.published || code[camperId] : null;
  const card = saved?.draft || site;
  const changes = card && site ? countChanges(card, site) : 0;
  const camper = FLEET.find((c) => c.id === camperId)!;

  /** One request at a time: the version (`etag`) of the answer is needed for the next one. */
  async function send(label: string, body: Record<string, unknown>): Promise<boolean> {
    if (busy || !saved) return false;
    setBusy(label);
    setError("");
    try {
      setSaved((await call({ vehicleId: camperId, etag: saved.etag, ...body })) as Saved);
      return true;
    } catch (err) {
      setError(say(err));
      if (err instanceof ApiError && err.code === "changed") {
        setEdit(null);
        setChecking(false);
        await load(camperId);
      }
      return false;
    } finally {
      setBusy("");
    }
  }
  const saveDraft = (next: FleetContent) =>
    send("Сохраняю…", {
      action: "fleet_draft",
      content: site && countChanges(next, site) === 0 ? null : next,
    });

  async function addPhotos(files: File[]) {
    if (!card || !files.length || busy) return;
    const added: FleetPhoto[] = [];
    let problem = "";
    for (const [i, file] of files.entries()) {
      setBusy(files.length > 1 ? `Загружаю фото ${i + 1} из ${files.length}…` : "Загружаю фото…");
      try {
        const { photo } = await call({ action: "fleet_photo", ...(await photoCopies(file)) });
        if (![...card.photos, ...added].some((p) => p.src === photo.src)) added.push(photo);
      } catch (err) {
        problem = say(err);
      }
    }
    setBusy("");
    if (added.length) await saveDraft({ ...card, photos: [...card.photos, ...added] });
    if (problem)
      setError(
        files.length > 1 ? `Загружено ${added.length} из ${files.length}. ${problem}` : problem,
      );
  }

  /** Missing translations first, then the owner looks at them; photos alone go straight out. */
  async function publish() {
    if (!card || !site || busy) return;
    const missing = [
      ...new Set(
        textsOf(card)
          .filter((t) => !isTranslated(t))
          .map((t) => t.ru),
      ),
    ];
    if (missing.length) {
      setBusy("Готовлю перевод…");
      setError("");
      let texts: FleetText[];
      try {
        texts = (await call({ action: "fleet_translate", texts: missing })).texts;
      } catch (err) {
        setBusy("");
        return setError(say(err));
      }
      setBusy("");
      const ready = new Map(texts.map((t) => [t.ru, t]));
      const next = mapTexts(card, (t) => (isTranslated(t) ? t : ready.get(t.ru) || t));
      if (await saveDraft(next)) setChecking(true);
      return;
    }
    if (changedTexts(card, site).length) return setChecking(true);
    await send("Публикую…", { action: "fleet_publish", content: card });
  }

  if (failed)
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <h1 className="font-display text-2xl">Автодома</h1>
        <p role="alert" className="text-sm text-destructive">
          Раздел не загрузился. Сайт работает как обычно.
        </p>
        <button type="button" className={btn} onClick={() => void load(camperId)}>
          Загрузить еще раз
        </button>
      </div>
    );

  if (preview && card)
    return <Preview camper={camper} card={card} onClose={() => setPreview(false)} />;

  if (checking && card && site)
    return (
      <CheckTranslation
        card={card}
        site={site}
        busy={busy}
        error={error}
        onBack={() => setChecking(false)}
        onPublish={async (content) => {
          if (await send("Публикую…", { action: "fleet_publish", content })) setChecking(false);
        }}
      />
    );

  const open = (what: Edit) => {
    setError("");
    setEdit(what);
  };
  const close = () => {
    setEdit(null);
    setError("");
  };
  const finish = async (next: FleetContent) => {
    if (await saveDraft(next)) setEdit(null);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="font-display text-2xl">Автодома</h1>
      <div role="group" aria-label="Автодом" className="grid grid-cols-2 rounded-xl bg-muted p-1">
        {FLEET.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={c.id === camperId}
            disabled={!!busy}
            onClick={() => {
              if (c.id === camperId) return;
              setSaved(null);
              setError("");
              setAllPhotos(false);
              setCamperId(c.id);
            }}
            className={`min-h-11 rounded-lg px-2 text-sm font-medium ${focusRing} ${c.id === camperId ? "bg-card text-foreground" : "text-muted-foreground"}`}
          >
            {c.vehicle.brand}
          </button>
        ))}
      </div>

      {!card || !site || !saved ? (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" /> Загружаю…
        </p>
      ) : (
        <>
          <section className={panel} aria-label="Фото">
            <h2 className="font-semibold">Фото, {card.photos.length}</h2>
            <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
              {(allPhotos ? card.photos : card.photos.slice(0, 5)).map((p, i) => (
                <button
                  key={p.src}
                  type="button"
                  aria-label={`Фото ${i + 1}`}
                  onClick={() => open({ what: "photo", at: i })}
                  className={`relative aspect-square overflow-hidden rounded-lg bg-muted ${focusRing}`}
                >
                  <img src={p.thumb} alt="" loading="lazy" className="h-full w-full object-cover" />
                  {(i === 0 || p.place) && (
                    <span className="absolute bottom-1 left-1 rounded-md bg-black/75 px-1.5 py-0.5 text-[11px] text-white">
                      {i === 0 ? "Главное" : PLACES.find(([k]) => k === p.place)?.[1]}
                    </span>
                  )}
                </button>
              ))}
              <label
                className={`flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-muted-foreground p-1 text-center text-xs text-muted-foreground focus-within:outline-2 focus-within:outline-primary ${busy ? "opacity-50" : ""}`}
              >
                <Plus className="h-5 w-5" aria-hidden="true" /> Добавить фото
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="sr-only"
                  disabled={!!busy}
                  onChange={(e) => {
                    const files = [...(e.target.files || [])];
                    e.target.value = "";
                    void addPhotos(files);
                  }}
                />
              </label>
            </div>
            {card.photos.length > 5 && (
              <button
                type="button"
                className={`${link} mt-1`}
                onClick={() => setAllPhotos(!allPhotos)}
              >
                {allPhotos ? "Свернуть" : "Показать все"}
              </button>
            )}
          </section>

          <section className={panel} aria-label="Описание">
            <h2 className="font-semibold">Описание</h2>
            <ul className="divide-y divide-border">
              {FACTS.map(([key, label]) => (
                <Line
                  key={key}
                  title={card[key]?.ru || "Не указано"}
                  note={label}
                  action={card[key] ? "Изменить" : "Добавить"}
                  onClick={() => open({ what: "fact", key })}
                />
              ))}
              <Line
                title={card.beds.map((b) => b.ru).join("; ")}
                note="Кровати"
                action="Изменить"
                onClick={() => open({ what: "beds" })}
              />
            </ul>
          </section>

          <section className={panel} aria-label="Оборудование">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold">Оборудование</h2>
              <button
                type="button"
                className={link}
                onClick={() => open({ what: "equip", at: -1 })}
              >
                + Добавить
              </button>
            </div>
            <ul className="divide-y divide-border">
              {card.equip.map((e, i) => (
                <Line
                  key={`${i}-${e.title.ru}`}
                  title={e.title.ru}
                  note={e.text?.ru}
                  action="Изменить"
                  onClick={() => open({ what: "equip", at: i })}
                />
              ))}
            </ul>
          </section>

          <p className="text-xs text-muted-foreground">
            Цены, километры, число мест, номер и адрес выдачи здесь не меняются: от них зависят
            оплата, договор и отчеты в МВД.
          </p>

          <section
            aria-label="Публикация"
            className={`${panel} space-y-3 ${changes > 0 || busy || error ? "sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 shadow-xl lg:bottom-4" : ""}`}
          >
            {error && !edit && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            {busy ? (
              <p role="status" className="flex min-h-11 items-center gap-2 text-sm">
                <Loader2 className="h-4 w-4 animate-spin" /> {busy}
              </p>
            ) : changes > 0 ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm">
                    <b className="font-semibold">Изменено: {changes}</b>
                    <span className="block text-xs text-muted-foreground">
                      На сайте пока прежний вид
                    </span>
                  </p>
                  <button
                    type="button"
                    className={link}
                    onClick={() => {
                      if (window.confirm("Отменить все неопубликованные изменения этой машины?"))
                        void send("Отменяю…", { action: "fleet_draft", content: null });
                    }}
                  >
                    Отменить
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" className={btn} onClick={() => setPreview(true)}>
                    Посмотреть
                  </button>
                  <button type="button" className={btnPrimary} onClick={() => void publish()}>
                    Опубликовать
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-sm">
                  <b className="font-semibold">
                    {saved.publishedAt ? "Опубликовано" : "Изменений нет"}
                  </b>
                  <span className="block text-xs text-muted-foreground">
                    {saved.publishedAt
                      ? `${new Date(saved.publishedAt).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" })}. На сайте появится в течение минуты.`
                      : "На сайте показано то, что вы видите здесь."}
                  </span>
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={`/?city=${camper.vehicle.city.slug}#fleet`}
                    target="_blank"
                    rel="noreferrer"
                    className={btn}
                  >
                    Открыть сайт
                  </a>
                  {saved.hasPrevious && (
                    <button
                      type="button"
                      className={btn}
                      onClick={() => {
                        if (window.confirm("Вернуть на сайт предыдущий вид этой машины?"))
                          void send("Возвращаю…", { action: "fleet_undo" });
                      }}
                    >
                      Вернуть прошлый
                    </button>
                  )}
                </div>
              </>
            )}
          </section>
        </>
      )}

      {edit && card && (
        <Dialog title={titleOf(edit)} busy={!!busy} onClose={close}>
          {edit.what === "photo" ? (
            <PhotoEdit
              key={card.photos[edit.at]?.src}
              photos={card.photos}
              at={edit.at}
              busy={!!busy}
              onChange={async (photos, at) => {
                if (await saveDraft({ ...card, photos })) setEdit({ what: "photo", at });
              }}
              onRemove={() =>
                void finish({ ...card, photos: card.photos.filter((_, i) => i !== edit.at) })
              }
            />
          ) : (
            <TextEdit card={card} edit={edit} busy={!!busy} onSave={(next) => void finish(next)} />
          )}
          {error && (
            <p role="alert" className="mt-3 text-sm text-destructive">
              {error}
            </p>
          )}
        </Dialog>
      )}
    </div>
  );
}

const titleOf = (e: Edit) =>
  e.what === "photo"
    ? `Фото ${e.at + 1}`
    : e.what === "beds"
      ? "Кровати"
      : e.what === "equip"
        ? "Оборудование"
        : FACTS.find(([k]) => k === e.key)![1];

function Line({
  title,
  note,
  action,
  onClick,
}: {
  title: string;
  note?: string;
  action: string;
  onClick: () => void;
}) {
  return (
    <li className="flex items-start justify-between gap-3 py-2">
      <span className="min-w-0 py-1.5 text-sm">
        <span className="block break-words font-medium">{title}</span>
        {note && <span className="block break-words text-xs text-muted-foreground">{note}</span>}
      </span>
      <button type="button" className={link} aria-label={`${action}: ${title}`} onClick={onClick}>
        {action}
      </button>
    </li>
  );
}

function Dialog({
  title,
  busy,
  onClose,
  children,
}: {
  title: string;
  busy: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => busy && e.preventDefault()}
      onClose={() => ref.current?.isConnected && onClose()}
      className="m-auto max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-lg overflow-y-auto rounded-2xl border border-border bg-card p-4 text-foreground backdrop:bg-black/60 sm:p-5"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{title}</h2>
        <button type="button" className={link} disabled={busy} onClick={onClose}>
          Закрыть
        </button>
      </div>
      {children}
    </dialog>
  );
}

function PhotoEdit({
  photos,
  at,
  busy,
  onChange,
  onRemove,
}: {
  photos: FleetPhoto[];
  at: number;
  busy: boolean;
  onChange: (photos: FleetPhoto[], at: number) => void;
  onRemove: () => void;
}) {
  const photo = photos[at];
  if (!photo) return null;
  const move = (to: number) => {
    const next = photos.filter((_, i) => i !== at);
    next.splice(to, 0, photo);
    onChange(next, to);
  };
  const place = (value: string) =>
    onChange(
      photos.map((p, i) => {
        const { place: old, ...rest } = p;
        if (i === at) return value ? { ...rest, place: value as PhotoPlace } : rest;
        return old && old !== value ? p : rest; // one photo per caption
      }),
      at,
    );
  return (
    <div className="space-y-3">
      <img
        src={photo.src}
        alt=""
        className="max-h-[45dvh] w-full rounded-xl bg-muted object-contain"
      />
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          className={btn}
          disabled={busy || at === 0}
          onClick={() => move(at - 1)}
        >
          Раньше
        </button>
        <button
          type="button"
          className={btn}
          disabled={busy || at === photos.length - 1}
          onClick={() => move(at + 1)}
        >
          Позже
        </button>
      </div>
      {at > 0 && (
        <button type="button" className={`${btn} w-full`} disabled={busy} onClick={() => move(0)}>
          Сделать главным
        </button>
      )}
      <label className="block text-sm text-muted-foreground">
        Показать под главным фото с подписью
        <select
          className={field}
          value={photo.place || ""}
          disabled={busy}
          onChange={(e) => place(e.target.value)}
        >
          <option value="">Нет</option>
          {PLACES.map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className={`${danger} w-full`}
        disabled={busy || photos.length === 1}
        onClick={onRemove}
      >
        Убрать с сайта
      </button>
    </div>
  );
}

function TextEdit({
  card,
  edit,
  busy,
  onSave,
}: {
  card: FleetContent;
  edit: Exclude<Edit, { what: "photo" }>;
  busy: boolean;
  onSave: (next: FleetContent) => void;
}) {
  const old = edit.what === "equip" ? card.equip[edit.at] : undefined;
  const [text, setText] = useState(
    edit.what === "fact"
      ? card[edit.key]?.ru || ""
      : edit.what === "beds"
        ? card.beds.map((b) => b.ru).join("\n")
        : old?.title.ru || "",
  );
  const [more, setMore] = useState(old?.text?.ru || "");
  const removable =
    edit.what === "equip"
      ? !!old && card.equip.length > 1
      : edit.what === "fact" && edit.key === "sockets" && !!card.sockets;

  function remove() {
    if (edit.what === "equip")
      onSave({ ...card, equip: card.equip.filter((_, i) => i !== edit.at) });
    else {
      const { sockets: _gone, ...rest } = card;
      onSave(rest);
    }
  }
  function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !text.trim()) return;
    if (edit.what === "fact")
      return onSave({ ...card, [edit.key]: withRussian(card[edit.key], text) });
    if (edit.what === "beds") {
      const beds = text
        .split("\n")
        .filter((l) => l.trim())
        .map((l) => {
          const fresh = withRussian(null, l);
          return card.beds.find((b) => b.ru === fresh.ru) || fresh;
        });
      return onSave({ ...card, beds: beds.slice(0, 6) });
    }
    const item: FleetEquip = {
      icon: old?.icon || "other",
      title: withRussian(old?.title, text),
      ...(more.trim() ? { text: withRussian(old?.text, more) } : {}),
    };
    onSave({
      ...card,
      equip: old ? card.equip.map((x, i) => (i === edit.at ? item : x)) : [...card.equip, item],
    });
  }

  return (
    <form onSubmit={save} className="space-y-3">
      <label className="block text-sm text-muted-foreground">
        {edit.what === "beds"
          ? "Каждая кровать с новой строки"
          : edit.what === "equip"
            ? "Название"
            : "Текст по-русски"}
        {edit.what === "beds" ? (
          <textarea
            className={field}
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            readOnly={busy}
            required
          />
        ) : (
          <input
            className={field}
            value={text}
            maxLength={
              edit.what === "equip"
                ? 90
                : FACTS.find(([k]) => k === (edit as { key: FactKey }).key)![2]
            }
            onChange={(e) => setText(e.target.value)}
            readOnly={busy}
            required
          />
        )}
      </label>
      {edit.what === "equip" && (
        <label className="block text-sm text-muted-foreground">
          Подробнее, можно не заполнять
          <textarea
            className={field}
            rows={3}
            maxLength={300}
            value={more}
            onChange={(e) => setMore(e.target.value)}
            readOnly={busy}
          />
        </label>
      )}
      <div className={`grid gap-2 ${removable ? "grid-cols-2" : ""}`}>
        {removable && (
          <button type="button" className={danger} disabled={busy} onClick={remove}>
            Убрать
          </button>
        )}
        <button className={btnPrimary} disabled={busy || !text.trim()}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} Готово
        </button>
      </div>
    </form>
  );
}

const key = (t: FleetText) => JSON.stringify(LANGS.map(([l]) => t[l]).concat(t.ru));
/** Texts of the card that the site does not have yet. */
function changedTexts(card: FleetContent, site: FleetContent): FleetText[] {
  const known = new Set(textsOf(site).map(key));
  return [...new Map(textsOf(card).map((t) => [key(t), t])).values()].filter(
    (t) => !known.has(key(t)),
  );
}

function CheckTranslation({
  card,
  site,
  busy,
  error,
  onBack,
  onPublish,
}: {
  card: FleetContent;
  site: FleetContent;
  busy: string;
  error: string;
  onBack: () => void;
  onPublish: (content: FleetContent) => void;
}) {
  const [texts] = useState(() => changedTexts(card, site));
  const [fixed, setFixed] = useState(() => texts.map((t) => ({ ...t })));
  const [editing, setEditing] = useState(-1);
  const ready = fixed.every((t) => LANGS.every(([l]) => t[l]?.trim()));
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  return (
    <form
      className="mx-auto max-w-2xl space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (busy || !ready) return;
        const next = new Map(texts.map((t, i) => [key(t), fixed[i]]));
        onPublish(mapTexts(card, (t) => next.get(key(t)) || t));
      }}
    >
      <h1 className="font-display text-2xl">Проверьте перевод</h1>
      {fixed.map((t, i) => (
        <section key={i} className={panel} aria-label={t.ru}>
          <h2 className="break-words font-semibold">{t.ru}</h2>
          {editing === i ? (
            LANGS.map(([l, name]) => (
              <label key={l} className="mt-3 block text-sm text-muted-foreground">
                {name}
                <textarea
                  className={field}
                  rows={1}
                  maxLength={300}
                  value={t[l] || ""}
                  readOnly={!!busy}
                  required
                  onChange={(e) =>
                    setFixed(fixed.map((x, j) => (j === i ? { ...x, [l]: e.target.value } : x)))
                  }
                />
              </label>
            ))
          ) : (
            <>
              <dl className="mt-2 divide-y divide-border text-sm">
                {LANGS.map(([l, name]) => (
                  <div key={l} className="grid grid-cols-[7.5rem_1fr] gap-2 py-2">
                    <dt className="text-xs leading-5 text-muted-foreground">{name}</dt>
                    <dd className="min-w-0 break-words">{t[l]}</dd>
                  </div>
                ))}
              </dl>
              <button type="button" className={link} onClick={() => setEditing(i)}>
                Исправить перевод
              </button>
            </>
          )}
        </section>
      ))}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <button className={`${btnPrimary} w-full`} disabled={!!busy || !ready}>
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} {busy || "Опубликовать на сайте"}
      </button>
      <button type="button" className={`${btn} w-full`} disabled={!!busy} onClick={onBack}>
        Назад
      </button>
    </form>
  );
}

/** The unpublished card exactly as the home page draws it, in Russian. */
function Preview({
  camper,
  card,
  onClose,
}: {
  camper: (typeof FLEET)[number];
  card: FleetContent;
  onClose: () => void;
}) {
  const { i18n } = useTranslation();
  const [ru, setRu] = useState<I18n | null>(null);
  useEffect(() => {
    let alive = true;
    // Shown only once its texts are in: an instance that is still loading blanks the page.
    const own = i18n.cloneInstance({ lng: "ru" });
    void own.changeLanguage("ru").then(() => alive && setRu(own));
    window.scrollTo(0, 0);
    return () => {
      alive = false;
    };
  }, [i18n]);
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-display text-2xl">Так будет на сайте</h1>
        <button type="button" className={btn} onClick={onClose}>
          Назад
        </button>
      </div>
      {ru && (
        <I18nextProvider i18n={ru}>
          <CamperCard camper={camper} card={card} />
        </I18nextProvider>
      )}
    </div>
  );
}
