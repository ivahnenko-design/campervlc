// «Статьи»: texts and photos of the guides and routes. The owner types in Russian; every edit is
// saved as a draft, the site changes only after «Опубликовать».
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import {
  LIMITS,
  MAX_BLOCKS,
  brokenLink,
  changedParts,
  lostIn,
  mapArticle,
  portions,
  sameArticle,
  shareTranslations,
  textsOfArticle,
  untranslated,
  withLines,
  type Article,
  type ArticleBlock,
  type ArticlePhoto,
  type ArticleText,
  type TextKind,
} from "../../../shared/article-content.js";
import { fillFrom, isTranslated, line, withRussian } from "../../../shared/fleet-content.js";
import { GuideArticle } from "@/components/GuideArticle";
import { RouteArticle } from "@/components/RouteArticle";
import { guidePhoto } from "@/data/guide-photos";
import { guidesUi } from "@/data/guides-ui";
import { bylineOn, guideFromArticle, routeFromArticle } from "@/lib/article-view";
import {
  fetchArticleSource,
  fetchGuideList,
  fetchRouteList,
  type ArticleSource,
} from "@/lib/content.functions";
import { btn, btnPrimary, focusRing, panel } from "./AdminNav";
import { ApiError, Dialog, LANGS, Line, danger, field, link, photoCopies, useUnsaved } from "./site-editing";

type Api = (path: string, init?: RequestInit) => Promise<Response>;
type Kind = "route" | "guide";
interface Chosen {
  kind: Kind;
  slug: string;
  title: string;
}
interface Saved {
  draft: Article | null;
  etag: string | null;
  published: Article | null;
  version: string | null;
  publishedAt: string | null;
  previous: { id: string | null } | null;
}

const FIELDS: Record<string, string> = {
  title: "Заголовок",
  lead: "Подзаголовок",
  metaTitle: "Заголовок для Google",
  metaDescription: "Описание для Google",
  intro: "Вступление",
  blocks: "Разделы",
  tips: "Советы",
  check: "Что проверить перед поездкой",
  faq: "Вопросы и ответы",
  ctaText: "Текст над кнопкой",
  ctaButton: "Кнопка",
};
const say = (err: unknown) => {
  const code = err instanceof ApiError ? err.code : "";
  if (code === "changed")
    return "Статью изменили в другом окне. Показана последняя версия, проверьте ее и повторите.";
  if (code === "big_photo") return "Фото слишком большое. Попробуйте другое.";
  if (code === "bad_photo" || code === "photo")
    return "Этот файл не открылся. Нужна обычная фотография.";
  if (code === "bad_text") {
    const name = FIELDS[(err as ApiError).field];
    return `Проверьте ${name ? `«${name}»` : "тексты"}: что-то пустое или слишком длинное.`;
  }
  if (code === "translate_failed" || code === "translate_off")
    return "Перевод готов не весь. Нажмите «Опубликовать» еще раз: переведу только оставшееся.";
  if (code === "unauthorized") return "Вход закончился. Обновите страницу и войдите снова.";
  return "Не сохранено. Проверьте связь и попробуйте еще раз.";
};

export function ArticlesScreen({ api }: { api: Api }) {
  const [kind, setKind] = useState<Kind>("route");
  const [chosen, setChosen] = useState<Chosen | null>(null);
  if (chosen)
    return (
      <Editor key={chosen.slug} api={api} chosen={chosen} onClose={() => setChosen(null)} />
    );
  return <ArticleList api={api} kind={kind} onKind={setKind} onOpen={setChosen} />;
}

