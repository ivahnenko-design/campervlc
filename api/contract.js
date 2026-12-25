// One function serves several jobs (the Vercel Hobby plan allows 12 functions in total):
//  - ?scope=auth   guest accounts: email code, Google, passkeys, session (see _lib/auth-handlers.js)
//  - ?scope=import Yescapa booking emails from the owner's Gmail script (x-import-key)
//  - ?scope=admin&view=register  rental register for the police (RD 933/2021), incl. Stripe card data
//  - ?scope=places places and reviews added by guests on /mapa (see _lib/places-ugc-handlers.js)
//  - ?scope=promo  is a promo code valid? -> { pct } (the codes themselves never reach the browser)
//  - ?scope=admin  staff (site account in ADMIN_EMAILS / MANAGER_EMAILS, see _lib/staff.js)
//                  or the legacy x-admin-token header: contracts, bookings, Yescapa imports
//  - ?scope=acta   staff too: handover reports at pickup / return (see _lib/acta-handlers.js)
//  - ?scope=photo  public: photos of the camper cards uploaded in the admin (see _lib/fleet.js)
//  - otherwise     guest signing page /sign/:token: read, email code, sign
import { contractHandlers } from "./_lib/contract-wire.js";
import { actaHandler } from "./_lib/acta-wire.js";
import { authHandler } from "./_lib/auth-wire.js";
import { placesHandler } from "./_lib/places-ugc-wire.js";
import { promoPctAt } from "../shared/promo-codes.js";
import { createPhotoHandler } from "./_lib/fleet.js";
import { createImportHandler } from "./_lib/yescapa-import.js";

const importHandler = createImportHandler();
const photoHandler = createPhotoHandler();

function promoHandler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  return res.status(200).json({ pct: promoPctAt(req.query?.code) });
}

export default function handler(req, res) {
  if (req.query?.scope === "auth") return authHandler(req, res);
  if (req.query?.scope === "places") return placesHandler(req, res);
  if (req.query?.scope === "photo") return photoHandler(req, res);
  if (req.query?.scope === "promo") return promoHandler(req, res);
  if (req.query?.scope === "import") return importHandler(req, res);
  if (req.query?.scope === "acta") return actaHandler(req, res);
  // Legacy admin calls carry only the header; the kiosk (guest page on the staff
  // device) carries the header and a contract token, and goes to the guest handler.
  const isAdmin =
    req.query?.scope === "admin" ||
    (req.headers && "x-admin-token" in req.headers && !req.body?.token && !req.query?.token);
  return isAdmin ? contractHandlers.admin(req, res) : contractHandlers.guest(req, res);
}
