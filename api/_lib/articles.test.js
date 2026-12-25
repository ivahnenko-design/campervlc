import { test } from "node:test";
import assert from "node:assert/strict";
import { ROUTE_PAGES } from "../../src/data/routes-content.ts";
import { articleFromRoute } from "../../src/lib/article-view.ts";
import { brokenLink, changedParts, cleanArticle, lostIn, portions, sameArticle, shareTranslations, textsOfArticle, untranslated, withLines } from "../../shared/article-content.js";
import { FLEET_LANGS } from "../../shared/fleet-content.js";
import { changeArticle, cleanArticleTranslation, createArticleReader, createArticleStore, createMemoryArticleStore, translateArticleTexts } from "./articles.js";
import { createContractHandlers } from "./contract-handlers.js";
import { SESSION_COOKIE, newSession, sealValue } from "./auth.js";
import { createMemoryContractStore } from "./contracts.js";

const all = (ru) => Object.fromEntries(FLEET_LANGS.map((l) => [l, l === "ru" ? ru : `${ru} ${l}`]));
const article = (over = {}) => ({
  photo: { src: "/images/routes/x.jpg" },
  title: all("Заголовок"),
  metaTitle: all("Гугл"),
  metaDescription: all("Описание"),
  intro: all("Вступление"),
  blocks: [1, 2, 3].map((n) => ({ title: all(`День ${n}`), paragraphs: [all(`Текст дня ${n}`)], list: [], links: [], photo: null })),
  tips: [all("Совет")],
  faq: [{ q: all("Вопрос?"), a: all("Ответ") }],
  ctaText: all("Текст"),
  ctaButton: all("Кнопка"),
  ...over,
});
const titled = (ru) => article({ title: all(ru) });
const who = { nowMs: Date.parse("2026-12-25T10:00:00Z"), by: "owner" };
const act = (store, action, body = {}) => changeArticle(store, { action, slug: "costa-blanca", ...body }, who);
const shown = async (store) => (await createArticleReader({ store }).article("costa-blanca"))?.content.title.ru ?? null;

test("articles: a draft stays off the site; publishing shows it, and it goes back and forth", async () => {
  const store = createMemoryArticleStore();
  let r = await act(store, "article_draft", { content: titled("Один"), etag: null });
  assert.equal(await shown(store), null);
  assert.deepEqual(await store.drafts(), ["costa-blanca"]);
  r = await act(store, "article_publish", { content: titled("Один"), etag: r.etag, version: r.version });
  assert.equal(r.draft, null);
  assert.deepEqual(await store.drafts(), []);
  assert.deepEqual(r.previous, { id: null });
  assert.equal(await shown(store), "Один");
  const first = r.version;
  r = await act(store, "article_publish", { content: titled("Два"), etag: r.etag, version: r.version });
  assert.equal(await shown(store), "Два");
  const second = r.version;
  r = await act(store, "article_undo", { etag: r.etag, version: r.version, to: r.previous.id });
  assert.equal(r.version, first);
  assert.equal(await shown(store), "Один");
  r = await act(store, "article_undo", { etag: r.etag, version: r.version, to: r.previous.id });
  assert.equal(r.version, second);
});

test("articles: the first publication taken back returns the text of the code", async () => {
  const store = createMemoryArticleStore();
  await assert.rejects(act(store, "article_undo", { to: null }), { code: "nothing_before" });
  let r = await act(store, "article_publish", { content: article(), etag: null, version: null });
  r = await act(store, "article_undo", { etag: r.etag, version: r.version, to: null });
  assert.equal(r.version, null);
  assert.equal(await shown(store), null);
  assert.ok(r.previous.id);
});

