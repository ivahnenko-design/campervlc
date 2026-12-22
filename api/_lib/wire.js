// Wires the manage-booking handlers to the real Stripe, Blob store, Yescapa
// feed and Resend. Tests build the same handlers with fakes instead.
import { createActaStore } from "./actas.js";
import Stripe from "stripe";
import { createBlobStore } from "./store.js";
import { loadBlockedDates } from "./availability.js";
import { activeHoldDays } from "./holds.js";
import { sendChangeEmails, siteUrl } from "./email.js";
import { createManageHandlers } from "./manage.js";
import { createPayHandler, payUrl } from "./balance.js";
import { syncContract } from "./booking-contract.js";
import { createContractStore } from "./contracts.js";
import { cancelPickupAlert } from "./contract-email.js";

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: "2025-06-30.basil" });
export const store = createBlobStore();

const tokenSecret = process.env.MANAGE_BOOKING_SECRET;

/** The contract of a changed booking gets its new dates, price and extras. */
export const contractFollows = (booking, change) =>
  syncContract(booking, { store: createContractStore(), actas: createActaStore(), cancelAlert: cancelPickupAlert, by: change?.by || "" });

/** Card payment of the balance: permanent link of a booking. */
export const payUrlOf = (booking) => payUrl(booking, { secret: tokenSecret, siteUrl });
export const pay = createPayHandler({ store, stripe, tokenSecret, siteUrl, now: () => Date.now() });

export const handlers = createManageHandlers({
  onChanged: contractFollows,
  store,
  stripe,
  tokenSecret,
  loadBlocked: ({ bookings, exceptBookingId, vehicleId }) => loadBlockedDates({ bookings, exceptBookingId, vehicleId }),
  heldDays: (vehicleId) => activeHoldDays(Date.now(), { vehicleId }),
  sendEmails: (booking, change) => sendChangeEmails(booking, change, { payUrl: payUrlOf(booking) }),
  now: () => Date.now(),
  siteUrl,
});