function ArticleList({
  api,
  kind,
  onKind,
  onOpen,
}: {
  api: Api;
  kind: Kind;
  onKind: (kind: Kind) => void;
  onOpen: (chosen: Chosen) => void;
}) {
  const [all, setAll] = useState<(Chosen & { draft: boolean })[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    setFailed(false);
    try {
      const [res, routes, guides] = await Promise.all([
        api("view=articles"),
        fetchRouteList({ data: { lang: "ru" } }),
        fetchGuideList({ data: { lang: "ru" } }),
      ]);
      if (!res.ok) throw new Error(String(res.status));
      const { titles, drafts } = (await res.json()) as {
        titles: Record<string, string>;
        drafts: string[];
      };
      const row = (kind: Kind, slug: string, title: string) => ({
        kind,
        slug,
        title: titles[slug] || title,
        draft: drafts.includes(slug),
      });
      setAll([
        ...routes.routes.map((r) => row("route", r.slug, r.title)),
        ...guides.guides.map((g) => row("guide", g.slug, g.h1)),
      ]);
    } catch {
      setFailed(true);
    }
  }, [api]);
  useEffect(() => void load(), [load]);

  return (
    <main className="mx-auto min-h-screen max-w-2xl space-y-4 px-4 pb-28 pt-4">
      <h1 className="font-display text-2xl">Статьи</h1>
      <div role="group" aria-label="Вид статьи" className="grid grid-cols-2 rounded-xl bg-muted p-1">
        {(
          [
            ["route", "Маршруты"],
            ["guide", "Гиды"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            aria-pressed={k === kind}
            onClick={() => onKind(k)}
            className={`min-h-11 rounded-lg px-2 text-sm font-medium ${focusRing} ${k === kind ? "bg-card text-foreground" : "text-muted-foreground"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {failed ? (
        <div className="space-y-3">
          <p role="alert" className="text-sm text-destructive">
            Статьи не загрузились. Сайт работает как обычно.
          </p>
          <button type="button" className={btn} onClick={() => void load()}>
            Загрузить еще раз
          </button>
        </div>
      ) : !all ? (
        <Loading />
      ) : (
        <ul className={`${panel} divide-y divide-border py-1`}>
          {all
            .filter((a) => a.kind === kind)
            .map(({ draft, ...a }) => (
              <li key={a.slug}>
                <button
                  type="button"
                  onClick={() => onOpen(a)}
                  className={`flex min-h-12 w-full items-center justify-between gap-3 py-2.5 text-left text-sm font-medium ${focusRing}`}
                >
                  <span className="min-w-0 break-words">{a.title}</span>
                  {draft && (
                    <span className="shrink-0 rounded-md bg-primary/15 px-2 py-0.5 text-xs text-primary">
                      Не опубликовано
                    </span>
                  )}
                </button>
              </li>
            ))}
        </ul>
      )}
    </main>
  );
}

const Loading = () => (
  <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
    <Loader2 className="h-5 w-5 animate-spin" /> Загружаю…
  </p>
);

type Edit =
  | { what: "text"; key: TextKey }
  | { what: "tips" }
  | { what: "faq"; at: number }
  | { what: "block"; at: number };
type TextKey =
  | "title"
  | "lead"
  | "metaTitle"
  | "metaDescription"
  | "intro"
  | "check"
  | "ctaText"
  | "ctaButton";

function Editor({ api, chosen, onClose }: { api: Api; chosen: Chosen; onClose: () => void }) {
  const { slug, kind } = chosen;
  const [source, setSource] = useState<ArticleSource | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [edit, setEdit] = useState<Edit | null>(null);
  const [checking, setChecking] = useState(false);
  const [preview, setPreview] = useState(false);
  /** A draft that was sent and never answered: it may be saved. */
  const lost = useRef<Article | null>(null);
  /** Text typed in the open dialog and not saved yet. */
  const typed = useRef(false);
  useUnsaved(() => !!edit && typed.current);

  const call = useCallback(
    async (body: Record<string, unknown>) => {
      const res = await api("", { method: "POST", body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new ApiError(data.code || String(res.status), data.error, res.status);
      return data;
    },
    [api],
  );
  const read = useCallback(async () => {
    const res = await api(`view=article&slug=${slug}`);
    if (!res.ok) throw new Error(String(res.status));
    return (await res.json()) as Saved;
  }, [api, slug]);
  const load = useCallback(async () => {
    setFailed(false);
    try {
      const [now, code] = await Promise.all([read(), fetchArticleSource({ data: { slug } })]);
      if (!code) throw new Error("no such article");
      setSource(code);
      setSaved(now);
    } catch {
      setFailed(true);
    }
  }, [read, slug]);
  useEffect(() => {
    window.scrollTo(0, 0);
    void load();
  }, [load]);

  const site = saved && source ? saved.published || source.article : null;
  const article = saved?.draft || site;
  const changes = article && site ? changedParts(article, site) : 0;

  /**
   * One request at a time. Repeating a request is harmless, so after a lost answer the article is
   * read again to see whether it went through. `fresh`: what another window saved meanwhile.
   */
  async function send(
    label: string,
    body: { action: string; content?: Article | null; to?: string | null },
  ): Promise<{ ok: boolean; fresh?: Saved }> {
    if (busy || !saved) return { ok: false };
    const { action, content = null } = body;
    const landed = (s: Saved) =>
      action === "article_draft"
        ? sameArticle(s.draft, content)
        : action === "article_undo"
          ? s.version === (body.to ?? null)
          : s.version !== saved.version && sameArticle(s.published, content);
    const done = (s: Saved) => {
      setSaved(s);
      lost.current = null;
      return { ok: true };
    };
    const post = async (etag: string | null) =>
      (await call({ slug, etag, version: saved.version, ...body })) as Saved;
    setBusy(label);
    setError("");
    try {
      return done(await post(saved.etag));
    } catch (err) {
      const changed = err instanceof ApiError && err.code === "changed";
      // A refusal is final; a server or network failure may hide a save that went through.
      if (err instanceof ApiError && !changed && err.status < 500) {
        setError(say(err));
        return { ok: false };
      }
      try {
        const fresh = await read();
        if (landed(fresh)) return done(fresh);
        // Our own earlier save whose answer was lost: this one replaces it.
        if (changed && lost.current && sameArticle(fresh.draft, lost.current))
          return done(await post(fresh.etag));
        setSaved(fresh);
        setError(say(err));
        return changed ? { ok: false, fresh } : { ok: false };
      } catch {
        if (action === "article_draft") lost.current = content;
        setError(say(null));
        return { ok: false };
      }
    } finally {
      setBusy("");
    }
  }

  function saveDraft(next: Article) {
    // The old wording typed again gets its checked translation back.
    const content = site ? shareTranslations(next, site) : next;
    return send("Сохраняю…", {
      action: "article_draft",
      content: site && sameArticle(content, site) ? null : content,
    });
  }

  async function putPhoto(file: File, put: (photo: ArticlePhoto) => Article) {
    if (busy) return false;
    setBusy("Загружаю фото…");
    setError("");
    let photo: ArticlePhoto;
    try {
      const { photo: p } = await call({ action: "fleet_photo", ...(await photoCopies(file)) });
      photo = { src: p.src, w: p.w, h: p.h };
    } catch (err) {
      setError(say(err));
      return false;
    } finally {
      setBusy("");
    }
    const { ok } = await saveDraft(put(photo));
    if (ok) typed.current = false;
    return ok;
  }

  /** Missing translations first, then the owner looks at them; photos alone go straight out. */
  async function publish() {
    if (!article || !site || busy) return;
    const start = shareTranslations(article, site);
    const missing = untranslated(start, site);
    if (missing.length) {
      setError("");
      const have = new Map(textsOfArticle(start).map((x) => [x.text.ru, x.text]));
      const jobs = LANGS.flatMap(([lang]) =>
        portions(missing.filter((m) => !have.get(m.ru)?.[lang])).map((part) => ({ lang, part })),
      );
      const ready = new Map<string, ArticleText>(missing.map((m) => [m.ru, { ru: m.ru }]));
      let failure: unknown = null;
      let left = jobs.length;
      const progress = () =>
        setBusy(`Перевожу на 6 языков, осталось частей: ${left}. Не закрывайте страницу.`);
      progress();
      const queue = [...jobs];
      const worker = async () => {
        for (let job = queue.shift(); job; job = queue.shift()) {
          const { lang, part } = job;
          try {
            const { texts } = await call({
              action: "article_translate",
              lang,
              texts: part.map(({ ru, kind, was }) => ({
                ru,
                kind,
                ...(was?.[lang] ? { was: { ru: was.ru, text: was[lang] } } : {}),
              })),
            });
            part.forEach((m, i) => {
              ready.get(m.ru)![lang] = (texts as string[])[i];
            });
          } catch (err) {
            failure = err;
          }
          left -= 1;
          progress();
        }
      };
      await Promise.all(Array.from({ length: 6 }, worker));
      setBusy("");
      const next = mapArticle(start, (t) => fillFrom(t, ready.get(t.ru)));
      if (!sameArticle(next, article) && !(await saveDraft(next)).ok) return;
      if (failure) setError(say(failure));
      else setChecking(true);
      return;
    }
    if (!sameArticle(start, article) && !(await saveDraft(start)).ok) return;
    if (changedTexts(start, site).length) return setChecking(true);
    await send("Публикую…", { action: "article_publish", content: article });
  }

  const back = (
    <button type="button" className={`${link} -ml-1 inline-flex items-center gap-1`} onClick={onClose}>
      <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Все статьи
    </button>
  );
  const shell = "mx-auto min-h-screen max-w-2xl space-y-4 px-4 pb-28 pt-4";

  if (failed || !article || !site || !saved || !source)
    return (
      <main className={shell}>
        {back}
        <h1 className="font-display text-2xl">{chosen.title}</h1>
        {failed ? (
          <>
            <p role="alert" className="text-sm text-destructive">
              Статья не загрузилась. Сайт работает как обычно.
            </p>
            <button type="button" className={btn} onClick={() => void load()}>
              Загрузить еще раз
            </button>
          </>
        ) : (
          <Loading />
        )}
      </main>
    );

  if (preview)
    return (
      <Preview slug={slug} article={article} source={source} onClose={() => setPreview(false)} />
    );

  if (checking)
    return (
      <main className={shell}>
        <CheckTranslation
          article={article}
          site={site}
          busy={busy}
          error={error}
          onBack={async (fix) => {
            const next = mapArticle(article, fix);
            if (sameArticle(next, article) || (await saveDraft(next)).ok) setChecking(false);
          }}
          onPublish={async (fix) => {
            const { ok, fresh } = await send("Публикую…", {
              action: "article_publish",
              content: mapArticle(article, fix),
            });
            if (ok) {
              window.scrollTo(0, 0);
              return setChecking(false);
            }
            if (!fresh) return;
            // Changed elsewhere: the corrections typed here go into the latest version.
            const latest = fresh.draft || fresh.published || source.article;
            const merged = mapArticle(latest, fix);
            try {
              if (!sameArticle(merged, latest))
                setSaved(
                  (await call({
                    action: "article_draft",
                    slug,
                    etag: fresh.etag,
                    content: merged,
                  })) as Saved,
                );
              setChecking(false);
            } catch (err) {
              setError(say(err));
            }
          }}
        />
      </main>
    );

  const open = (what: Edit) => {
    setError("");
    typed.current = false;
    setEdit(what);
  };
  const finish = async (next: Article) => {
    const { ok, fresh } = await saveDraft(next);
    if (ok) return setEdit(null);
    if (fresh)
      setError("Статью изменили в другом окне. Ваш текст остался здесь: нажмите «Готово» еще раз.");
  };
  const text = (key: TextKey) =>
    article[key] && (
      <Line
        key={key}
        title={short(article[key]!.ru)}
        note={FIELDS[key]}
        action="Изменить"
        onClick={() => open({ what: "text", key })}
      />
    );
  const blockName = kind === "route" ? "День" : "Раздел";
  const url = kind === "route" ? `/rutas/${slug}` : `/guias/${slug}`;

  return (
    <main className={shell}>
      {back}
      <h1 className="font-display text-2xl">{article.title.ru}</h1>

      <section className={panel} aria-label="Главное фото">
        <h2 className="font-semibold">Главное фото</h2>
        <PhotoField
          photo={article.photo}
          busy={!!busy}
          onFile={(file) => void putPhoto(file, (photo) => ({ ...article, photo }))}
        />
      </section>

      <section className={panel} aria-label="Начало статьи">
        <h2 className="font-semibold">Начало статьи</h2>
        <ul className="divide-y divide-border">
          {text("title")}
          {text("lead")}
          {text("intro")}
        </ul>
      </section>

      <section className={panel} aria-label={kind === "route" ? "Дни" : "Разделы"}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">
            {kind === "route" ? "Дни" : "Разделы"}, {article.blocks.length}
          </h2>
          {article.blocks.length < MAX_BLOCKS && (
            <button type="button" className={link} onClick={() => open({ what: "block", at: -1 })}>
              + Добавить
            </button>
          )}
        </div>
        <ul className="divide-y divide-border">
          {article.blocks.map((b, i) => (
            <Line
              key={`${i}-${b.title.ru}`}
              title={b.title.ru}
              note={short(b.paragraphs[0]?.ru || b.list[0]?.ru)}
              action="Изменить"
              onClick={() => open({ what: "block", at: i })}
            />
          ))}
        </ul>
      </section>

      {kind === "route" && (
        <section className={panel} aria-label="Советы">
          <h2 className="font-semibold">Советы</h2>
          <ul className="divide-y divide-border">
            <Line
              title={`Советов: ${article.tips.length}`}
              note={short(article.tips[0]?.ru)}
              action="Изменить"
              onClick={() => open({ what: "tips" })}
            />
            {text("check")}
          </ul>
        </section>
      )}

      <section className={panel} aria-label="Вопросы и ответы">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">Вопросы и ответы</h2>
          {article.faq.length < 20 && (
            <button type="button" className={link} onClick={() => open({ what: "faq", at: -1 })}>
              + Добавить
            </button>
          )}
        </div>
        <ul className="divide-y divide-border">
          {article.faq.map((f, i) => (
            <Line
              key={`${i}-${f.q.ru}`}
              title={f.q.ru}
              note={short(f.a.ru)}
              action="Изменить"
              onClick={() => open({ what: "faq", at: i })}
            />
          ))}
        </ul>
      </section>

      <section className={panel} aria-label="Конец статьи и Google">
        <h2 className="font-semibold">Конец статьи и Google</h2>
        <ul className="divide-y divide-border">
          {text("ctaText")}
          {text("ctaButton")}
          {text("metaTitle")}
          {text("metaDescription")}
        </ul>
      </section>

      <p className="text-xs text-muted-foreground">
        Карта, таблицы и адрес страницы здесь не меняются. Загружайте только свои фото: за чужие
        могут потребовать деньги.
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
            <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> {busy}
          </p>
        ) : changes > 0 ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm">
                <b className="font-semibold">Изменено: {changes}</b>
                <span className="block text-xs text-muted-foreground">
                  На сайте пока прежняя статья
                </span>
              </p>
              <button
                type="button"
                className={link}
                onClick={() => {
                  if (window.confirm("Отменить все неопубликованные изменения этой статьи?"))
                    void send("Отменяю…", { action: "article_draft", content: null });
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
              <b className="font-semibold">{saved.publishedAt ? "Опубликовано" : "Изменений нет"}</b>
              <span className="block text-xs text-muted-foreground">
                {saved.publishedAt
                  ? `${new Date(saved.publishedAt).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" })}. На сайте появится в течение минуты.`
                  : "На сайте показано то, что вы видите здесь."}
              </span>
            </p>
            <div className="grid grid-cols-2 gap-2">
              <a href={`${url}?lang=ru`} target="_blank" rel="noreferrer" className={btn}>
                Открыть на сайте
              </a>
              {saved.previous && (
                <button
                  type="button"
                  className={btn}
                  onClick={() => {
                    if (window.confirm("Вернуть на сайт предыдущий вид этой статьи?"))
                      void send("Возвращаю…", { action: "article_undo", to: saved.previous!.id });
                  }}
                >
                  Вернуть прошлую
                </button>
              )}
            </div>
          </>
        )}
      </section>

      {edit && (
        <Dialog
          title={
            edit.what === "text"
              ? FIELDS[edit.key]
              : edit.what === "tips"
                ? "Советы"
                : edit.what === "faq"
                  ? "Вопрос и ответ"
                  : edit.at < 0
                    ? `Новый ${blockName.toLowerCase()}`
                    : `${blockName} ${edit.at + 1}`
          }
          busy={!!busy}
          mayClose={() => !typed.current || window.confirm("Закрыть без сохранения?")}
          onClose={() => {
            setEdit(null);
            setError("");
          }}
        >
          {edit.what === "block" ? (
            <BlockEdit
              article={article}
              at={edit.at}
              kind={kind}
              busy={busy}
              onTyped={(yes) => (typed.current = yes)}
              onSave={(next) => void finish(next)}
              onPhoto={putPhoto}
            />
          ) : (
            <TextEdit
              article={article}
              edit={edit}
              kind={kind}
              busy={!!busy}
              onTyped={(yes) => (typed.current = yes)}
              onSave={(next) => void finish(next)}
            />
          )}
          {error && (
            <p role="alert" className="mt-3 text-sm text-destructive">
              {error}
            </p>
          )}
        </Dialog>
      )}
    </main>
  );
}

const short = (s = "") => (s.length > 90 ? `${s.slice(0, 88).trimEnd()}…` : s);
const srcOf = (p: ArticlePhoto) => ("code" in p ? guidePhoto(p.code)?.src : p.src);

function PhotoField({
  photo,
  busy,
  onFile,
  onRemove,
}: {
  photo: ArticlePhoto | null;
  busy: boolean;
  onFile: (file: File) => void;
  onRemove?: () => void;
}) {
  return (
    <div className="mt-2 space-y-2">
      {photo && (
        <img
          src={srcOf(photo)}
          alt=""
          loading="lazy"
          className="max-h-56 w-full rounded-lg bg-muted object-contain"
        />
      )}
      <div className={`grid gap-2 ${photo && onRemove ? "grid-cols-2" : ""}`}>
        {photo && onRemove && (
          <button type="button" className={danger} disabled={busy} onClick={onRemove}>
            Убрать фото
          </button>
        )}
        <label
          className={`${btn} cursor-pointer focus-within:outline-2 focus-within:outline-primary ${busy ? "opacity-50" : ""}`}
        >
          {photo ? "Заменить фото" : "Добавить фото"}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) onFile(file);
            }}
          />
        </label>
      </div>
    </div>
  );
}