test("articles: a repeated request does no harm", async () => {
  const store = createMemoryArticleStore();
  const draft = { content: titled("Один"), etag: null };
  await act(store, "article_draft", draft);
  const r = await act(store, "article_draft", draft);
  const publish = { content: titled("Один"), etag: r.etag, version: null };
  const once = await act(store, "article_publish", publish);
  const twice = await act(store, "article_publish", publish);
  assert.equal(twice.version, once.version);
  assert.deepEqual(twice.previous, { id: null });
  const undo = { etag: twice.etag, version: twice.version, to: null };
  await act(store, "article_undo", undo);
  assert.equal((await act(store, "article_undo", undo)).version, null);
});

test("articles: an old window neither overwrites nor throws away the work of another", async () => {
  const store = createMemoryArticleStore();
  const mine = await act(store, "article_draft", { content: titled("Мое"), etag: null });
  await assert.rejects(act(store, "article_draft", { content: titled("Чужое"), etag: null }), { code: "changed" });
  const theirs = await act(store, "article_draft", { content: titled("Позже"), etag: mine.etag });
  await assert.rejects(act(store, "article_publish", { content: titled("Мое"), etag: mine.etag, version: null }), { code: "changed" });
  const now = await act(store, "article_publish", { content: titled("Позже"), etag: theirs.etag, version: null });
  await assert.rejects(act(store, "article_publish", { content: titled("Другое"), etag: now.etag, version: null }), { code: "changed" });
  await act(store, "article_draft", { content: titled("Новое"), etag: now.etag });
  await assert.rejects(act(store, "article_undo", { etag: now.etag, version: now.version, to: null }), { code: "changed" });
  assert.equal(await shown(store), "Позже");
});

test("articles: two different articles published at the same moment are both published", async () => {
  const store = createMemoryArticleStore();
  await Promise.all(["costa-blanca", "pais-vasco", "andalucia"].map((slug) => changeArticle(store, { action: "article_publish", slug, content: titled(slug), etag: null, version: null }, who)));
  assert.deepEqual(Object.keys(await createArticleReader({ store }).published()).sort(), ["andalucia", "costa-blanca", "pais-vasco"]);
});

test("articles: the site is switched even if the draft could not be cleared; other failures are told", async () => {
  const base = createMemoryArticleStore();
  let drafts = 0;
  const store = { ...base, write: async (name, ...x) => { if (name.startsWith("drafts/") && (drafts += 1) > 1) throw new Error("down"); return base.write(name, ...x); } };
  const d = await act(store, "article_draft", { content: titled("Один"), etag: null });
  assert.ok((await act(store, "article_publish", { content: titled("Один"), etag: d.etag, version: null })).version);
  const down = { ...base, write: async () => { throw new Error("network"); } };
  await assert.rejects(changeArticle(down, { action: "article_publish", slug: "andalucia", content: article(), etag: null, version: null }, who), { message: "network" });
});

test("articles: nothing half translated, too long or foreign is published", async () => {
  const store = createMemoryArticleStore();
  const publish = (content) => act(store, "article_publish", { content, etag: null, version: null });
  await assert.rejects(publish(article({ title: { ru: "Только русский" } })), { code: "bad_text", message: "title" });
  await assert.rejects(publish(article({ intro: all("я".repeat(1501)) })), { message: "intro" });
  await assert.rejects(publish(article({ blocks: [] })), { message: "blocks" });
  for (const src of ["https://example.com/a.jpg", "//example.com/a.jpg", "/images/../api/x.jpg", "javascript:1"]) {
    await assert.rejects(publish(article({ photo: { src } })), { message: "photo" }, src);
  }
  await assert.rejects(changeArticle(store, { action: "article_publish", slug: "../index", content: article() }, who), { code: "bad_article" });
  // A translation may be twice as long as the Russian.
  assert.ok(cleanArticle(article({ title: { ...all("Да"), de: "ä".repeat(240) } })));
  assert.throws(() => cleanArticle(article({ title: { ...all("Да"), de: "ä".repeat(241) } })));
  // Unknown fields do not reach the storage; a draft may wait for its translation.
  assert.equal(cleanArticle({ ...article(), secret: 1 }).secret, undefined);
  assert.ok((await act(store, "article_draft", { content: article({ title: { ru: "Черновик" } }), etag: null })).draft);
});

