// Post-trip email: "how likely are you to recommend us? 0-10" (11 links) and
// the Google review link. Each link opens /review on the site with a signed
// token of the booking (purpose "review", see ./token.js), so a score can only
// be written for the booking the email was sent for. The page then POSTs the
// score (and, for 0-8, an optional "what to improve" note that goes to the
// owner) to /api/review-requests. Pure logic here; api/review-requests.js wires it.
import { siteUrl, manageBookingUrl, esc } from "./email.js";
import { issueToken, verifyToken } from "./token.js";
import { StoreConflictError } from "./store.js";
import { EMAIL_TEXT, reviewBranch, reviewLang } from "../../shared/review-texts.js";

// Same link as GOOGLE_REVIEW_URL in src/lib/constants.ts.
export const GOOGLE_REVIEW_URL = "https://g.page/r/CZURsHE9aJOhEBM/review";

const FROM = "Camper Retreat VLC <info@campervlc.com>";
const REPLY_TO = "info@campervlc.com";
const WINDOW_DAYS = 3; // tolerate a few missed cron runs, never go further back

/** The rating links in the email work this long after it was sent. */
export const REVIEW_TOKEN_TTL_MS = 120 * 86_400_000;
/** Booking id of the sample sent in test mode: scores for it are never stored. */
export const SAMPLE_BOOKING_ID = "review-sample";
/** At most this many "what to improve" notes per booking reach the owner's inbox. */
export const MAX_COMMENTS = 5;
export const MAX_COMMENT_LENGTH = 2000;

