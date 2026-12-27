// Daily cron (see vercel.json): asks guests to rate the trip (0-10) and leave
// a Google review, and reminds guests who have not signed their contract yet.
// Vercel sends "Authorization: Bearer $CRON_SECRET" on cron invocations (GET).
// POST is the guest's answer from the /review page (signed token, no login):
// one function for both, the Vercel Hobby plan allows 12 in total.
import { createBlobStore } from "./_lib/store.js";
import { postToResend } from "./_lib/email.js";
import { buildCommentEmail, createReviewAnswerHandler, runReviewRequests } from "./_lib/review.js";
import { ownerTo } from "./_lib/vehicles.js";
import { vehicleOf } from "../shared/vehicles.js";
import { createContractStore, runDocsPurge } from "./_lib/contracts.js";
import { createPlacesUgc, createUgcStore } from "./_lib/places-ugc.js";
import { runSesChecks, sesClientFromEnv } from "./_lib/ses.js";
import { sendSesProblemEmail } from "./_lib/contract-email.js";
import { getSigningProvider } from "./_lib/signing-provider.js";
import { runContractReminders } from "./_lib/contract-auto.js";
import { sendUnsignedSoonEmail, schedulePickupAlert } from "./_lib/contract-email.js";

const reviewAnswer = createReviewAnswerHandler({
  store: createBlobStore(),
  secret: process.env.MANAGE_BOOKING_SECRET,
  sendOwner: (booking, nps, opts = {}) =>
    postToResend(buildCommentEmail(booking, nps, { ...opts, to: ownerTo(vehicleOf(booking), process.env.OWNER_EMAIL) })),
});

export default async function handler(req, res) {
  if (req.method === "POST") return reviewAnswer(req, res);
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ error: "unauthorized" });
  }
  try {
    const result = await runReviewRequests({
      store: createBlobStore(),
      send: (body) => postToResend(body),
      nowMs: Date.now(),
      mode: process.env.REVIEW_EMAILS_MODE || "off",
      testTo: process.env.REVIEW_TEST_TO,
      testLang: process.env.REVIEW_TEST_LANG || "ru",
      secret: process.env.MANAGE_BOOKING_SECRET,
      excludeEmails: (process.env.REVIEW_EXCLUDE_EMAILS || "").split(","),
    });
    console.log("review-requests:", JSON.stringify(result));
    // Same daily run: remind guests who have not signed their contract yet.
    let contracts = null;
    try {
      contracts = await runContractReminders({
        store: createContractStore(),
        provider: getSigningProvider(),
        sendOwner: (rows) => sendUnsignedSoonEmail(rows),
        schedulePickupAlert: (c, at) => schedulePickupAlert(c, at),
        nowMs: Date.now(),
      });
      console.log("contract-reminders:", JSON.stringify(contracts));
    } catch (err) {
      console.error("contract-reminders failed:", err.message);
    }
    // Same daily run: delete document photos past their retention (privacy policy).
    let docs = null;
    try {
      docs = await runDocsPurge({ store: createContractStore(), nowMs: Date.now() });
      console.log("docs-purge:", JSON.stringify(docs));
    } catch (err) {
      console.error("docs-purge failed:", err.message);
    }
    // Same daily run: delete rejected guest places and reviews past their retention (privacy policy).
    let ugc = null;
    try {
      ugc = await createPlacesUgc({ store: createUgcStore() }).purgeRejected();
      console.log("places-ugc-purge:", JSON.stringify(ugc));
    } catch (err) {
      console.error("places-ugc-purge failed:", err.message);
    }
    // Same daily run: how the Interior Ministry processed the rentals reported after signing.
    let mir = null;
    try {
      mir = await runSesChecks({ store: createContractStore(), ses: sesClientFromEnv(), notify: (c, rec) => sendSesProblemEmail(c, rec), nowMs: Date.now() });
      console.log("ses-checks:", JSON.stringify(mir));
    } catch (err) {
      console.error("ses-checks failed:", err.message);
    }
    return res.status(200).json({ ...result, contracts, docs, ugc, mir });
  } catch (err) {
    console.error("review-requests failed:", err.message);
    return res.status(500).json({ error: "failed" });
  }
}