test("articles: only the owner reads and changes them", async () => {
  const store = createMemoryArticleStore();
  const h = createContractHandlers({
    store: createMemoryContractStore([]),
    provider: { name: "own", invite: async () => {} },
    loadBasePdf: async () => new Uint8Array(),
    sessionSecret: "session-secret",
    env: { ADMIN_EMAILS: "boss@example.com", MANAGER_EMAILS: "partner@example.com:alc-partner" },
    secret: "otp",
    now: () => 2_000,
    articles: store,
    translateArticle: async ({ texts, lang }) => texts.map((t) => `${lang} ${t.ru}`),
  });
  const as = (email) => ({ cookie: `${SESSION_COOKIE}=${encodeURIComponent(sealValue(newSession({ id: "u".repeat(32), email, name: "" }, 1_000), "session-secret"))}` });
  const call = async (who, method, query, body) => {
    const r = { code: 0, setHeader() {}, end: () => r, status: (c) => ((r.code = c), r), json: (b) => ((r.body = b), r) };
    await h.admin({ method, headers: { "content-type": "application/json", ...(who ? as(who) : {}) }, query, body }, r);
    return r;
  };
  const slug = "costa-blanca";
  const requests = [
    ["GET", { view: "articles" }],
    ["GET", { view: "article", slug }],
    ["POST", {}, { action: "article_draft", slug, content: article(), etag: null }],
    ["POST", {}, { action: "article_translate", lang: "de", texts: [{ ru: "Один", kind: "text" }] }],
    ["POST", {}, { action: "article_undo", slug, to: null }],
    ["POST", {}, { action: "article_publish", slug, content: article(), etag: null, version: null }],
  ];
  for (const r of requests) {
    assert.equal((await call(null, ...r)).code, 401);
    assert.equal((await call("partner@example.com", ...r)).code, 403);
  }
  assert.deepEqual((await store.read("index")).data, null);
  assert.deepEqual(await store.drafts(), []);
  const answers = [];
  for (const r of requests) answers.push(await call("boss@example.com", ...r));
  assert.deepEqual(answers.map((a) => a.code), [200, 200, 200, 200, 409, 409]); // the draft was saved in between
  assert.deepEqual(answers[3].body.texts, ["de Один"]);
  const last = await call("boss@example.com", "POST", {}, { ...requests[5][2], etag: answers[2].body.etag });
  assert.equal(last.code, 200);
  assert.deepEqual((await call("boss@example.com", "GET", { view: "articles" })).body, { titles: { [slug]: "Заголовок" }, drafts: [] });
});

test("reader: storage that is down or slow leaves the last known text, a spoiled one the text of the code", async () => {
  const base = createMemoryArticleStore();
  await act(base, "article_publish", { content: titled("Один"), etag: null, version: null });
  let mode = "ok";
  let clock = 0;
  let reads = 0;
  const store = { ...base, read: async (name) => { reads += 1; if (mode === "down") throw new Error("down"); if (mode === "slow") return new Promise(() => {}); if (mode === "spoiled" && name.startsWith("versions/")) return { data: { title: 1 }, etag: "x" }; return base.read(name); } };
  const reader = createArticleReader({ store, waitMs: 20, now: () => clock });
  assert.equal((await reader.article("costa-blanca")).content.title.ru, "Один");
  const before = reads;
  await reader.article("costa-blanca");
  assert.equal(reads, before);
  for (mode of ["down", "slow"]) {
    clock += 61_000;
    assert.equal((await reader.article("costa-blanca")).content.title.ru, "Один", mode);
  }
  assert.equal(await reader.article("toString"), null);
  // A newer version replaces the known one within a minute.
  mode = "ok";
  clock += 61_000;
  const now = await act(base, "article_draft", { content: null, etag: null });
  await act(base, "article_publish", { content: titled("Два"), etag: now.etag, version: now.version });
  assert.equal((await reader.article("costa-blanca")).content.title.ru, "Два");
  clock += 61_000;
  mode = "spoiled";
  assert.equal(await createArticleReader({ store, waitMs: 20 }).article("costa-blanca"), null);
  mode = "slow";
  assert.equal(await createArticleReader({ store, waitMs: 20 }).article("costa-blanca"), null);
});