const LINK_HINT = "Ссылка на страницу сайта пишется так: [слова](/rutas/costa-blanca).";
/** What is wrong with a typed text, in the owner's words; "" = fine. */
function wrong(name: string, text: string, max: number, links: boolean): string {
  if (text.length > max) return `«${name}»: ${text.length} знаков, можно до ${max}.`;
  if (links ? brokenLink(text) : /\]\s*\(/.test(text))
    return links ? `«${name}»: ссылка написана неверно. ${LINK_HINT}` : `«${name}»: ссылки здесь не работают.`;
  return "";
}

function Area({
  label,
  hint,
  value,
  rows = 1,
  busy,
  required = true,
  onChange,
}: {
  label: string;
  hint?: string;
  value: string;
  rows?: number;
  busy: boolean;
  required?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block text-sm text-muted-foreground">
      {label}
      <textarea
        className={`${field} [field-sizing:content] max-h-[50dvh]`}
        rows={rows}
        value={value}
        readOnly={busy}
        required={required}
        onChange={(e) => onChange(e.target.value)}
      />
      {hint && <span className="mt-1 block text-xs">{hint}</span>}
    </label>
  );
}

/** One field, the tips or a question with its answer. */
function TextEdit({
  article,
  edit,
  kind,
  busy,
  onTyped,
  onSave,
}: {
  article: Article;
  edit: Exclude<Edit, { what: "block" }>;
  kind: Kind;
  busy: boolean;
  onTyped: (yes: boolean) => void;
  onSave: (next: Article) => void;
}) {
  // Kept from the opening: the list may change in another window while this one is open.
  const [old] = useState(() => (edit.what === "faq" ? article.faq[edit.at] : undefined));
  const [text, setText] = useState(
    edit.what === "text"
      ? article[edit.key]?.ru || ""
      : edit.what === "tips"
        ? article.tips.map((t) => t.ru).join("\n\n")
        : old?.q.ru || "",
  );
  const [answer, setAnswer] = useState(old?.a.ru || "");
  const [problem, setProblem] = useState("");
  const change = (set: (v: string) => void) => (v: string) => {
    onTyped(true);
    set(v);
  };
  const faqAt = () => (old ? article.faq.findIndex((f) => f.q.ru === old.q.ru) : -1);

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (edit.what === "text") {
      const value = line(text);
      const links = kind === "route" && (edit.key === "intro" || edit.key === "check");
      const bad = wrong(FIELDS[edit.key], value, LIMITS[edit.key], links);
      setProblem(bad);
      if (!bad && value) onSave({ ...article, [edit.key]: withRussian(article[edit.key], text) });
      return;
    }
    if (edit.what === "tips") {
      const tips = withLines(article.tips, text.split(/\n\s*\n/));
      const bad =
        tips.length > 20
          ? "Советов может быть не больше 20."
          : tips.map((t, i) => wrong(`Совет ${i + 1}`, t.ru, LIMITS.tip, true)).find(Boolean) || "";
      setProblem(bad);
      if (!bad) onSave({ ...article, tips });
      return;
    }
    const bad =
      wrong("Вопрос", line(text), LIMITS.question, false) ||
      wrong("Ответ", line(answer), LIMITS.answer, false);
    setProblem(bad);
    if (bad || !line(text) || !line(answer)) return;
    const item = { q: withRussian(old?.q, text), a: withRussian(old?.a, answer) };
    const at = faqAt();
    onSave({
      ...article,
      faq: at < 0 ? [...article.faq, item] : article.faq.map((f, i) => (i === at ? item : f)),
    });
  }

  const google = edit.what === "text" && { metaTitle: 60, metaDescription: 155 }[edit.key as string];
  return (
    <form onSubmit={save} className="space-y-3">
      <Area
        label={
          edit.what === "text"
            ? "Текст по-русски"
            : edit.what === "tips"
              ? "Между советами пустая строка"
              : "Вопрос"
        }
        hint={
          google
            ? `Сейчас ${line(text).length} знаков. Google обычно показывает около ${google}.`
            : edit.what === "tips"
              ? LINK_HINT
              : undefined
        }
        rows={edit.what === "text" ? 2 : edit.what === "tips" ? 8 : 1}
        value={text}
        busy={busy}
        required={edit.what !== "tips"}
        onChange={change(setText)}
      />
      {edit.what === "faq" && (
        <Area label="Ответ" rows={3} value={answer} busy={busy} onChange={change(setAnswer)} />
      )}
      <Buttons
        busy={busy}
        problem={problem}
        removeLabel="Убрать вопрос"
        onRemove={
          old &&
          (() => {
            const at = faqAt();
            onSave({ ...article, faq: article.faq.filter((_, i) => i !== at) });
          })
        }
      />
    </form>
  );
}

