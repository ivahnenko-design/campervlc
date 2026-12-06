import { test } from "node:test";
import assert from "node:assert/strict";
import { createMemoryStore } from "./store.js";
import { selectReviewCandidates, runReviewRequests, buildReviewEmail } from "./review.js";

const NOW = Date.UTC(2026, 10, 20, 8, 0); // 2026-11-20
const b = (o) => ({ id: o.ref, bookingRef: o.ref, status: "confirmed", guestEmail: `${o.ref}@x.com`, guestFirstName: "Ana", endDate: "2026-11-19", ...o });

test("selects only finished, confirmed, unasked, non-excluded trips in the window", () => {
  const list = [
    b({ ref: "ok" }),
    b({ ref: "today", endDate: "2026-11-20" }),
    b({ ref: "old", endDate: "2026-11-10" }),
    b({ ref: "cancelled", status: "cancelled" }),
    b({ ref: "asked", reviewRequestedAt: "2026-11-19T08:00:00Z" }),
    b({ ref: "skip", skipReviewRequest: true }),
    b({ ref: "ex", guestEmail: "Done@Reviewed.com" }),
  ];
  const got = selectReviewCandidates(list, NOW, { excludeEmails: ["done@reviewed.com"] });
  assert.deepEqual(got.map((x) => x.id), ["ok"]);
});

test("off and test modes never touch bookings", async () => {
  const store = createMemoryStore([b({ ref: "ok" })]);
  const sent = [];
  const send = async (m) => sent.push(m);
  assert.equal((await runReviewRequests({ store, send, nowMs: NOW })).sent, 0);
  const t = await runReviewRequests({ store, send, nowMs: NOW, mode: "test", testTo: "me@x.com" });
  assert.equal(t.sent, 1);
  assert.equal(sent[0].to, "me@x.com");
  assert.equal((await store.getBooking("ok")).booking.reviewRequestedAt, undefined);
});

test("live mode sends once and records the flag", async () => {
  const store = createMemoryStore([b({ ref: "ok" })]);
  const sent = [];
  const send = async (m) => sent.push(m);
  const r1 = await runReviewRequests({ store, send, nowMs: NOW, mode: "live" });
  const r2 = await runReviewRequests({ store, send, nowMs: NOW, mode: "live" });
  assert.equal(r1.sent, 1);
  assert.equal(r2.sent, 0);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "ok@x.com");
});

test("a failed send releases the claim so the next run retries", async () => {
  const store = createMemoryStore([b({ ref: "ok" })]);
  const r = await runReviewRequests({ store, send: async () => { throw new Error("boom"); }, nowMs: NOW, mode: "live" });
  assert.equal(r.sent, 0);
  assert.equal(r.failed.length, 1);
  assert.equal((await store.getBooking("ok")).booking.reviewRequestedAt, undefined);
});

test("email escapes the name and carries the review link", () => {
  const m = buildReviewEmail({ guestFirstName: "<b>", bookingRef: "CVLC-1", guestEmail: "a@b.c" });
  assert.ok(!m.html.includes("<b>"));
  assert.ok(m.html.includes("g.page/r/CZURsHE9aJOhEBM/review"));
});

// ---- Rating 0-10 ("would you recommend us?") ----
import { recordReview, issueReviewToken, reviewRows, SAMPLE_BOOKING_ID, MAX_COMMENTS, REVIEW_TOKEN_TTL_MS, createReviewAnswerHandler } from "./review.js";
import { issueToken } from "./token.js";
import { reviewBranch, reviewLang, EMAIL_TEXT, PAGE_TEXT, CONFIRMATION_LINE, REVIEW_LANGS } from "../../shared/review-texts.js";

const SECRET = "test-secret";