test("store: names, guarded writes, and drafts found by their size", async () => {
  const puts = [];
  const blob = { put: async (...a) => void puts.push(a), readJson: async () => null };
  const listBlobs = async ({ prefix, cursor }) => (cursor ? { blobs: [{ pathname: `${prefix}b.json`, size: 500 }], hasMore: false } : { blobs: [{ pathname: `${prefix}a.json`, size: 16 }, { pathname: `${prefix}c.json`, size: 17 }], hasMore: true, cursor: "2" });
  const store = createArticleStore({ prefix: "p/", blob, listBlobs });
  assert.deepEqual(await store.read("index"), { data: null, etag: null });
  await store.write("index", { a: 1 }, null);
  await store.write("index", { a: 2 }, "e");
  assert.deepEqual(puts, [["p/index.json", { a: 1 }, { allowOverwrite: false }], ["p/index.json", { a: 2 }, { ifMatch: "e" }]]);
  assert.deepEqual(await store.drafts(), ["c", "b"]);
});

test("a small edit: only that text is translated, starting from its old translation", () => {
  const site = cleanArticle(JSON.parse(JSON.stringify(articleFromRoute(ROUTE_PAGES[0]))));
  const day = site.blocks[1];
  const ru = `${day.paragraphs[0].ru} И еще одно предложение.`;
  const now = { ...site, blocks: site.blocks.map((b, i) => (i === 1 ? { ...b, paragraphs: withLines(b.paragraphs, [ru]) } : b)) };
  assert.equal(changedParts(now, site), 1);
  const todo = untranslated(now, site);
  assert.equal(todo.length, 1);
  assert.equal(todo[0].ru, ru);
  assert.equal(todo[0].was.es, day.paragraphs[0].es);
  // A text about something else has nothing to start from.
  assert.equal(untranslated({ ...site, title: { ru: "Совсем другое" } }, site)[0].was, null);
  assert.deepEqual(untranslated(site, site), []);
});

test("the same words in two places are translated once, also in parts", () => {
  const site = article();
  const done = { ...all("Общий"), de: undefined };
  const now = shareTranslations({ ...site, title: { ru: "Общий" }, metaTitle: done, intro: { ru: "Описание" }, ctaText: { ru: "Общий", de: "Allgemein" } }, site);
  assert.deepEqual(now.title, { ...all("Общий"), de: "Allgemein" });
  assert.equal(now.metaTitle.de, "Allgemein");
  assert.equal(now.intro.es, "Описание es"); // known from the site
  assert.deepEqual(untranslated(now, site), []);
  assert.equal(shareTranslations({ ...site, title: { ru: "Новое" } }, site).title.es, undefined);
  // A complete translation of its own is not replaced.
  assert.equal(shareTranslations({ ...site, title: { ...all("Описание"), es: "Mi" } }, site).title.es, "Mi");
});

test("changes are counted as the owner sees them", () => {
  const a = article();
  const [x, y, z] = a.blocks;
  assert.equal(changedParts(a, article()), 0);
  assert.equal(changedParts({ ...a, blocks: [y, x, z] }, a), 1);
  assert.equal(changedParts({ ...a, blocks: [x, y] }, a), 1);
  assert.equal(changedParts({ ...a, blocks: [x, { ...y, photo: { code: "H-1" } }, z], tips: [] }, a), 2);
  assert.equal(sameArticle(a, { ...a, photo: null }), false);
  // Field order in the storage does not matter.
  const turned = (v) => (Array.isArray(v) ? v.map(turned) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).reverse().map(([k, w]) => [k, turned(w)])) : v);
  assert.equal(sameArticle(a, turned(a)), true);
  assert.equal(changedParts(turned(a), a), 0);
});