function Buttons({
  busy,
  problem,
  removeLabel,
  onRemove,
}: {
  busy: boolean;
  problem: string;
  removeLabel: string;
  onRemove?: () => void;
}) {
  return (
    <>
      {problem && (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      )}
      <div className={`grid gap-2 ${onRemove ? "grid-cols-2" : ""}`}>
        {onRemove && (
          <button type="button" className={danger} disabled={busy} onClick={onRemove}>
            {removeLabel}
          </button>
        )}
        <button className={btnPrimary} disabled={busy}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} Готово
        </button>
      </div>
    </>
  );
}

/** Where the opened block is now; -1: a new one, or removed in another window. */
function placeOf(blocks: ArticleBlock[], old: ArticleBlock | undefined, at: number, count: number) {
  if (!old) return -1;
  if (blocks[at]?.title.ru === old.title.ru) return at;
  const byTitle = blocks.findIndex((b) => b.title.ru === old.title.ru);
  if (byTitle >= 0) return byTitle;
  // Renamed there: the same text, or the same place in a list of the same length.
  const body = (b: ArticleBlock) => [...b.paragraphs, ...b.list].map((t) => t.ru).join("\n");
  const byText = blocks.findIndex((b) => body(b) === body(old));
  return byText >= 0 || blocks.length !== count ? byText : at;
}

