// Wires the contract handlers to the real Blob store, Resend and the site.
import { createContractStore } from "./contracts.js";
import { createContractHandlers } from "./contract-handlers.js";
import { sesClientFromEnv } from "./ses.js";
import Stripe from "stripe";

// Card of a site booking for the rental register: brand, last 4 digits, expiry, holder (never the full number).
const stripe = process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: "2025-06-30.basil" }) : null;
async function cardOf(paymentIntentId) {
  if (!stripe || !paymentIntentId) return null;
  const pi = await stripe.paymentIntents.retrieve(paymentIntentId, { expand: ["latest_charge"] });
  const ch = pi.latest_charge && typeof pi.latest_charge === "object" ? pi.latest_charge : null;
  const card = ch?.payment_method_details?.card;
  if (!card) return null;
  return { brand: card.brand, last4: card.last4, expMonth: card.exp_month, expYear: card.exp_year, holder: ch.billing_details?.name || "" };
}
import { cancelPickupAlert, schedulePickupAlert, sendCodeEmail, sendSignedEmails, sendSubmittedEmail, signingLink, sendSesProblemEmail } from "./contract-email.js";
import { createManagerStore } from "./managers.js";
import { createActaStore } from "./actas.js";
import { extractDocFields } from "./doc-extract.js";
import { sendGuestMessage } from "./guest-message.js";
import { getSigningProvider } from "./signing-provider.js";
import { esc, postToResend, siteUrl } from "./email.js";
import { authSecret } from "./auth-secret.js";
import { contractKeys, createDiscountRegistry } from "./member-discount.js";
import { contractPdfPathOf } from "./contracts.js";
import { createBlobStore } from "./store.js";
import { createBlockStore } from "./blocks.js";
import { activeHoldDays } from "./holds.js";
import { createImportStore, gmailScript, importKey } from "./yescapa-import.js";

async function loadBasePdf(contract) {
  const res = await fetch(`${siteUrl()}${contractPdfPathOf(contract)}`);
  if (!res.ok) throw new Error(`Base contract PDF not available (${res.status})`);
  return new Uint8Array(await res.arrayBuffer());
}

/**
 * The first-booking discount is per person. The booking form only knows a name,
 * phone and email; the contract adds the ID/passport and licence numbers. If
 * this booking had the discount and the same document already had it on
 * another booking, the owner is told how much to claim.
 */
async function checkMemberDiscount(contract) {
  if (!contract.bookingRef || !contract.signed?.data) return;
  const ref = contract.bookingRef.trim().toUpperCase();
  const booking = (await createBlobStore().listBookings()).find((b) => b.bookingRef === ref);
  if (!booking?.memberDiscount || booking.status === "cancelled") return;
  const clashes = await createDiscountRegistry({ secret: authSecret() }).markUsed(contractKeys(contract.signed.data), {
    bookingId: booking.id,
  });
  if (!clashes.length) return;
  const what = [...new Set(clashes.map((c) => ({ doc: "ID/passport", licence: "driving licence", name: "full name", phone: "phone" })[c.key.split(":")[0]] || c.key.split(":")[0]))];
  await postToResend({
    from: "Camper Retreat VLC <info@campervlc.com>",
    to: process.env.OWNER_EMAIL,
    subject: `First-booking discount reused: ${booking.bookingRef}`,
    html: `<p>The guest of booking <strong>${esc(booking.bookingRef)}</strong> (${esc(booking.guestFirstName)} ${esc(booking.guestLastName)}, ${esc(booking.startDate)} → ${esc(booking.endDate)}) got the 5% first-booking discount, but the contract they just signed has the same <strong>${esc(what.join(", "))}</strong> as an earlier booking that already had it.</p>
      <p>The discount is meant once per person: you may ask the guest for the difference (5% of the booking).</p>`,
  });
}

export const contractHandlers = createContractHandlers({
  store: createContractStore(),
  managers: createManagerStore(),
  provider: getSigningProvider(),
  sendCode: (contract, code) => sendCodeEmail(contract, code),
  sendSigned: (contract, pdf, token) =>
    sendSignedEmails(contract, pdf, { link: token ? signingLink(token, contract.language) : null }),
  sendMessage: sendGuestMessage,
  loadBasePdf,
  listBookings: () => createBlobStore().listBookings(),
  bookings: createBlobStore(),
  blocks: createBlockStore(),
  heldDays: (vehicleId) => activeHoldDays(Date.now(), { vehicleId }),
  onSigned: checkMemberDiscount,
  onSubmitted: async (contract) => {
    await cancelPickupAlert(contract).catch(() => {});
    await sendSubmittedEmail(contract);
  },
  onCancelled: (contract) => cancelPickupAlert(contract),
  schedulePickupAlert: (contract, at) => schedulePickupAlert(contract, at),
  // Interior Ministry report after the countersignature; off until SES_WS_USER / SES_WS_PASSWORD are set.
  ses: sesClientFromEnv(),
  cardOf,
  onSesProblem: (contract, ses) => sendSesProblemEmail(contract, ses),
  actas: createActaStore(),
  loadDiagram: async (vehicle) => {
    const res = await fetch(`${siteUrl()}${vehicle.diagram.path}`);
    if (!res.ok) throw new Error(`Diagram not available (${res.status})`);
    return new Uint8Array(await res.arrayBuffer());
  },
  // Document recognition runs only with an Anthropic API key in the environment.
  extractDocs: process.env.ANTHROPIC_API_KEY ? (docs) => extractDocFields(docs) : null,
  imports: createImportStore(),
  importSetup: () => {
    const key = importKey();
    return key ? { key, script: gmailScript(`${siteUrl()}/api/contract?scope=import`, key) } : null;
  },
  adminToken: process.env.ADMIN_TOKEN,
  sessionSecret: authSecret(),
  secret: process.env.CONTRACT_SECRET || process.env.ADMIN_TOKEN,
});