test("lines typed again keep their translations, also when moved or doubled", () => {
  const old = [all("Один"), all("Два")];
  assert.deepEqual(withLines(old, ["Два", " ", "Три", "Один", "Один"]), [old[1], { ru: "Три" }, old[0], { ru: "Один" }]);
});

test("a translation that lost a figure or a link is noticed, formats of numbers are not", () => {
  assert.deepEqual(lostIn("7 ночей за 1\u00a0281 €, скидка 2,5%", "7 nights for €1,281, 2.5% off"), []);
  assert.deepEqual(lostIn("От 50 €", "From €60"), ["figures"]);
  assert.deepEqual(lostIn("Читайте [гид](/guias/a-2)", "Read [the guide](/guias/a-2)"), []);
  assert.deepEqual(lostIn("Читайте [гид](/guias/a-2)", "Read the guide"), ["links"]);
  assert.equal(brokenLink("[слова](/rutas/a) и еще (в скобках)"), false);
  for (const s of ["[слова] (/rutas/a)", "[слова](rutas/a)", "[x](https://example.com)", "https://example.com"]) assert.equal(brokenLink(s), true, s);
});

test("the checks accept every text the site has now", () => {
  for (const r of ROUTE_PAGES) for (const { text } of textsOfArticle(articleFromRoute(r))) assert.equal(brokenLink(text.ru), false, text.ru);
});

test("long translations go in parts, none is lost", () => {
  const items = [2000, 1000, 100, 3000, 50].map((n, i) => ({ ru: String(i).repeat(n), kind: "text", was: null }));
  const parts = portions(items);
  assert.deepEqual(parts.map((p) => p.length), [1, 2, 1, 1]);
  assert.deepEqual(parts.flat(), items);
  assert.deepEqual(portions([]), []);
  const many = Array.from({ length: 95 }, (_, i) => ({ ru: `п${i}`, kind: "text", was: null }));
  const small = portions(many);
  assert.deepEqual(small.map((p) => p.length), [40, 40, 15]);
  for (const p of small) cleanArticleTranslation({ lang: "de", texts: p.map(({ ru, kind }) => ({ ru, kind })) });
});

test("translation: checked request, answers in the asked order, an incomplete one is refused", async () => {
  const good = { lang: "de", texts: [{ ru: "Один", kind: "title" }, { ru: "Два", kind: "text", was: { ru: "Двa", text: "Zwei" } }] };
  for (const bad of [{ ...good, lang: "ru" }, { ...good, lang: "constructor" }, { ...good, texts: [] }, { ...good, texts: [{ ru: " ", kind: "text" }] }, { ...good, texts: [{ ru: "x", kind: "poem" }] }, { ...good, texts: Array(20).fill({ ru: "я".repeat(2000), kind: "text" }) }]) {
    assert.throws(() => cleanArticleTranslation(bad), { code: "bad_texts" });
  }
  let sent;
  const client = (items) => ({ messages: { parse: async (r) => { sent = r; return { parsed_output: { items } }; } } });
  const request = cleanArticleTranslation(good);
  assert.deepEqual(await translateArticleTexts(request, { client: client([{ n: 1, text: "Zwei!" }, { n: 0, text: " Eins " }]) }), ["Eins", "Zwei!"]);
  assert.match(sent.messages[0].content, /German/);
  assert.match(sent.messages[0].content, /"text":"Zwei"/);
  await assert.rejects(translateArticleTexts(request, { client: client([{ n: 0, text: "Eins" }]) }), /incomplete/);
});