test("email has 11 signed score links in the guest's language", () => {
  const token = issueReviewToken("ok", NOW, SECRET);
  const m = buildReviewEmail({ id: "ok", guestFirstName: "Ana", bookingRef: "CVLC-1", guestEmail: "a@b.c", language: "ru" }, { token });
  const links = [...m.html.matchAll(/\/review\?t=([^&"]+)&amp;s=(\d+)&amp;lang=ru/g)];
  assert.deepEqual(links.map((l) => Number(l[2])), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.ok(links.every((l) => decodeURIComponent(l[1]) === token));
  assert.equal(m.subject, EMAIL_TEXT.ru.subject);
  assert.ok(m.html.includes(EMAIL_TEXT.ru.question));
  assert.ok(m.html.includes("g.page/r/CZURsHE9aJOhEBM/review"));
});

test("email without a token still goes out, without score buttons; unknown language falls back to English", () => {
  const m = buildReviewEmail({ guestFirstName: "Ana", bookingRef: "CVLC-1", guestEmail: "a@b.c", language: "fr" });
  assert.ok(!m.html.includes("/review?t="));
  assert.equal(m.subject, EMAIL_TEXT.en.subject);
});

test("live run signs a link for each booking; test run signs the sample", async () => {
  const store = createMemoryStore([b({ ref: "ok", language: "es" })]);
  const sent = [];
  await runReviewRequests({ store, send: async (m) => sent.push(m), nowMs: NOW, mode: "live", secret: SECRET });
  await runReviewRequests({ store, send: async (m) => sent.push(m), nowMs: NOW, mode: "test", testTo: "me@x.com", secret: SECRET });
  const tok = (html) => decodeURIComponent(html.match(/\/review\?t=([^&"]+)/)[1]);
  assert.equal((await recordReview({ store, secret: SECRET, nowMs: NOW, token: tok(sent[0].html), score: 7 })).status, 200);
  const sample = await recordReview({ store, secret: SECRET, nowMs: NOW, token: tok(sent[1].html), score: 10 });
  assert.equal(sample.body.sample, true);
  assert.equal((await store.getBooking("ok")).booking.nps.score, 7);
});

test("signature: forged, other-purpose, expired or tampered tokens are refused", async () => {
  const store = createMemoryStore([b({ ref: "ok" }), b({ ref: "other" })]);
  const good = issueReviewToken("ok", NOW, SECRET);
  const [payload, sig] = good.split(".");
  const swapped = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(payload, "base64url").toString()), b: "other" })).toString("base64url");
  const bad = [
    issueReviewToken("ok", NOW, "another-secret"),
    issueToken("ok", NOW, SECRET, "manage"), // a manage-booking token is not a review token
    `${swapped}.${sig}`,
    "garbage",
    undefined,
  ];
  for (const token of bad) {
    const r = await recordReview({ store, secret: SECRET, nowMs: NOW, token, score: 10 });
    assert.equal(r.status, 401);
  }
  const late = await recordReview({ store, secret: SECRET, nowMs: NOW + REVIEW_TOKEN_TTL_MS + 1, token: good, score: 10 });
  assert.equal(late.status, 401);
  assert.equal((await store.getBooking("other")).booking.nps, undefined);
  assert.equal((await store.getBooking("ok")).booking.nps, undefined);
});

test("records the score on the booking; a later click replaces it; bad scores are refused", async () => {
  const store = createMemoryStore([b({ ref: "ok" })]);
  const token = issueReviewToken("ok", NOW, SECRET);
  for (const score of [-1, 11, 7.5, "x", "11"]) {
    assert.equal((await recordReview({ store, secret: SECRET, nowMs: NOW, token, score })).status, 400);
  }
  assert.equal((await recordReview({ store, secret: SECRET, nowMs: NOW, token })).status, 400);
  const r1 = await recordReview({ store, secret: SECRET, nowMs: NOW, token, score: "6" });
  assert.deepEqual(r1, { status: 200, body: { ok: true, score: 6, branch: "improve" } });
  const r2 = await recordReview({ store, secret: SECRET, nowMs: NOW + 1000, token, score: 9 });
  assert.equal(r2.body.branch, "promoter");
  const saved = (await store.getBooking("ok")).booking;
  assert.equal(saved.nps.score, 9);
  assert.equal(saved.nps.at, new Date(NOW + 1000).toISOString());
  assert.equal(saved.status, "confirmed"); // the rest of the booking is untouched
});

test("branch: 9-10 asks for the Google review, 0-8 asks what to improve", () => {
  assert.deepEqual([0, 6, 7, 8, 9, 10].map(reviewBranch), ["improve", "improve", "improve", "improve", "promoter", "promoter"]);
  assert.equal(reviewBranch(null), "improve");
  assert.equal(reviewLang("de-DE"), "de");
  assert.equal(reviewLang(undefined), "en");
});

test("a comment is stored and sent to the owner; at most MAX_COMMENTS emails per booking", async () => {
  const store = createMemoryStore([b({ ref: "ok" })]);
  const token = issueReviewToken("ok", NOW, SECRET);
  const mails = [];
  const sendOwner = async (booking, nps) => mails.push({ ref: booking.bookingRef, ...nps });
  await recordReview({ store, secret: SECRET, nowMs: NOW, token, score: 5 });
  const r = await recordReview({ store, secret: SECRET, nowMs: NOW, token, comment: "  The fridge <b>was</b> warm  ", sendOwner });
  assert.equal(r.status, 200);
  assert.equal(r.body.score, 5);
  assert.equal(mails[0].comment, "The fridge <b>was</b> warm");
  assert.equal(mails[0].score, 5);
  for (let i = 1; i < MAX_COMMENTS; i++) await recordReview({ store, secret: SECRET, nowMs: NOW, token, comment: `note ${i}`, sendOwner });
  const over = await recordReview({ store, secret: SECRET, nowMs: NOW, token, comment: "one more", sendOwner });
  assert.equal(over.status, 429);
  assert.equal(mails.length, MAX_COMMENTS);
});

test("a failed owner email does not lose the comment", async () => {
  const store = createMemoryStore([b({ ref: "ok" })]);
  const token = issueReviewToken("ok", NOW, SECRET);
  const r = await recordReview({ store, secret: SECRET, nowMs: NOW, token, score: 3, comment: "late pickup", sendOwner: async () => { throw new Error("resend down"); } });
  assert.equal(r.status, 200);
  assert.equal((await store.getBooking("ok")).booking.nps.comment, "late pickup");
});

test("the test-mode sample is never stored; its comment still reaches the owner", async () => {
  const store = createMemoryStore([]);
  const mails = [];
  const token = issueReviewToken(SAMPLE_BOOKING_ID, NOW, SECRET);
  const r = await recordReview({ store, secret: SECRET, nowMs: NOW, token, score: 4, comment: "test", sendOwner: async (bk, nps, o) => mails.push(o) });
  assert.equal(r.status, 200);
  assert.deepEqual(mails, [{ sample: true }]);
  assert.equal(store.rows.size, 0);
});

test("unknown booking -> 404; HTTP handler accepts only POST JSON", async () => {
  const store = createMemoryStore([]);
  const token = issueReviewToken("gone", NOW, SECRET);
  assert.equal((await recordReview({ store, secret: SECRET, nowMs: NOW, token, score: 9 })).status, 404);
  const handler = createReviewAnswerHandler({ store: createMemoryStore([b({ ref: "ok" })]), secret: SECRET, now: () => NOW });
  const res = () => ({ code: 0, body: null, headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(x) { this.body = x; return this; } });
  const get = res();
  await handler({ method: "GET" }, get);
  assert.equal(get.code, 405);
  const post = res();
  await handler({ method: "POST", body: JSON.stringify({ token: issueReviewToken("ok", NOW, SECRET), score: 10 }) }, post);
  assert.equal(post.code, 200);
  assert.equal(post.body.branch, "promoter");
});

test("admin rows: only answered bookings, newest first", () => {
  const rows = reviewRows([
    b({ ref: "a", nps: { score: 9, at: "2026-11-20T10:00:00Z" } }),
    b({ ref: "none" }),
    b({ ref: "c", nps: { score: 4, at: "2026-11-21T10:00:00Z", comment: "dirty", commentAt: "2026-11-21T10:01:00Z" } }),
  ]);
  assert.deepEqual(rows.map((r) => [r.bookingRef, r.score, r.comment]), [["c", 4, "dirty"], ["a", 9, ""]]);
});

test("texts exist in all 7 languages, without long dashes", () => {
  for (const lang of REVIEW_LANGS) {
    for (const dict of [EMAIL_TEXT[lang], PAGE_TEXT[lang], { line: CONFIRMATION_LINE[lang] }]) {
      assert.ok(dict, lang);
      for (const [k, v] of Object.entries(dict)) {
        assert.ok(typeof v === "string" && v.length > 0, `${lang}.${k}`);
        assert.ok(!/[—–]/.test(v), `long dash in ${lang}.${k}`);
      }
    }
    assert.deepEqual(Object.keys(EMAIL_TEXT[lang]), Object.keys(EMAIL_TEXT.en));
    assert.deepEqual(Object.keys(PAGE_TEXT[lang]), Object.keys(PAGE_TEXT.en));
  }
});