function isoDay(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Bookings whose trip ended yesterday (or up to WINDOW_DAYS ago) and were never asked. */
export function selectReviewCandidates(bookings, nowMs, { excludeEmails = [] } = {}) {
  const today = isoDay(nowMs);
  const oldest = isoDay(nowMs - WINDOW_DAYS * 86_400_000);
  const excluded = new Set(excludeEmails.map((e) => e.trim().toLowerCase()).filter(Boolean));
  return bookings.filter(
    (b) =>
      b.status === "confirmed" &&
      b.guestEmail &&
      b.endDate < today &&
      b.endDate >= oldest &&
      !b.reviewRequestedAt &&
      !b.skipReviewRequest &&
      !excluded.has(String(b.guestEmail).trim().toLowerCase()),
  );
}

export function issueReviewToken(bookingId, nowMs, secret) {
  return issueToken(bookingId, nowMs, secret, "review", REVIEW_TOKEN_TTL_MS);
}

/** Page the score buttons open: /review?t=<token>&s=<0..10>&lang=<xx>. */
export function reviewLink(token, score, lang) {
  return `${siteUrl()}/review?t=${encodeURIComponent(token)}&s=${score}&lang=${reviewLang(lang)}`;
}

function fill(text, vars) {
  return text.replace(/\{(\w+)\}/g, (_, k) => esc(vars[k] ?? ""));
}

function scoreButtons(token, lang) {
  const cell = (n) =>
    `<td style="padding:1px"><a href="${esc(reviewLink(token, n, lang))}" style="display:block;width:24px;padding:9px 0;text-align:center;border:1px solid #d1d5db;border-radius:6px;color:#111;background:#fff;text-decoration:none;font:600 14px Arial,sans-serif">${n}</a></td>`;
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:8px 0"><tr>${Array.from({ length: 11 }, (_, n) => cell(n)).join("")}</tr></table>`;
}

/**
 * @param booking  needs guestFirstName, bookingRef, guestEmail, language
 * @param token    signed review token of the booking; without it the email
 *                 has no score buttons (only the Google link), e.g. when the
 *                 signing secret is missing.
 */
export function buildReviewEmail(booking, { to, token } = {}) {
  const lang = reviewLang(booking.language);
  const t = EMAIL_TEXT[lang];
  const manage = manageBookingUrl(booking.bookingRef);
  const score = token
    ? `
      <p style="margin-top:20px"><strong>${esc(t.question)}</strong></p>
      ${scoreButtons(token, lang)}
      <p style="color:#666;font-size:12px;margin-top:0">${esc(t.low)} · ${esc(t.high)}<br />${esc(t.hint)}</p>`
    : "";
  return {
    from: FROM,
    to: to || booking.guestEmail,
    reply_to: REPLY_TO,
    subject: t.subject,
    html: `
      <p>${fill(t.hi, { name: booking.guestFirstName || "" })}</p>
      <p>${esc(t.thanks)}</p>
      ${score}
      <p style="margin-top:20px">${esc(t.googleAsk)}</p>
      <p><a href="${GOOGLE_REVIEW_URL}" style="display:inline-block;background:#f59e0b;color:#111;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">${esc(t.googleBtn)}</a></p>
      <p>${esc(t.reply)}</p>
      <p style="color:#666;font-size:12px">${esc(t.booking)} ${esc(booking.bookingRef)} · <a href="${manage}">${esc(siteUrl())}/manage-booking</a></p>
      <p>Camper Retreat VLC</p>
    `,
  };
}

/** Email to the owner with a guest's "what to improve" note. */
export function buildCommentEmail(booking, nps, { to, sample = false } = {}) {
  const name = [booking.guestFirstName, booking.guestLastName].filter(Boolean).join(" ");
  const score = Number.isInteger(nps.score) ? `${nps.score}/10` : "без оценки";
  return {
    from: FROM,
    to,
    reply_to: booking.guestEmail || REPLY_TO,
    subject: `${sample ? "[ТЕСТ] " : ""}Отзыв гостя ${score}: ${booking.bookingRef || ""}`.replace(/[\r\n]/g, " "),
    html: `
      <p><strong>${esc(name || "Гость")}</strong>, бронь ${esc(booking.bookingRef || "")} (${esc(booking.startDate || "")} → ${esc(booking.endDate || "")})</p>
      <p>Оценка «порекомендуете ли нас другу»: <strong>${esc(score)}</strong></p>
      <p>Что улучшить:</p>
      <blockquote style="border-left:3px solid #ddd;margin:0;padding:4px 12px;white-space:pre-wrap">${esc(nps.comment || "")}</blockquote>
      <p style="color:#666;font-size:12px">${booking.guestEmail ? "Ответ на это письмо уйдёт гостю. " : ""}Все оценки: админка, раздел «Оценки гостей».</p>
    `,
  };
}

/**
 * mode: "off" (default) does nothing, "test" sends one sample to testTo and
 * touches no booking, "live" sends to guests and records reviewRequestedAt.
 */
export async function runReviewRequests({ store, send, nowMs, mode = "off", testTo, testLang = "ru", excludeEmails = [], secret }) {
  const tokenFor = (id) => {
    try {
      return issueReviewToken(id, nowMs, secret);
    } catch {
      return null; // no secret: the email still goes out, without the score buttons
    }
  };
  if (mode === "test") {
    if (!testTo) return { mode, sent: 0, note: "REVIEW_TEST_TO not set" };
    const sample = { id: SAMPLE_BOOKING_ID, guestFirstName: "Test", bookingRef: "CVLC-TEST", language: testLang };
    await send(buildReviewEmail(sample, { to: testTo, token: tokenFor(SAMPLE_BOOKING_ID) }));
    return { mode, sent: 1, sample: true };
  }
  if (mode !== "live") return { mode: "off", sent: 0 };

  const candidates = selectReviewCandidates(await store.listBookings(), nowMs, { excludeEmails });
  let sent = 0;
  const failed = [];
  for (const c of candidates) {
    const read = await store.getBooking(c.id);
    if (!read || read.booking.reviewRequestedAt) continue;
    const claimed = { ...read.booking, reviewRequestedAt: new Date(nowMs).toISOString() };
    try {
      // Claim first (etag-guarded) so two overlapping runs cannot both send.
      await store.saveBooking(claimed, { etag: read.etag });
    } catch (err) {
      failed.push({ ref: c.bookingRef, step: "claim", error: String(err.message) });
      continue;
    }
    try {
      await send(buildReviewEmail(claimed, { token: tokenFor(claimed.id) }));
      sent++;
    } catch (err) {
      failed.push({ ref: c.bookingRef, step: "send", error: String(err.message) });
      const { reviewRequestedAt, ...rest } = claimed; // release so tomorrow retries
      await store.saveBooking(rest).catch(() => {});
    }
  }
  return { mode, candidates: candidates.length, sent, failed };
}

function parseScore(v) {
  if (typeof v === "string" && /^\d{1,2}$/.test(v)) v = Number(v);
  return Number.isInteger(v) && v >= 0 && v <= 10 ? v : null;
}

/**
 * Stores a guest's answer on the booking (booking.nps) and returns
 * { status, body } for the HTTP reply.
 * - token:   signed review token from the email link (required)
 * - score:   0..10, optional when only a comment is sent
 * - comment: "what to improve", optional; sent to the owner via sendOwner
 */
export async function recordReview({ store, secret, nowMs, token, score, comment, sendOwner = async () => {} }) {
  const bookingId = verifyToken(token, nowMs, secret, "review");
  if (!bookingId) return { status: 401, body: { error: "bad_token" } };
  const hasScore = score !== undefined && score !== null && score !== "";
  const n = hasScore ? parseScore(score) : null;
  if (hasScore && n === null) return { status: 400, body: { error: "bad_score" } };
  const note = typeof comment === "string" ? comment.trim().slice(0, MAX_COMMENT_LENGTH) : "";
  if (!hasScore && !note) return { status: 400, body: { error: "empty" } };
  const at = new Date(nowMs).toISOString();

  // The sample from test mode: nothing is stored, a note still reaches the owner.
  if (bookingId === SAMPLE_BOOKING_ID) {
    if (note) await sendOwner({ id: bookingId, bookingRef: "CVLC-TEST", guestFirstName: "Test" }, { score: n, comment: note }, { sample: true }).catch((err) => console.error("review sample email failed:", err.message));
    return { status: 200, body: { ok: true, sample: true, score: n, branch: reviewBranch(n) } };
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    const read = await store.getBooking(bookingId);
    if (!read) return { status: 404, body: { error: "not_found" } };
    const prev = read.booking.nps || {};
    const nps = { ...prev };
    if (hasScore) Object.assign(nps, { score: n, at });
    if (note) {
      if ((prev.commentsSent || 0) >= MAX_COMMENTS) return { status: 429, body: { error: "too_many" } };
      Object.assign(nps, { comment: note, commentAt: at, commentsSent: (prev.commentsSent || 0) + 1 });
    }
    const next = { ...read.booking, nps };
    try {
      await store.saveBooking(next, { etag: read.etag });
    } catch (err) {
      if (err instanceof StoreConflictError) continue;
      throw err;
    }
    if (note) {
      // Saved already (the owner also sees it in the admin): a failed email is only logged.
      await sendOwner(next, nps).catch((err) => console.error("review comment email failed:", next.bookingRef, err.message));
    }
    const s = Number.isInteger(nps.score) ? nps.score : null;
    return { status: 200, body: { ok: true, score: s, branch: reviewBranch(s) } };
  }
  return { status: 409, body: { error: "busy" } };
}

/** POST /api/review-requests { token, score?, comment? } from the /review page. */
export function createReviewAnswerHandler({ store, secret, sendOwner, now = () => Date.now() }) {
  return async function reviewAnswer(req, res) {
    res.setHeader?.("Cache-Control", "no-store");
    if (req.method !== "POST") return res.status(405).json({ error: "method_not_allowed" });
    let body = req.body || {};
    if (typeof body === "string") {
      try {
        body = JSON.parse(body);
      } catch {
        return res.status(400).json({ error: "bad_json" });
      }
    }
    try {
      const r = await recordReview({ store, secret, nowMs: now(), token: body.token, score: body.score, comment: body.comment, sendOwner });
      return res.status(r.status).json(r.body);
    } catch (err) {
      console.error("review answer failed:", err.message);
      return res.status(500).json({ error: "failed" });
    }
  };
}

/** Rows for the admin list "Оценки гостей": newest answer first. */
export function reviewRows(bookings) {
  return bookings
    .filter((b) => b.nps && (Number.isInteger(b.nps.score) || b.nps.comment))
    .map((b) => ({
      id: b.id,
      bookingRef: b.bookingRef || "",
      guestName: [b.guestFirstName, b.guestLastName].filter(Boolean).join(" "),
      startDate: b.startDate || null,
      endDate: b.endDate || null,
      score: Number.isInteger(b.nps.score) ? b.nps.score : null,
      at: b.nps.at || b.nps.commentAt || null,
      comment: b.nps.comment || "",
      commentAt: b.nps.commentAt || null,
    }))
    .sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")));
}