/** A day of a route or a section of a guide. */
function BlockEdit({
  article,
  at,
  kind,
  busy,
  onTyped,
  onSave,
  onPhoto,
}: {
  article: Article;
  at: number;
  kind: Kind;
  busy: string;
  onTyped: (yes: boolean) => void;
  onSave: (next: Article) => void;
  onPhoto: (file: File, put: (photo: ArticlePhoto) => Article) => Promise<boolean>;
}) {
  const isNew = at < 0;
  // As it was at the opening: another window may have moved or renamed it meanwhile.
  const [old, setOld] = useState(() => ({
    block: article.blocks[at] as ArticleBlock | undefined,
    count: article.blocks.length,
  }));
  const place = placeOf(article.blocks, old.block, at, old.count);
  const block: ArticleBlock | undefined = article.blocks[place];
  const [title, setTitle] = useState(block?.title.ru || "");
  const [body, setBody] = useState(block?.paragraphs.map((p) => p.ru).join("\n\n") || "");
  const [list, setList] = useState(block?.list.map((p) => p.ru).join("\n") || "");
  /** null: stays where it is, also when that place has moved. */
  const [moved, setTo] = useState<number | null>(null);
  const to = moved ?? (place < 0 ? article.blocks.length : place);
  const [problem, setProblem] = useState("");
  const change =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      onTyped(true);
      set(v);
    };

  /** The block as typed, or null with the reason on the screen. */
  function read(): ArticleBlock | null {
    // A day is one paragraph on the site.
    const paragraphs = withLines(
      block?.paragraphs || [],
      kind === "route" ? [body] : body.split(/\n\s*\n/),
    );
    const items = withLines(block?.list || [], list.split("\n"));
    const bad =
      wrong("Заголовок", line(title), LIMITS.heading, false) ||
      paragraphs
        .map((p) =>
          wrong(kind === "route" ? "Текст" : short(p.ru).slice(0, 30), p.ru, LIMITS.paragraph, true),
        )
        .find(Boolean) ||
      items.map((p) => wrong(short(p.ru).slice(0, 30), p.ru, LIMITS.item, true)).find(Boolean) ||
      (!line(title) ? "Напишите заголовок." : "") ||
      (!paragraphs.length && !items.length ? "Напишите текст." : "") ||
      (line(title) !== block?.title.ru &&
      article.blocks.some((b, i) => i !== place && b.title.ru === line(title))
        ? "Такой заголовок уже есть в статье."
        : "") ||
      "";
    setProblem(bad);
    if (bad) return null;
    return {
      ...(block || { links: [], photo: null }),
      title: withRussian(block?.title, title),
      paragraphs,
      list: items,
    };
  }
  const placed = (b: ArticleBlock) => {
    const blocks = article.blocks.filter((_, i) => i !== place);
    blocks.splice(to, 0, b);
    return { ...article, blocks };
  };
  /** Photo and text are saved together: the typed text must not be lost with the photo. */
  const withPhoto = (photo: ArticlePhoto | null): Article | null => {
    const b = read();
    if (!b) return null;
    // The caption of the old photo describes the old photo.
    const { alt: _old, ...rest } = b;
    return placed({ ...rest, photo });
  };
  const total = article.blocks.length + (place < 0 ? 1 : 0);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const b = !busy && read();
        if (b) onSave(placed(b));
      }}
      className="space-y-3"
    >
      <Area label="Заголовок" value={title} busy={!!busy} onChange={change(setTitle)} />
      <Area
        label={kind === "route" ? "Текст" : "Текст. Между абзацами пустая строка"}
        hint={LINK_HINT}
        rows={6}
        value={body}
        busy={!!busy}
        required={kind === "route"}
        onChange={change(setBody)}
      />
      {kind === "guide" && (
        <Area
          label="Список, каждый пункт с новой строки. Можно не заполнять"
          rows={2}
          value={list}
          busy={!!busy}
          required={false}
          onChange={change(setList)}
        />
      )}
      <label className="block text-sm text-muted-foreground">
        Место в статье
        <select
          className={field}
          value={to}
          disabled={!!busy}
          onChange={(e) => change(setTo)(Number(e.target.value))}
        >
          {Array.from({ length: total }, (_, i) => (
            <option key={i} value={i}>
              {i + 1} из {total}
            </option>
          ))}
        </select>
      </label>
      {isNew ? (
        <p className="text-xs text-muted-foreground">Фото можно добавить после «Готово».</p>
      ) : (
        <PhotoField
          photo={block?.photo || null}
          busy={!!busy}
          onFile={(file) => {
            const next = withPhoto(null);
            if (next)
              void onPhoto(file, (photo) => ({
                ...next,
                blocks: next.blocks.map((b, i) => (i === to ? { ...b, photo } : b)),
              })).then((ok) => {
                if (!ok) return;
                setOld({ block: next.blocks[to], count: next.blocks.length });
                setTo(null);
              });
          }}
          onRemove={() => {
            const next = withPhoto(null);
            if (next) onSave(next);
          }}
        />
      )}
      {busy && (
        <p role="status" className="text-sm">
          {busy}
        </p>
      )}
      <Buttons
        busy={!!busy}
        problem={problem}
        removeLabel={kind === "route" ? "Убрать день" : "Убрать раздел"}
        onRemove={
          block && article.blocks.length > 1
            ? () => {
                if (window.confirm(`Убрать «${block.title.ru}» из статьи?`))
                  onSave({ ...article, blocks: article.blocks.filter((_, i) => i !== place) });
              }
            : undefined
        }
      />
    </form>
  );
}

const keyOf = (t: ArticleText) => JSON.stringify(LANGS.map(([l]) => t[l]).concat(t.ru));
/** Texts of the article that the site does not have yet. */
function changedTexts(article: Article, site: Article) {
  const known = new Set(textsOfArticle(site).map((x) => keyOf(x.text)));
  return [...new Map(textsOfArticle(article).map((x) => [keyOf(x.text), x])).values()].filter(
    (x) => !known.has(keyOf(x.text)),
  );
}

const GOOGLE: Partial<Record<TextKind, number>> = { metaTitle: 70, metaDescription: 170 };
const LOST = { figures: "другие цифры", links: "другая ссылка" };
/** What to look at in one translation; "" = nothing found. */
const doubt = (t: ArticleText, translated: string, kind: TextKind) =>
  [
    ...lostIn(t.ru, translated).map((x) => LOST[x]),
    ...(translated.length > (GOOGLE[kind] || Infinity) ? ["длинно для Google"] : []),
  ].join(", ");

function CheckTranslation({
  article,
  site,
  busy,
  error,
  onBack,
  onPublish,
}: {
  article: Article;
  site: Article;
  busy: string;
  error: string;
  /** `fix` puts the corrected translations in place of the shown ones. */
  onBack: (fix: (t: ArticleText) => ArticleText) => void;
  onPublish: (fix: (t: ArticleText) => ArticleText) => void;
}) {
  const [texts] = useState(() => changedTexts(article, site));
  const [fixed, setFixed] = useState(() => texts.map((x) => ({ ...x.text })));
  const [editing, setEditing] = useState(-1);
  useUnsaved(() => fixed.some((t, i) => keyOf(t) !== keyOf(texts[i].text)));
  const at = new Map(texts.map((x, i) => [keyOf(x.text), i]));
  const fix = (t: ArticleText) => fixed[at.get(keyOf(t)) ?? -1] || t;
  const ready = fixed.every(isTranslated);
  const doubts = fixed.reduce(
    (n, t, i) => n + LANGS.filter(([l]) => doubt(t, t[l] || "", texts[i].kind)).length,
    0,
  );
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy && ready) onPublish(fix);
      }}
    >
      <h1 className="font-display text-2xl">Проверьте перевод</h1>
      {doubts > 0 && (
        <p role="status" className="text-sm">
          Стоит посмотреть мест: {doubts}. Они отмечены желтым.
        </p>
      )}
      {fixed.map((t, i) => (
        <section key={i} className={panel} aria-label={short(t.ru)}>
          <h2 className="break-words text-sm font-semibold">{t.ru}</h2>
          {editing === i ? (
            LANGS.map(([l, name]) => (
              <Area
                key={l}
                label={name}
                value={t[l] || ""}
                busy={!!busy}
                onChange={(v) => setFixed(fixed.map((x, j) => (j === i ? { ...x, [l]: v } : x)))}
              />
            ))
          ) : (
            <>
              <dl className="mt-2 divide-y divide-border text-sm">
                {LANGS.map(([l, name]) => {
                  const look = doubt(t, t[l] || "", texts[i].kind);
                  return (
                    <div key={l} className="py-2 sm:grid sm:grid-cols-[7.5rem_1fr] sm:gap-2">
                      <dt className="text-xs leading-5 text-muted-foreground">
                        {name}
                        {look && <span className="block text-primary">{look}</span>}
                      </dt>
                      <dd className="min-w-0 break-words">{t[l]}</dd>
                    </div>
                  );
                })}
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
      <button type="button" className={`${btn} w-full`} disabled={!!busy} onClick={() => onBack(fix)}>
        Назад
      </button>
    </form>
  );
}

/** The unpublished article exactly as its page draws it, in Russian. */
function Preview({
  slug,
  article,
  source,
  onClose,
}: {
  slug: string;
  article: Article;
  source: ArticleSource;
  onClose: () => void;
}) {
  const [now] = useState(() => new Date().toISOString());
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  return (
    <div className="pb-28">
      <div className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-border bg-background px-4 py-2">
        <h1 className="font-semibold">Так будет на сайте</h1>
        <button type="button" className={btn} onClick={onClose}>
          Назад
        </button>
      </div>
      {source.route ? (
        <RouteArticle
          route={routeFromArticle(article, source.route)}
          lang="ru"
          byline={bylineOn(source.byline, now, "ru")}
        />
      ) : (
        <main className="mx-auto max-w-3xl px-4 py-8">
          <GuideArticle
            slug={slug}
            lang="ru"
            ui={guidesUi("ru")}
            guide={guideFromArticle(article, "ru", now)}
          />
        </main>
      )}
    </div>
  );
}
