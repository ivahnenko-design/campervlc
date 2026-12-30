// HTTP handlers of the electronic contract: an owner-only admin endpoint (create
// a contract for a booking, e.g. from Yescapa, resend the link, download the
// signed PDF) and the guest endpoint behind /sign/:token (read, email code, sign).
// Dependencies are injected so tests run without Blob, Resend or the network.
import { articleView, articlesView, changeArticle, cleanArticleTranslation } from "./articles.js";
import { changeDesign, designView } from "./design.js";
import { changeFleet, cleanTranslationRequest, fleetView, savePhoto } from "./fleet.js";
import { madridInstant } from "./contract-auto.js";
import {
  storedSignatureOf,
  ContractError,
  checkOtp,
  SEQ_NUMBER,
  OLD_DAY_NUMBER,
  nextContractNumber,
  numberForFile,
  DOC_SLOTS,
  createContract,
  decodeDocJpeg,
  decodeSignaturePng,
  issueKiosk,
  issueOtp,
  markGuestSigned,
  markSigned,
  markSubmitted,
  unsureDocSlots,
  markVerified,
  openToken,
  OPEN_STATUSES,
  sealToken,
  tokenKind,
  UNSIGNED_STATUSES,
  publicView,
  reissueToken,
  requireConsents,
  requiredDocSlots,
  sha256,
  tokenId,
  validateSignData,
  docsPurgeAt,
} from "./contracts.js";
import { buildDraftPdf, buildSignedPdf } from "./contract-pdf.js";
import { cardText } from "../../shared/contract-fill-v9.js";
import { signActa } from "./acta-handlers.js";
import { signingLink } from "./contract-email.js";
import { calendarFeedUrl } from "./calendar-key.js";
import { siteUrl } from "./email.js";
import { ManagerError, removeManager, saveManager, staffAccess } from "./managers.js";
import { adminConfigured, bookingOfContract, canSee, staffConfig, staffVehicles, visibleTo } from "./staff.js";
import { activeVehicles, getVehicle, vehicleLabel, vehicleOf } from "../../shared/vehicles.js";
import { signRuleProblems } from "../../shared/sign-rules.js";
import { sesSendContract, sesCheckContract } from "./ses.js";
import { registerRow } from "../../shared/ses-register.js";
import { reviewRows } from "./review.js";
import { BlockError, newBlock } from "./blocks.js";
import { bookingTarget, cleanMessage, contractTarget } from "./guest-message.js";
import { bookedDays, pendingChangeDays } from "./availability.js";
import { markReturned } from "./returned.js";
import { balanceDueOf, occupiedDays, overpaidOf } from "../../shared/booking-changes.js";
import { contractLocked, contractOfBooking, followBooking } from "./booking-contract.js";
import { addReceived, cleanReceived, updateBooking, voidReceived } from "./received.js";
import { cleanCustomer, customerOf, findInvoice, invoiceContent, invoiceFile, invoiceProblem, issueInvoice, noteSent, orderOf } from "./invoices.js";
import { buildInvoicePdf } from "./invoice-pdf.js";
import { addEntry, cleanEntry, cleanFile, cleanSettings, feesOf, fileType, financeView, updateSettings, voidEntry } from "./finance.js";

function reply(res, status, body) {
  return res.status(status).json(body);
}

function fail(res, err) {
  if (err instanceof ContractError) return reply(res, err.status, { error: err.message, code: err.code });
  if (/precondition|conflict/i.test(`${err?.name} ${err?.code} ${err?.constructor?.name} ${err?.message}`)) {
    return reply(res, 409, { error: "The contract changed, try again", code: "conflict" });
  }
  console.error("contract handler failed:", err);
  return reply(res, 500, { error: "Internal error", code: "internal" });
}

const forbidden = (res) => reply(res, 403, { error: "Not your camper", code: "forbidden" });

/** Yescapa drafts: the camper found by plate, or null (company owner decides). */
const draftVehicle = (d) => (typeof d.vehicleId === "string" ? d.vehicleId : null);

const vehicleRow = (v) => ({ id: v.id, name: v.name, city: v.city.es, plate: v.plateDisplay, label: vehicleLabel(v) });

function adminRow(c) {
  return {
    id: c.id,
    extras: c.extras || [],
    number: c.number || c.id,
    numberDate: c.numberDate || null,
    vehicleId: vehicleOf(c),
    status: c.status,
    guestName: c.guestName,
    guestSurname: c.guestSurname || "",
    email: c.email,
    phone: c.phone || "",
    source: c.source,
    bookingRef: c.bookingRef,
    startDate: c.startDate,
    endDate: c.endDate,
    pickupTime: c.pickupTime,
    returnTime: c.returnTime,
    priceTotal: c.priceTotal,
    createdAt: c.createdAt,
    viewedAt: c.viewedAt || null,
    signedAt: c.signed?.at || null,
    submittedAt: c.submission?.at || null,
    verifiedAt: c.verification?.at || null,
    guestSignedAt: c.guestSignature?.at || null,
    language: c.language,
    provider: c.provider,
  };
}

/** Everything the owner may see about one contract: no token hash, no code hash. */
function adminDetail(c) {
  return {
    ...adminRow(c),
    note: c.note || "",
    expiresAt: c.expiresAt,
    signed: c.signed
      ? {
          at: c.signed.at,
          data: c.signed.data,
          consents: c.signed.consents,
          ip: c.signed.ip,
          userAgent: c.signed.userAgent,
          pdfHash: c.signed.pdfHash,
          docs: Object.keys(c.signed.docHashes || {}),
          verified: c.signed.verified || null,
          owner: c.signed.owner ? { name: c.signed.owner.name, at: c.signed.owner.at } : null,
          guestAt: c.signed.guestAt || null,
        }
      : null,
    // In-person signing: what the guest sent, what staff checked, the guest signature.
    submission: c.submission
      ? { at: c.submission.at, data: c.submission.data, docs: Object.keys(c.submission.docHashes || {}), byStaff: c.submission.byStaff || null, unsureDocs: c.submission.unsureDocs || [] }
      : null,
    verification: c.verification
      ? { at: c.verification.at, by: c.verification.by, name: c.verification.name, data: c.verification.data, edits: c.verification.edits || [] }
      : null,
    guestSignature: c.guestSignature ? { at: c.guestSignature.at, ip: c.guestSignature.ip, staff: c.guestSignature.staff } : null,
    staffDraft: c.staffDraft?.data || null,
    docsPurgedAt: c.docsPurgedAt || null,
    ses: c.ses
      ? { status: c.ses.status, lote: c.ses.lote || null, at: c.ses.at, checkedAt: c.ses.checkedAt || null, message: c.ses.message || "", errors: c.ses.errors || [], problems: c.ses.problems || [], ine: c.ses.ine || {} }
      : null,
    docsHold: !!c.docsHold,
    docsPurgeAt: docsPurgeAt(c),
    audit: (c.audit || []).map(({ t, ev, ip, by, subject }) => ({ t, ev, ...(ip ? { ip } : {}), ...(by ? { by } : {}), ...(subject ? { subject } : {}) })),
  };
}

/** Site bookings (Stripe) for the admin list: only what the owner needs. */
function bookingRow(b) {
  return {
    id: b.id,
    vehicleId: vehicleOf(b),
    bookingRef: b.bookingRef || "",
    status: b.status,
    createdAt: b.createdAt || null,
    startDate: b.startDate,
    endDate: b.endDate,
    pickupTime: b.pickupTime || null,
    returnTime: b.returnTime || null,
    returnedOn: b.returnedOn || null,
    nights: b.nights,
    totalWithIva: b.totalWithIva,
    depositAmount: b.depositAmount,
    // What is really left to collect: received by hand is already taken off.
    remainingAmount: balanceDueOf(b),
    received: b.received || [],
    overpaid: overpaidOf(b),
    prepaymentOption: b.prepaymentOption,
    guestName: [b.guestFirstName, b.guestLastName].filter(Boolean).join(" "),
    guestSurname: b.guestLastName || "",
    guestEmail: b.guestEmail || "",
    guestPhone: b.guestPhone || "",
    language: b.language || "",
    adults: b.adults,
    children: b.children,
    extraIds: b.extraIds || [],
    mountainTrip: b.mountainTrip ?? null,
    message: b.message || "",
    paymentIntentId: b.paymentIntentId || null,
  };
}

/** The check-in report fields printed on annex I-A (what the guest sees and signs). */
export function actaFields(a) {
  return {
    datetime: a.datetime || null,
    odometerKm: Number.isInteger(a.odometerKm) ? a.odometerKm : null,
    fuel: Number.isInteger(a.fuel) ? a.fuel : null,
    checklist: a.checklist || {},
    marks: a.marks || [],
    notes: a.notes || "",
    petsOnBoard: a.petsOnBoard ?? null,
    photos: (a.photos || []).map((p) => ({ id: p.id, takenAt: p.takenAt })),
  };
}

/** The same fields as a report patch (photos stay as they are). */
const actaPatch = (fields) => {
  const { photos: _photos, ...rest } = fields;
  return rest;
};

/** "YYYY-MM-DDTHH:mm" in Spain (the reports keep wall-clock times). */
export function spainWallClock(ms) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(ms))
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

const firstIp = (req) => String(req.headers?.["x-forwarded-for"] || req.socket?.remoteAddress || "").split(",")[0].trim();

export function createContractHandlers({
  store,
  provider, // { invite(contract, token) }
  sendCode, // (contract, code) => Promise
  sendSigned, // (contract, pdfBytes) => Promise
  loadBasePdf, // (contract) => Promise<Uint8Array>, the blank contract of its camper
  listBookings = async () => [], // site bookings, for the admin list
  bookings = null, // { getBooking, saveBooking }: marks of money received by hand
  blocks = null, // createBlockStore(): days closed by hand in /gestor
  heldDays = async () => new Set(), // (vehicleId) => days in a checkout being paid right now
  loadBlocked = async () => ({ dates: new Set(), yescapaOk: false }), // loadBlockedDates: site, closed and Yescapa days
  manage = null, // async () => { changeBooking, payUrl }: dates and extras of a site booking, link to pay the rest
  sendMessage = null, // (target, message, { staff }) => Promise, a free-text email to the guest
  invoices = null, // createInvoiceStore(): facturas issued from the orders
  finance = null, // createFinanceStore(): expenses and Yescapa payouts typed in by the owner
  feeOf = null, // (paymentIntentId) => euros Stripe kept, or null
  readInvoice = null, // ({ bytes, type }) => { seller, date, total, number } | null
  articles = null, // createArticleStore(): guides and routes edited in the admin
  translateArticle = null, // translateArticleTexts
  placesUgc = null, // createPlacesUgc(): places and reviews added by guests on /mapa
  fleet = null, // createFleetStore(): photos and texts of the camper cards
  design = null, // createDesignStore(): which look the public site wears
  translate = null, // (russian texts) => the same texts in the 9 site languages
  sendInvoice = null, // (invoice, pdf, target, { sendId }) => Promise
  onSigned = async () => {}, // (signedContract) => Promise, after the PDF is stored
  onSubmitted = async () => {}, // (contract) => Promise, the guest sent the data (owner notice)
  onCancelled = async () => {}, // (contract) => Promise, an unsigned contract was cancelled
  schedulePickupAlert = null, // (contract, isoTime) => Promise<resend id>
  imports = null, // Yescapa email drafts: { list, get, save }
  importSetup = () => null, // () => { key, script } for the Gmail forwarder
  adminToken,
  sessionSecret = null, // guest-session key: staff log in with their site account
  env = process.env, // ADMIN_EMAILS / MANAGER_EMAILS
  managers = null, // createManagerStore(): managers added in the admin
  secret,
  ownerSignerName = process.env.CONTRACT_OWNER_SIGNER || "Ivakhnenko Sergii",
  extractDocs = null, // (docs by slot) => {fields, warnings} | null; null: recognition switched off
  actas = null, // createActaStore(): the check-in report is annex I-A of the contract
  loadDiagram = async () => null, // (vehicle) => PNG of the camper outline, for the report PDF
  cardOf = null, // (paymentIntentId) => { brand, last4, expMonth, expYear, holder } | null — Stripe card of a site booking
  ses = null, // SES.HOSPEDAJES client (api/_lib/ses.js); null: not configured, nothing is sent
  onSesProblem = async () => {}, // (contract, ses) => Promise: owner email when the ministry report did not go through
  now = () => Date.now(),
}) {
  const whoIs = (req) => staffAccess(req, { store: managers, adminToken, sessionSecret, env, now: now() });

  const invoiceOrder = async (ref) => orderOf(ref, { contracts: await store.list(), bookings: await listBookings() });
  /** Everything or an error: a sum made from half of the data would look right. */
  const financeNow = async (entries) => {
    const [bookings, contracts] = await Promise.all([listBookings({ strict: true }), store.list({ strict: true })]);
    const [{ settings }, fees] = await Promise.all([finance.readSettings(), feesOf(finance, bookings, feeOf)]);
    return financeView({ bookings, contracts, entries, settings, fees, nowMs: now() });
  };
  const sendPdf = (res, pdf, name) => {
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${name}"`);
    return res.status(200).send(Buffer.from(pdf));
  };
  /** An invoiced booking (`b:id`) or contract (`c:id`) stays as it was invoiced. */
  const refuseInvoiced = async (...keys) => {
    if (invoices && (await findInvoice(invoices, keys, now()))) throw new ContractError("invoiced", "Already has an invoice", 409);
  };

  /** Keeps the ministry report state on the contract (latest version). */
  async function saveSes(id, rec) {
    const found = await store.get(id);
    if (!found) return null;
    const next = { ...found.contract, ses: rec, audit: [...(found.contract.audit || []), { t: rec.checkedAt || rec.at || now(), ev: `ses_${rec.status}` }] };
    await store.save(next, { etag: found.etag });
    return next;
  }
  async function sesSend(contract, ine = {}, names = undefined) {
    // Test contracts ("TEST" in the guest name) never go to the ministry.
    if (/\bTEST\b/.test(contract.guestName || "")) {
      return saveSes(contract.id, { status: "skipped_test", at: now(), message: "Тестовый договор: в МВД не отправляется", problems: [], errors: [] });
    }
    // Gestor, 2026-12-03: rentals already over are not reported after the fact.
    const today = new Date(now()).toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
    if (contract.endDate && contract.endDate < today) {
      return saveSes(contract.id, { status: "skipped_past", at: now(), message: "Аренда уже закончилась: задним числом в МВД не подаём (совет гестора)", problems: [], errors: [] });
    }
    const acta = actas ? (await actas.get(contract.id, "checkin").catch(() => null))?.acta : null;
    const back = actas ? (await actas.get(contract.id, "checkout").catch(() => null))?.acta : null;
    const kmPickup = acta?.odometerKm ?? contract.guestSignature?.acta?.odometerKm ?? null;
    // Older contracts and those made by hand do not carry the surname of the booking.
    let guestSurname = contract.guestSurname || "";
    if (!guestSurname && contract.bookingRef) {
      guestSurname = bookingOfContract(contract, await listBookings().catch(() => []))?.guestLastName || "";
    }
    const rec = await sesSendContract({ ...contract, guestSurname }, { ses, kmPickup, kmReturn: back?.odometerKm ?? null, guestIne: ine.guest, extraIne: ine.extra, names, now: now() });
    const saved = await saveSes(contract.id, rec);
    if (rec.status !== "sent") await onSesProblem(saved || contract, rec).catch((err) => console.error("ses email failed:", err.message));
    return saved;
  }

  async function admin(req, res) {
    res.setHeader?.("Cache-Control", "no-store");
    if (!adminConfigured(adminToken, env)) return reply(res, 503, { error: "No admin access is configured", code: "admin_disabled" });
    const staff = await whoIs(req).catch(() => undefined);
    if (staff === undefined) return reply(res, 500, { error: "Staff list not readable", code: "internal" });
    if (!staff) return reply(res, 401, { error: "Unauthorized", code: "unauthorized" });
    const owner = staff.role === "owner";
    // A manager sees "коллега" instead of the account e-mails of other staff.
    const safe = (view) =>
      owner
        ? view
        : JSON.parse(JSON.stringify(view), (k, v) =>
            ["by", "voidedBy", "byStaff", "staff"].includes(k) && typeof v === "string" && v !== staff.email ? "коллега" : v,
          );
    // Cookie-authenticated changes must come from our own page (JSON fetch), not a cross-site form.
    if (staff.via === "session" && req.method === "POST" && !/application\/json/i.test(String(req.headers?.["content-type"] || ""))) {
      return reply(res, 415, { error: "JSON only", code: "bad_content_type" });
    }
    try {
      if (req.method === "GET") {
        const id = typeof req.query?.id === "string" ? req.query.id : null;
        if (req.query?.view === "me") {
          const cfg = owner ? staffConfig(env) : null;
          return reply(res, 200, {
            role: staff.role,
            email: staff.email,
            name: staff.name || "",
            via: staff.via,
            vehicles: staffVehicles(staff).map(vehicleRow),
            multiVehicle: activeVehicles().length > 1,
            // Owner only: who has access, from the environment and added in the admin.
            staff: cfg ? { admins: cfg.admins, managers: cfg.managers, added: managers ? await managers.read().then((r) => r.managers, () => null) : [], token: !!adminToken } : null,
            // The saved signature of this very person, and the name printed next to it.
            hasSignature: !!(await storedSignatureOf(store, staff)),
            signerName: owner ? ownerSignerName : staff.name || "",
          });
        }
        if (req.query?.view === "calendar") {
          if (!owner) return forbidden(res);
          const feeds = activeVehicles().map((v) => ({ ...vehicleRow(v), url: calendarFeedUrl(siteUrl(), process.env, v.id) }));
          return reply(res, 200, { url: feeds[0]?.url || null, feeds });
        }
        if (req.query?.view === "imports") {
          const drafts = imports ? visibleTo(staff, (await imports.list()).filter((d) => d.status === "new"), draftVehicle) : [];
          // Who forwarded the mail and its text stay with the owner.
          if (!owner) for (const [i, { from: _from, snippet: _snippet, ...rest }] of drafts.entries()) drafts[i] = rest;
          return reply(res, 200, { imports: drafts, setup: owner ? importSetup() : null });
        }
        if (req.query?.view === "bookings") {
          const rows = visibleTo(staff, await listBookings(), vehicleOf).map((b) => safe(bookingRow(b))).sort((a, b) => (a.startDate < b.startDate ? -1 : 1));
          return reply(res, 200, { bookings: rows });
        }
        // Days closed by hand (direct rental, service): /gestor.
        if (req.query?.view === "blocks") {
          const rows = blocks ? visibleTo(staff, await blocks.list(), vehicleOf) : [];
          return reply(res, 200, {
            blocks: rows
              .map(({ id, vehicleId, startDate, endDate, note }) => ({ id, vehicleId, startDate, endDate, note }))
              .sort((a, b) => (a.startDate < b.startDate ? -1 : 1)),
          });
        }
        // Guests' answers to the post-trip email: score 0-10 and "what to improve".
        if (req.query?.view === "reviews") {
          return reply(res, 200, { reviews: reviewRows(visibleTo(staff, await listBookings(), vehicleOf)) });
        }
        // Rental register (Real Decreto 933/2021, art. 5): one row per signed contract.
        if (req.query?.view === "register") {
          const signed = visibleTo(staff, await store.list(), vehicleOf).filter((c) => c.status === "signed");
          const reports = actas ? await actas.list().catch(() => []) : [];
          const km = (id, kind) => reports.find((a) => a.contractId === id && a.kind === kind)?.odometerKm ?? null;
          const bookings = await listBookings().catch(() => []);
          // Card used for site bookings (annex II asks the card type, number and expiry): last 4 digits only.
          const cards = {};
          if (cardOf) {
            // Matched by reference AND camper: a manager's contract never shows another camper's booking or card.
            const ids = [...new Set(signed.map((c) => bookingOfContract(c, bookings)?.paymentIntentId).filter(Boolean))];
            await Promise.all(ids.map(async (pi) => (cards[pi] = await cardOf(pi).catch(() => null))));
          }
          const history = owner ? await store.getRegisterHistory?.().catch(() => []) || [] : [];
          const rows = [...signed, ...history]
            .sort((a, b) => (a.startDate < b.startDate ? 1 : -1))
            .map((c) =>
              registerRow(c, {
                vehicle: getVehicle(vehicleOf(c)),
                kmPickup: c.history ? c.kmPickup ?? null : km(c.id, "checkin"),
                kmReturn: c.history ? c.kmReturn ?? null : km(c.id, "checkout"),
                booking: c.history ? { paidAt: c.paidAt || null } : bookingOfContract(c, bookings),
                card: (() => {
                  const b = c.history ? null : bookingOfContract(c, bookings);
                  return b?.paymentIntentId ? cards[b.paymentIntentId] || null : null;
                })(),
              }),
            );
          return reply(res, 200, { rows });
        }
        // Owner: do the ministry web service credentials work? Asks the status of a batch that does
        // not exist — no guest data is sent. Wrong user/password -> 401; right -> a normal reply.
        // Owner: storage diagnostics for one contract (access mode, ETag seen by a read vs. metadata).
        if (req.query?.view === "blob-check" && id) {
          if (!owner) return forbidden(res);
          const { blobStore, head } = await import("./blob.js");
          const read = await store.get(id).catch((e) => ({ error: e.message }));
          const meta = await head(`${process.env.CONTRACTS_BLOB_PREFIX || "campervlc-contracts/"}${id}.json`).catch((e) => ({ error: e.message }));
          return reply(res, 200, { access: blobStore.access, readEtag: read?.etag || read?.error || null, headEtag: meta?.etag || meta?.error || null, uploadedAt: meta?.uploadedAt || null });
        }
        if (req.query?.view === "ses-ping") {
          if (!owner) return forbidden(res);
          if (!ses) return reply(res, 200, { configured: false });
          try {
            const r = await ses.checkLote("00000000-0000-0000-0000-000000000000");
            return reply(res, 200, { configured: true, authOk: r.code !== 401, code: r.code, description: String(r.description || "").slice(0, 200) });
          } catch (err) {
            return reply(res, 200, { configured: true, authOk: null, error: String(err.message || err).slice(0, 200) });
          }
        }
        if (req.query?.view === "my-signature") {
          const png = await storedSignatureOf(store, staff);
          if (!png) return reply(res, 404, { error: "No signature yet", code: "not_found" });
          res.setHeader("Content-Type", "image/png");
          return res.status(200).send(png);
        }
        if (req.query?.view === "fleet") {
          if (!owner) return forbidden(res);
          if (!fleet) return reply(res, 503, { error: "Not configured", code: "fleet_off" });
          return reply(res, 200, await fleetView(fleet, req.query.vehicle));
        }
        if (req.query?.view === "design") {
          if (!owner) return forbidden(res);
          if (!design) return reply(res, 503, { error: "Not configured", code: "design_off" });
          return reply(res, 200, await designView(design));
        }
        if (req.query?.view === "articles" || req.query?.view === "article") {
          if (!owner) return forbidden(res);
          if (!articles) return reply(res, 503, { error: "Not configured", code: "articles_off" });
          return reply(res, 200, req.query.view === "articles" ? await articlesView(articles) : await articleView(articles, req.query.slug));
        }
        // Places and reviews from guests («Места от гостей»).
        if (req.query?.view === "places-ugc") {
          if (!owner) return forbidden(res);
          if (!placesUgc) return reply(res, 503, { error: "Not configured", code: "places_off" });
          return reply(res, 200, await placesUgc.queue());
        }
        if (req.query?.view === "finance") {
          if (!owner) return forbidden(res);
          if (!finance) return reply(res, 503, { error: "Not configured", code: "finance_off" });
          return reply(res, 200, await financeNow((await finance.read()).entries));
        }
        if (req.query?.view === "finance-file") {
          if (!owner) return forbidden(res);
          const type = fileType(req.query.file);
          const bytes = type && finance ? await finance.getFile(req.query.file) : null;
          if (!bytes) return reply(res, 404, { error: "No such file", code: "not_found" });
          res.setHeader("Content-Type", type);
          res.setHeader("Content-Disposition", "inline");
          return res.status(200).send(bytes);
        }
        // Invoice of an order: what is issued, or what it would say. With &pdf=1 the issued PDF.
        if (req.query?.view === "invoice") {
          if (!owner) return forbidden(res);
          if (!invoices) return reply(res, 503, { error: "Not configured", code: "invoices_off" });
          const order = await invoiceOrder({ id, bookingId: req.query.bookingId });
          if (!order) return reply(res, 404, { error: "Not found", code: "not_found" });
          const invoice = await findInvoice(invoices, order.keys, now());
          if (req.query.pdf) {
            if (!invoice) return reply(res, 404, { error: "No invoice", code: "not_found" });
            return sendPdf(res, await buildInvoicePdf(invoice), invoiceFile(invoice));
          }
          return reply(res, 200, {
            invoice,
            problem: invoice ? null : invoiceProblem(order, now()),
            customer: customerOf(order),
            // A site booking has its own total; for the rest the owner confirms the amount.
            total: order.booking ? Number(order.booking.totalWithIva) || 0 : (order.contract.priceTotal ?? null),
            fixedTotal: !!order.booking,
            email: order.email,
            language: order.language,
          });
        }
        if (id && typeof req.query?.doc === "string") {
          if (!DOC_SLOTS.includes(req.query.doc)) return reply(res, 400, { error: "Unknown document", code: "bad_doc" });
          const found = await store.get(id);
          if (!found) return reply(res, 404, { error: "Not found", code: "not_found" });
          if (!canSee(staff, vehicleOf(found.contract))) return forbidden(res);
          const jpg = await store.getDoc(id, req.query.doc);
          if (!jpg) return reply(res, 404, { error: "No photo", code: "not_found" });
          res.setHeader("Content-Type", "image/jpeg");
          return res.status(200).send(jpg);
        }
        if (id && req.query?.detail) {
          const found = await store.get(id);
          if (!found) return reply(res, 404, { error: "Not found", code: "not_found" });
          if (!canSee(staff, vehicleOf(found.contract))) return forbidden(res);
          const draft = await store.getDraft?.(id).catch(() => null);
          const detail = safe(adminDetail(found.contract));
          if (draft?.data && (!found.contract.staffDraft || draft.at >= found.contract.staffDraft.at)) detail.staffDraft = draft.data;
          return reply(res, 200, { contract: detail, sesOn: !!ses });
        }
        if (id && req.query?.pdf) {
          const found = await store.get(id);
          if (found && !canSee(staff, vehicleOf(found.contract))) return forbidden(res);
          // The copy with the return annex when there is one (?original=1: as signed at pickup).
          const pdf = found
            ? (!req.query.original && (await store.getFinalPdf?.(found.contract).catch(() => null))) || (await store.getPdf(found.contract))
            : null;
          if (!pdf) return reply(res, 404, { error: "No signed PDF", code: "not_found" });
          res.setHeader("Content-Type", "application/pdf");
          res.setHeader("Content-Disposition", `attachment; filename="contrato-${id}.pdf"`);
          return res.status(200).send(pdf);
        }
        return reply(res, 200, { contracts: visibleTo(staff, await store.list(), vehicleOf).map(adminRow) });
      }
      if (req.method !== "POST") return reply(res, 405, { error: "Method not allowed" });

      const body = req.body || {};
      const action = body.action || "create";
      if (action === "create") {
        // A manager works with his campers only; without a choice, his first one.
        const vehicleId = body.vehicleId || (owner ? undefined : staffVehicles(staff)[0]?.id);
        if (vehicleId && !canSee(staff, vehicleId)) return forbidden(res);
        if (!vehicleId && !owner) return forbidden(res);
        let draft = null;
        if (imports && typeof body.importId === "string" && body.importId) {
          draft = await imports.get(body.importId).catch(() => null);
          if (draft && !canSee(staff, draftVehicle(draft.draft))) return forbidden(res);
        }
        // A manager may not tie his contract to another camper's site booking (its card and
        // payment would then show on his contract and in his register).
        if (!owner && typeof body.bookingRef === "string" && body.bookingRef.trim()) {
          const ref = body.bookingRef.trim().toUpperCase();
          const other = (await listBookings().catch(() => [])).find((b) => String(b?.bookingRef || "").toUpperCase() === ref);
          if (other && !canSee(staff, vehicleOf(other))) return forbidden(res);
        }
        const { contract, token } = createContract({ ...body, vehicleId }, { now: now(), provider: provider.name, others: await store.list() });
        contract.tokenSeal = sealToken(token, secret);
        await store.save(contract);
        const link = signingLink(token, contract.language);
        let emailSent = true;
        try {
          await provider.invite(contract, token);
        } catch (err) {
          emailSent = false;
          console.error("invite email failed:", err.message);
        }
        if (draft) {
          await imports.save({ ...draft.draft, status: "done", contractId: contract.id }, { etag: draft.etag }).catch(() => {});
        }
        // Pickup within the next days: the "one hour before" alert now (the daily run may come too late).
        if (schedulePickupAlert) {
          const at = madridInstant(contract.startDate, contract.pickupTime) - 3_600_000;
          if (at > now() + 5 * 60_000 && at < now() + 70 * 3_600_000) {
            try {
              const id = await schedulePickupAlert(contract, new Date(at).toISOString());
              const fresh = await store.get(contract.id);
              if (fresh) await store.save({ ...fresh.contract, audit: [...fresh.contract.audit, { t: now(), ev: "pickup_alert", id: id || null, at }] }, { etag: fresh.etag });
            } catch (err) {
              console.error("pickup alert failed:", err.message);
            }
          }
        }
        return reply(res, 201, { id: contract.id, link, emailSent });
      }
      if (action === "block_add" || action === "block_remove") {
        if (!blocks) return reply(res, 503, { error: "Not configured", code: "blocks_off" });
        if (action === "block_remove") {
          const found = await blocks.get(String(body.id || ""));
          if (!found) return reply(res, 404, { error: "Not found", code: "not_found" });
          if (!canSee(staff, vehicleOf(found))) return forbidden(res);
          await blocks.remove(found.id);
          return reply(res, 200, { ok: true });
        }
        if (!canSee(staff, body.vehicleId)) return forbidden(res);
        let block;
        try {
          block = newBlock(body, { now: now(), by: staff.email });
        } catch (err) {
          if (err instanceof BlockError) return reply(res, err.status, { error: err.message, code: err.code });
          throw err;
        }
        // Never over a paid booking or a guest who is paying at this moment.
        const siteBookings = await listBookings();
        const taken = bookedDays(siteBookings, { vehicleId: block.vehicleId });
        for (const day of pendingChangeDays(siteBookings, block.vehicleId, now())) taken.add(day);
        for (const day of await heldDays(block.vehicleId)) taken.add(day);
        const clash = occupiedDays(block.startDate, block.endDate).filter((d) => taken.has(d));
        if (clash.length) return reply(res, 409, { error: "Already booked", code: "dates_booked", dates: clash });
        await blocks.save(block);
        return reply(res, 201, { ok: true, id: block.id });
      }
      if (action === "staff_save" || action === "staff_remove") {
        if (!owner || !managers) return forbidden(res);
        try {
          const added =
            action === "staff_save"
              ? await saveManager(managers, body, { env, now: now(), by: staff.email || "token" })
              : await removeManager(managers, body.email);
          return reply(res, 200, { added });
        } catch (err) {
          if (err instanceof ManagerError) return reply(res, err.status, { error: err.code, code: err.code });
          throw err;
        }
      }
      if (action === "my_signature") {
        const png = decodeSignaturePng(body.signature);
        if (owner) await store.putOwnerSignature(png);
        else await store.putStaffSignature(staff.email, png);
        return reply(res, 200, { ok: true });
      }
      if (action === "import_dismiss") {
        const d = imports ? await imports.get(String(body.importId || "")) : null;
        if (!d) return reply(res, 404, { error: "Not found", code: "not_found" });
        if (!canSee(staff, draftVehicle(d.draft))) return forbidden(res);
        await imports.save({ ...d.draft, status: "dismissed" }, { etag: d.etag });
        return reply(res, 200, { ok: true });
      }
      // Removes a contract with all its files for good. Owner only, and only a
      // cancelled contract or one marked TEST in the guest name: a real signed
      // contract is a legal record and stays.
      if (action === "delete") {
        if (!owner) return forbidden(res);
        const found = await store.get(String(body.id || ""));
        if (!found) return reply(res, 404, { error: "Not found", code: "not_found" });
        const c = found.contract;
        if (c.status !== "cancelled" && !/\bTEST\b/.test(c.guestName || "")) {
          throw new ContractError("not_deletable", "Only a cancelled or TEST contract can be deleted", 409);
        }
        await refuseInvoiced(`c:${c.id}`);
        if (actas?.removeAll) await actas.removeAll(c.id);
        await store.remove(c.id);
        console.log("contract deleted:", c.id, c.number, staff.email || "owner");
        return reply(res, 200, { ok: true });
      }
      // Keep the document photos past the 12 months (open fine, accident, claim).
      if (action === "docs_hold") {
        const found = await store.get(String(body.id || ""));
        if (!found) return reply(res, 404, { error: "Not found", code: "not_found" });
        if (!canSee(staff, vehicleOf(found.contract))) return forbidden(res);
        const hold = !!body.hold;
        const t = now();
        await store.save(
          { ...found.contract, docsHold: hold, audit: [...(found.contract.audit || []), { t, ev: hold ? "docs_hold" : "docs_release", by: staff.email || "owner" }] },
          { etag: found.etag },
        );
        return reply(res, 200, { ok: true, docsHold: hold });
      }
      // The signed contract once more to the guest (and the copy to the owner).
      if (action === "send_signed") {
        const found = await store.get(String(body.id || ""));
        if (!found) return reply(res, 404, { error: "Not found", code: "not_found" });
        const c = found.contract;
        if (!canSee(staff, vehicleOf(c))) return forbidden(res);
        if (c.status !== "signed") throw new ContractError("not_signed", "Only a signed contract can be sent", 409);
        const pdf = await store.getPdf(c);
        if (!pdf) return reply(res, 404, { error: "No signed PDF", code: "not_found" });
        const [guest] = await sendSigned(c, pdf, openToken(c.tokenSeal, secret)).catch((err) => {
          console.error("signed copy email failed:", err.message);
          return [];
        });
        if (guest !== "fulfilled") return reply(res, 502, { error: "The email was not sent", code: "mail_failed" });
        const next = { ...c, audit: [...(c.audit || []), { t: now(), ev: "signed_resent", by: staff.email || "admin-token" }] };
        // Already sent: a failed note in the history must not look like a failed email.
        await store.save(next, { etag: found.etag }).catch((err) => console.error("resend not recorded:", err.message));
        return reply(res, 200, { contract: safe(adminDetail(next)) });
      }
      // Interior Ministry report: send again (after fixing data / the INE code) or ask how it went.
      if (action === "ses_send" || action === "ses_check") {
        const found = await store.get(String(body.id || ""));
        if (!found) return reply(res, 404, { error: "Not found", code: "not_found" });
        if (!canSee(staff, vehicleOf(found.contract))) return forbidden(res);
        if (!ses) return reply(res, 409, { error: "The ministry web service is not configured", code: "ses_off" });
        if (found.contract.status !== "signed") throw new ContractError("not_signed", "Only a signed contract is reported", 409);
        const checkedName = (v) => {
          if (v === undefined) return undefined;
          const part = (s) => String(s || "").replace(/\s+/g, " ").trim().slice(0, 60);
          return v && typeof v === "object" && part(v.given) && part(v.first) ? { given: part(v.given), first: part(v.first), second: part(v.second) } : null;
        };
        const clean5 = (v) => (/^\d{5}$/.test(String(v || "")) ? String(v) : undefined);
        if (action === "ses_send") {
          if (found.contract.ses?.status === "ok") throw new ContractError("ses_done", "Already accepted by the ministry", 409);
          const saved = await sesSend(found.contract, { guest: clean5(body.guestIne), extra: clean5(body.extraIne) }, { guest: checkedName(body.guestNames), extra: checkedName(body.extraNames) });
          return reply(res, 200, { contract: safe(adminDetail(saved || found.contract)) });
        }
        const rec = await sesCheckContract(found.contract, { ses, now: now() });
        const saved = await saveSes(found.contract.id, rec);
        if (rec.status === "error" && found.contract.ses?.status !== "error") await onSesProblem(saved, rec).catch(() => {});
        return reply(res, 200, { contract: safe(adminDetail(saved || found.contract)) });
      }
      // Owner: past rentals for the register, as contract-shaped records { history: true, ... }.
      if (action === "register_history") {
        if (!owner) return forbidden(res);
        const list = Array.isArray(body.rows) ? body.rows.slice(0, 500) : null;
        if (!list) throw new ContractError("bad_rows", "rows must be a list", 400);
        const clean = list
          .filter((r) => r && typeof r === "object" && /^\d{4}-\d{2}-\d{2}$/.test(r.startDate || "") && /^\d{4}-\d{2}-\d{2}$/.test(r.endDate || ""))
          .map((r) => ({ ...JSON.parse(JSON.stringify(r)), history: true, status: "signed" }));
        await store.putRegisterHistory(clean);
        return reply(res, 200, { ok: true, saved: clean.length });
      }
      // Money of a site booking received by hand (cash, terminal, transfer), or a wrong mark taken back.
      if (action === "payment_add" || action === "payment_void") {
        if (!bookings) return reply(res, 503, { error: "Not configured", code: "bookings_off" });
        const booking = (await listBookings()).find((b) => b.id === String(body.bookingId || ""));
        if (!booking) return reply(res, 404, { error: "Not found", code: "not_found" });
        if (!canSee(staff, vehicleOf(booking))) return forbidden(res);
        await refuseInvoiced(`b:${booking.id}`);
        const mark = { by: staff.email || "admin-token", now: now() };
        const entry = action === "payment_add" ? cleanReceived(body) : null;
        const saved = await updateBooking(bookings, booking.id, (b) =>
          entry ? addReceived(b, entry, mark) : voidReceived(b, String(body.paymentId || ""), mark),
          mark.now,
        );
        return reply(res, 200, { ok: true, booking: safe(bookingRow(saved)) });
      }
      // Owner: the camper came back before the end of the rental (or the mark is taken off).
      if (action === "booking_return") {
        if (!owner) return forbidden(res);
        if (!bookings) return reply(res, 503, { error: "Not configured", code: "bookings_off" });
        const result = await markReturned(
          { bookingId: String(body.bookingId || ""), returnedOn: body.returnedOn === "" ? null : body.returnedOn, by: staff.email || "admin-token" },
          { bookings, contracts: store, listBookings, loadBlocked, heldDays, nowMs: now() },
        );
        if (result.dates) return reply(res, 409, { error: "Already booked", code: "dates_booked", dates: result.dates });
        return reply(res, 200, {
          ok: true,
          booking: bookingRow(result.booking),
          stillClosed: result.stillClosed,
          calendarOk: result.calendarOk,
        });
      }
      // Dates, times and extras of a site booking changed by staff; the link to pay what is left.
      if (action === "booking_change" || action === "pay_link") {
        if (!manage) return reply(res, 503, { error: "Not configured", code: "bookings_off" });
        const booking = (await listBookings()).find((b) => b.id === String(body.bookingId || ""));
        if (!booking) return reply(res, 404, { error: "Not found", code: "not_found" });
        if (!canSee(staff, vehicleOf(booking))) return forbidden(res);
        const { changeBooking, payUrl } = await manage();
        if (action === "pay_link") {
          const url = balanceDueOf(booking) > 0 && booking.status !== "cancelled" ? payUrl(booking) : null;
          return url ? reply(res, 200, { url }) : reply(res, 409, { error: "Nothing to pay", code: "nothing_due" });
        }
        if (!["preview", "apply"].includes(body.step)) return reply(res, 400, { error: "Unknown step", code: "invalid_action" });
        if (contractLocked(contractOfBooking(booking, await store.list())))
          return reply(res, 409, { error: "The contract is signed", code: "contract_signed" });
        await refuseInvoiced(`b:${booking.id}`);
        return changeBooking(booking.id, { ...body, action: body.step }, res, { by: staff.email || "admin-token", owner });
      }
      // Invoice (factura) for a guest who asked: draft PDF, issue with a number, email it.
      if (action === "invoice_draft" || action === "invoice_issue" || action === "invoice_send") {
        if (!owner) return forbidden(res);
        if (!invoices) return reply(res, 503, { error: "Not configured", code: "invoices_off" });
        const order = await invoiceOrder({ id: body.id, bookingId: body.bookingId });
        if (!order) return reply(res, 404, { error: "Not found", code: "not_found" });
        const by = staff.email || "admin-token";
        if (action === "invoice_send") {
          const invoice = await findInvoice(invoices, order.keys, now());
          if (!invoice) return reply(res, 404, { error: "No invoice", code: "not_found" });
          const sendId = String(body.sendId || "");
          if (!/^[\w-]{16,64}$/.test(sendId)) throw new ContractError("bad_send_id", "sendId is required");
          if (!order.email) throw new ContractError("no_email", "The order has no email");
          if (invoice.sent.some((s) => s.sendId === sendId)) return reply(res, 200, { invoice });
          if (!sendInvoice) return reply(res, 503, { error: "Not configured", code: "mail_off" });
          try {
            await sendInvoice(invoice, await buildInvoicePdf(invoice), { email: order.email, language: order.language }, { sendId });
          } catch (err) {
            console.error("invoice email failed:", err.message);
            return reply(res, 502, { error: "The email was not sent", code: "mail_failed" });
          }
          // Already sent: a failed note must not look like a failed email.
          const noted = await noteSent(invoices, invoice.number, { at: now(), by, to: order.email, sendId }).catch((err) => console.error(err.message));
          return reply(res, 200, { invoice: noted || invoice });
        }
        const customer = cleanCustomer(body.customer);
        const content = invoiceContent(order, { total: body.total });
        if (action === "invoice_draft") {
          const date = new Date(now()).toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
          return sendPdf(res, await buildInvoicePdf({ date, customer, ...content }), "Factura-borrador.pdf");
        }
        const existing = await findInvoice(invoices, order.keys, now());
        if (existing) return reply(res, 200, { invoice: existing, fresh: false });
        const problem = invoiceProblem(order, now());
        if (problem) throw new ContractError(problem, "No invoice for this order now", 409);
        // The owner agreed to the amount on the screen, not to one that changed since.
        if (Number(body.total) !== content.total) throw new ContractError("total_changed", "The total changed", 409);
        return reply(res, 200, await issueInvoice(invoices, order, { customer, content, by, nowMs: now() }));
      }
      // The camper cards of the home page («Автодома»).
      if (typeof action === "string" && action.startsWith("fleet_")) {
        if (!owner) return forbidden(res);
        if (!fleet) return reply(res, 503, { error: "Not configured", code: "fleet_off" });
        if (action === "fleet_photo") return reply(res, 200, { photo: await savePhoto(fleet, body) });
        if (action === "fleet_translate") {
          const texts = cleanTranslationRequest(body.texts);
          if (!translate) return reply(res, 503, { error: "Not configured", code: "translate_off" });
          try {
            return reply(res, 200, { texts: await translate(texts) });
          } catch (err) {
            console.error("translation failed:", err.message);
            return reply(res, 502, { error: "No translation", code: "translate_failed" });
          }
        }
        if (["fleet_draft", "fleet_publish", "fleet_undo"].includes(action)) {
          return reply(res, 200, await changeFleet(fleet, body, { nowMs: now(), by: staff.email || "admin-token" }));
        }
      }
      // The look of the public site («Дизайн»).
      if (action === "design_set") {
        if (!owner) return forbidden(res);
        if (!design) return reply(res, 503, { error: "Not configured", code: "design_off" });
        return reply(res, 200, await changeDesign(design, body, { nowMs: now(), by: staff.email || "admin-token" }));
      }
      // Guides and routes («Статьи»).
      if (typeof action === "string" && action.startsWith("article_")) {
        if (!owner) return forbidden(res);
        if (!articles) return reply(res, 503, { error: "Not configured", code: "articles_off" });
        if (action === "article_translate") {
          const request = cleanArticleTranslation(body);
          if (!translateArticle) return reply(res, 503, { error: "Not configured", code: "translate_off" });
          try {
            return reply(res, 200, { texts: await translateArticle(request) });
          } catch (err) {
            console.error("article translation failed:", err.message);
            return reply(res, 502, { error: "No translation", code: "translate_failed" });
          }
        }
        if (["article_draft", "article_publish", "article_undo"].includes(action)) {
          return reply(res, 200, await changeArticle(articles, body, { nowMs: now(), by: staff.email || "admin-token" }));
        }
      }
      // Places and reviews from guests.
      if (action === "ugc_decide" || action === "ugc_delete_user") {
        if (!owner) return forbidden(res);
        if (!placesUgc) return reply(res, 503, { error: "Not configured", code: "places_off" });
        if (action === "ugc_delete_user") {
          await placesUgc.removeAll(body.userId);
          return reply(res, 200, { ok: true });
        }
        return reply(res, 200, { ok: true, item: await placesUgc.decide(body.userId, body.id, body.decision) });
      }
      // A photo or a PDF of an expense: kept as it is, and read for the owner to check.
      if (action === "finance_file") {
        if (!owner) return forbidden(res);
        if (!finance) return reply(res, 503, { error: "Not configured", code: "finance_off" });
        const file = cleanFile(body.file);
        await finance.putFile(file.id, file.bytes, file.type);
        const read = readInvoice
          ? await readInvoice(file).catch((err) => {
              console.error("invoice reading failed:", err.message);
              return null;
            })
          : null;
        return reply(res, 200, { fileId: file.id, read });
      }
      if (action === "finance_settings" || action === "finance_cleaning") {
        if (!owner) return forbidden(res);
        if (!finance) return reply(res, 503, { error: "Not configured", code: "finance_off" });
        await updateSettings(finance, (saved) => {
          if (action === "finance_settings") return cleanSettings(body, saved, now());
          const key = String(body.rentalKey ?? "").slice(0, 100);
          if (!saved || !key) throw new ContractError("bad_terms", "No terms yet");
          const others = saved.noCleaning.filter((k) => k !== key);
          return { ...saved, noCleaning: body.off ? [...others, key] : others };
        });
        return reply(res, 200, await financeNow((await finance.read()).entries));
      }
      if (action === "finance_add" || action === "finance_void") {
        if (!owner) return forbidden(res);
        if (!finance) return reply(res, 503, { error: "Not configured", code: "finance_off" });
        const who = { by: staff.email || "admin-token", nowMs: now() };
        const entries =
          action === "finance_add"
            ? await addEntry(finance, cleanEntry(body, { contracts: body.kind === "payout" ? await store.list() : [], nowMs: now() }), { ...who, twice: body.twice === true })
            : await voidEntry(finance, body.entryId, who);
        return reply(res, 200, await financeNow(entries));
      }
      // Free-text email to the guest. The address always comes from the order itself.
      if (action === "message") {
        if (!sendMessage) return reply(res, 503, { error: "Not configured", code: "mail_off" });
        const found = body.id ? await store.get(String(body.id)) : null;
        const booking = body.id ? null : (await listBookings()).find((b) => b.id === String(body.bookingId || ""));
        if (!found && !booking) return reply(res, 404, { error: "Not found", code: "not_found" });
        const target = found ? contractTarget(found.contract) : bookingTarget(booking);
        if (!canSee(staff, target.vehicleId)) return forbidden(res);
        if (!target.email) throw new ContractError("no_email", "The order has no email");
        const message = cleanMessage(body);
        // The answer to the first request was lost: it is already sent and recorded.
        if (found?.contract.audit?.some((a) => a.ev === "message" && a.sendId === message.sendId)) return reply(res, 200, { ok: true });
        try {
          await sendMessage(target, message, { staff });
        } catch (err) {
          console.error("guest message failed:", err.message);
          return reply(res, 502, { error: "The email was not sent", code: "mail_failed" });
        }
        if (found) {
          // Already sent: a failed note in the history must not look like a failed email.
          const entry = { t: now(), ev: "message", by: staff.email || "admin-token", subject: message.subject, sendId: message.sendId };
          await store
            .save({ ...found.contract, audit: [...(found.contract.audit || []), entry] }, { etag: found.etag })
            .catch((err) => console.error("guest message not recorded:", err.message));
        }
        return reply(res, 200, { ok: true });
      }
      if (action === "resend" || action === "cancel") {
        const found = await store.get(String(body.id || ""));
        if (!found) return reply(res, 404, { error: "Not found", code: "not_found" });
        if (!canSee(staff, vehicleOf(found.contract))) return forbidden(res);
        if (action === "cancel") {
          if (!UNSIGNED_STATUSES.includes(found.contract.status)) throw new ContractError("not_pending", "Only an unsigned contract can be cancelled", 409);
          await refuseInvoiced(`c:${found.contract.id}`);
          const cancelled = { ...found.contract, status: "cancelled", audit: [...found.contract.audit, { t: now(), ev: "cancelled" }] };
          await store.save(cancelled, { etag: found.etag });
          await onCancelled(cancelled).catch(() => {});
          return reply(res, 200, { ok: true });
        }
        const reissued = reissueToken(found.contract, { now: now() });
        const token = reissued.token;
        const contract = { ...reissued.contract, tokenSeal: sealToken(token, secret) };
        await store.save(contract, { etag: found.etag });
        let emailSent = true;
        try {
          await provider.invite(contract, token);
        } catch (err) {
          emailSent = false;
          console.error("invite email failed:", err.message);
        }
        return reply(res, 200, { link: signingLink(token, contract.language), emailSent });
      }
      if (["verify", "unverify", "kiosk", "countersign", "doc", "draft"].includes(action)) {
        const found = await store.get(String(body.id || ""));
        if (!found) return reply(res, 404, { error: "Not found", code: "not_found" });
        if (!canSee(staff, vehicleOf(found.contract))) return forbidden(res);
        const typedName = owner ? ownerSignerName : String(body.name || "").trim().slice(0, 120) || staff.email || "";
        const t = now();
        // What staff typed so far at pickup, saved as they type: leaving the screen
        // (handover report, a call, a reload) must not lose it.
        if (action === "draft") {
          if (!OPEN_STATUSES.includes(found.contract.status)) return reply(res, 200, { ok: true, saved: false });
          const raw = body.data && typeof body.data === "object" ? body.data : {};
          const data = Object.fromEntries(
            Object.entries(raw)
              .filter(([k, v]) => /^[A-Za-z]{2,32}$/.test(k) && typeof v === "string")
              .slice(0, 60)
              .map(([k, v]) => [k, v.slice(0, 200)]),
          );
          // Its own blob, last write wins: never races the contract record (a stale read of the
          // contract right after a write made every draft fail with an ETag conflict).
          await store.putDraft(found.contract.id, { at: t, by: staff.email || "admin-token", data });
          return reply(res, 200, { ok: true, saved: true });
        }
        // Staff photograph the documents themselves (the guest sent nothing before pickup).
        if (action === "doc") {
          if (!OPEN_STATUSES.includes(found.contract.status)) throw new ContractError("not_open", "The data is already checked", 409);
          if (!DOC_SLOTS.includes(body.slot)) throw new ContractError("doc_invalid", "Unknown document side");
          await store.putDoc(found.contract.id, body.slot, decodeDocJpeg(body.image));
          return reply(res, 200, { ok: true, slot: body.slot });
        }
        if (action === "verify") {
          // The wizard autosaves a draft while staff type: if that save lands between our
          // read and write, read again and redo (the draft never changes what we write).
          for (let attempt = 0; ; attempt++) {
            if (attempt > 0) {
              await new Promise((r) => setTimeout(r, 400 * attempt));
              const fresh = await store.get(found.contract.id);
              if (!fresh) return reply(res, 404, { error: "Not found", code: "not_found" });
              found.contract = fresh.contract;
              found.etag = fresh.etag;
            }
            try {
              return await verifyOnce();
            } catch (err) {
              if (attempt >= 2 || !/precondition|conflict/i.test(`${err?.name} ${err?.constructor?.name} ${err?.message}`)) throw err;
            }
          }
        }
        async function verifyOnce() {
          // The contract is signed with what the booking says now (mileage plan, dates, price).
          const booked = found.contract.source === "web" ? bookingOfContract(found.contract, await listBookings().catch(() => [])) : null;
          if (booked) found.contract = followBooking(found.contract, booked, { now: t });
          const data = validateSignData(body.data);
          const problem = signRuleProblems(data, found.contract)[0];
          if (problem) throw new ContractError(problem.code, `Rule failed: ${problem.field} ${problem.code}`);
          let base = found.contract;
          if (base.status === "pending") {
            // Typed by staff from the original documents at pickup: the photos are required too.
            const docHashes = {};
            for (const slot of DOC_SLOTS) {
              const jpg = await store.getDoc(base.id, slot);
              if (jpg) docHashes[slot] = sha256(jpg);
            }
            const missing = requiredDocSlots(data.docType).filter((slot) => !docHashes[slot]);
            if (missing.length) throw new ContractError("docs_required", `Missing document photos: ${missing.join(", ")}`);
            base = markSubmitted(base, { data, docHashes, ip: firstIp(req), userAgent: String(req.headers?.["user-agent"] || ""), now: t });
            base = { ...base, submission: { ...base.submission, byStaff: staff.email || "admin-token" } };
            base.audit[base.audit.length - 1] = { ...base.audit[base.audit.length - 1], ev: "filled_by_staff", by: staff.email || "admin-token" };
          }
          let verified = markVerified(base, { data, checks: body.checks || {}, by: staff.email || "admin-token", name: typedName, now: t });
          // A contract still on the one-day "DD/MM-NN" numbering moves to "YYYY-NN" here.
          if (OLD_DAY_NUMBER.test(String(verified.number || ""))) {
            verified = { ...verified, ...nextContractNumber(await store.list(), t) };
          }
          await store.save(verified, { etag: found.etag });
          return reply(res, 200, { contract: safe(adminDetail(verified)) });
        }
        if (action === "unverify") {
          // Back to the guest's data (e.g. the guest wants to change something before signing).
          if (!["verified", "guest_signed"].includes(found.contract.status)) throw new ContractError("not_verified", "Nothing to undo", 409);
          const back = {
            ...found.contract,
            status: "submitted",
            kiosk: null,
            otp: null,
            guestSignature: null,
            audit: [...found.contract.audit, { t, ev: "unverified", by: staff.email || "admin-token" }],
          };
          await store.save(back, { etag: found.etag });
          return reply(res, 200, { contract: safe(adminDetail(back)) });
        }
        if (action === "kiosk") {
          await requireCheckin(found.contract);
          const issued = issueKiosk(found.contract, { by: staff.email || "admin-token", now: t });
          await store.save(issued.contract, { etag: found.etag });
          return reply(res, 200, { url: `/sign/${issued.token}?lang=${found.contract.language}` });
        }
        // countersign: the lessor signs last; only now the PDF is built and sent.
        const c = found.contract;
        if (c.status !== "guest_signed") throw new ContractError("not_guest_signed", "The guest has not signed yet", 409);
        let ownerPng = null;
        let staffName = typedName;
        if (body.signature) ownerPng = decodeSignaturePng(body.signature);
        else {
          ownerPng = await storedSignatureOf(store, staff).catch(() => null);
          // A saved signature goes with its owner's name, not with a typed one.
          if (!owner) staffName = staff.name || typedName;
        }
        if (!ownerPng) throw new ContractError("signature_required", "Draw the lessor signature");
        const guestPng = await store.getSignature(c.id, "guest");
        if (!guestPng) throw new ContractError("signature_missing", "The guest signature is missing", 409);
        const data = c.verification.data;
        const docs = {};
        for (const slot of DOC_SLOTS) {
          const jpg = await store.getDoc(c.id, slot);
          if (jpg) docs[slot] = jpg;
        }
        const basePdfBytes = await loadBasePdf(c);
        const basePdfHash = sha256(basePdfBytes);
        // Contracts numbered "YYYY-NN" keep their number; any older one (created before the
        // yearly numbering) gets the next number of the year now.
        const numbering = SEQ_NUMBER.test(String(c.number || "")) ? {} : nextContractNumber(await store.list(), t);
        const contractNow = { ...c, ...numbering };
        const number = contractNow.number;
        const acta = c.guestSignature.acta || null;
        // Card of a site booking (Stripe): "VISA **** 4242 · holder" on the particular conditions.
        let card = "";
        if (cardOf && c.bookingRef) {
          try {
            const b = bookingOfContract(c, await listBookings());
            if (b?.paymentIntentId) card = cardText(await cardOf(b.paymentIntentId));
          } catch (err) {
            console.error("card lookup failed:", err.message);
          }
        }
        const pdfBytes = await buildSignedPdf({
          card,
          basePdfBytes,
          contract: contractNow,
          data,
          signaturePng: guestPng,
          docs,
          owner: { name: staffName, signaturePng: ownerPng },
          acta,
          meta: {
            signedAt: t,
            guestSignedAt: c.guestSignature.at,
            verified: { at: c.verification.at, by: c.verification.by, name: c.verification.name },
            readAt: c.audit.find((a) => a.ev === "contract_read")?.t || null,
            ip: c.guestSignature.ip,
            userAgent: c.guestSignature.userAgent,
            basePdfHash,
            signatureHash: c.guestSignature.signatureHash,
            emailCode: c.guestSignature.emailCode !== false,
            cardAuthorization: c.guestSignature.consents?.cardAuthorization,
          },
        });
        const signed = markSigned(contractNow, {
          pdfHash: sha256(pdfBytes),
          basePdfHash,
          owner: { name: staffName, by: staff.email || "admin-token", signatureHash: sha256(ownerPng) },
          now: t,
        });
        await store.save(signed, { etag: found.etag });
        await store.putPdf(signed, pdfBytes);
        await store.putSignature(c.id, "lessor", ownerPng).catch(() => {});
        // The check-in report gets the same two signatures (it is annex I-A).
        if (actas && acta) {
          try {
            const current = await actas.get(c.id, "checkin");
            if (current?.acta?.status === "draft") {
              await signActa({
                actas,
                loadDiagram,
                contract: signed,
                kind: "checkin",
                by: staff.email || "admin-token",
                patch: { ...actaPatch(acta), staffName, guestName: data.fullName },
                staffSignature: ownerPng,
                guestSignature: guestPng,
                now,
              });
            }
          } catch (err) {
            console.error("check-in report signing failed:", err.message);
          }
        }
        try {
          await onSigned(signed);
        } catch (err) {
          console.error("after-sign check failed:", err.message);
        }
        let emails = [];
        try {
          emails = await sendSigned(signed, pdfBytes, openToken(c.tokenSeal, secret));
        } catch (err) {
          console.error("signed copy email failed:", err.message);
        }
        // Interior Ministry (Real Decreto 933/2021): reported as soon as the contract is signed.
        let latest = signed;
        if (ses) {
          try {
            latest = (await sesSend(signed)) || signed;
          } catch (err) {
            console.error("ministry report failed:", err.message);
          }
        }
        return reply(res, 200, { contract: safe(adminDetail(latest)), emailed: emails.length > 0 && emails.every((x) => x === "fulfilled") });
      }
      return reply(res, 400, { error: "Unknown action", code: "bad_action" });
    } catch (err) {
      return fail(res, err);
    }
  }

  /** The check-in report must have at least the mileage and the fuel before the signatures. */
  async function requireCheckin(contract) {
    const acta = actas ? (await actas.get(contract.id, "checkin"))?.acta : null;
    if (!acta || !Number.isInteger(acta.odometerKm) || !Number.isInteger(acta.fuel)) {
      throw new ContractError("acta_required", "Fill in the check-in report (mileage and fuel) first", 409);
    }
    return acta;
  }

  async function load(token) {
    const id = tokenId(token);
    if (!id) throw new ContractError("not_found", "Link not valid", 404);
    const found = await store.get(id);
    const via = found ? tokenKind(found.contract, token, now()) : null;
    if (!via) throw new ContractError("not_found", "Link not valid or expired", 404);
    return { ...found, via };
  }

  /** The kiosk (signature in person) only works on a device where staff is logged in. */
  async function requireStaffHere(req, contract) {
    const staff = await whoIs(req);
    if (!staff || !canSee(staff, vehicleOf(contract))) {
      throw new ContractError("staff_session_required", "Open this page from the admin on the staff device", 403);
    }
    return staff;
  }

  /** Staff logged in on this device, for the lessor signature right after the guest's. */
  async function lessorHere(req, contract) {
    const staff = await whoIs(req).catch(() => null);
    if (!staff || !canSee(staff, vehicleOf(contract))) return null;
    const owner = staff.role === "owner";
    return {
      owner,
      name: owner ? ownerSignerName : staff.name || "",
      storedSignature: !!(await storedSignatureOf(store, staff).catch(() => null)),
    };
  }

  async function guest(req, res) {
    try {
      if (req.method === "GET") {
        const found = await load(req.query?.token);
        const c = found.contract;
        // Before signing in person: the contract filled in with the checked data, unsigned.
        if (req.query?.pdf === "draft") {
          if (found.via !== "kiosk" || c.status !== "verified" || !loadBasePdf) {
            return reply(res, 404, { error: "No draft", code: "not_found" });
          }
          const acta = actas ? (await actas.get(c.id, "checkin").catch(() => null))?.acta : null;
          const pdf = await buildDraftPdf({ basePdfBytes: await loadBasePdf(c), contract: c, data: c.verification.data, acta, at: now() });
          res.setHeader("Content-Type", "application/pdf");
          res.setHeader("Content-Disposition", `inline; filename="contrato-borrador-${numberForFile(c)}.pdf"`);
          res.setHeader("Cache-Control", "no-store");
          return res.status(200).send(Buffer.from(pdf));
        }
        // The signed copy, for the guest's booking page (the link from the email is the key).
        if (req.query?.pdf) {
          const pdf =
            c.status === "signed" && found.via === "guest"
              ? (await store.getFinalPdf?.(c).catch(() => null)) || (await store.getPdf(c))
              : null;
          if (!pdf) return reply(res, 404, { error: "No signed PDF", code: "not_found" });
          res.setHeader("Content-Type", "application/pdf");
          res.setHeader("Content-Disposition", `attachment; filename="contrato-alquiler-${numberForFile(c)}.pdf"`);
          return res.status(200).send(pdf);
        }
        // First opening only, so the owner sees "opened" without a write per page view.
        if (found.via === "guest" && c.status === "pending" && !c.viewedAt) {
          const t = now();
          const viewed = { ...c, viewedAt: t, audit: [...c.audit, { t, ev: "viewed" }] };
          await store.save(viewed, { etag: found.etag }).catch(() => {});
        }
        const view = publicView(c);
        if (found.via === "guest" && c.status === "submitted") view.submitted = c.submission?.data || null;
        if (found.via === "kiosk") {
          const acta = actas ? (await actas.get(c.id, "checkin"))?.acta : null;
          view.kiosk = true;
          view.data = c.verification.data;
          view.verified = { at: c.verification.at, name: c.verification.name };
          view.acta = acta ? actaFields(acta) : null;
          view.email = c.email;
          view.lessor = await lessorHere(req, c);
        }
        return reply(res, 200, { contract: view });
      }
      if (req.method !== "POST") return reply(res, 405, { error: "Method not allowed" });
      const body = req.body || {};
      const found = await load(body.token);
      const c = found.contract;
      const t = now();
      const guestOpen = () => {
        if (found.via !== "guest" || !OPEN_STATUSES.includes(c.status)) {
          throw new ContractError("not_open", "The data is already being checked", 409);
        }
      };

      // ── on the guest's own device, before pickup ──
      if (body.action === "doc") {
        guestOpen();
        if (!DOC_SLOTS.includes(body.slot)) throw new ContractError("doc_invalid", "Unknown document side");
        const jpg = decodeDocJpeg(body.image);
        await store.putDoc(c.id, body.slot, jpg);
        return reply(res, 200, { ok: true, slot: body.slot });
      }

      // The guest scrolled through the whole contract on the signing page (once).
      if (body.action === "read") {
        if (!c.audit.some((a) => a.ev === "contract_read")) {
          const read = { ...c, audit: [...c.audit, { t, ev: "contract_read", ...(found.via === "kiosk" ? { kiosk: true } : {}) }] };
          await store.save(read, { etag: found.etag });
        }
        return reply(res, 200, { ok: true });
      }

      // Read the uploaded document photos and suggest the form fields (guest checks them).
      if (body.action === "extract") {
        guestOpen();
        if (!extractDocs) return reply(res, 200, { ok: false, reason: "off" });
        const used = c.audit.filter((a) => a.ev === "docs_read").length;
        if (used >= 8) return reply(res, 200, { ok: false, reason: "limit" });
        const docs = {};
        for (const slot of DOC_SLOTS) {
          const jpg = await store.getDoc(c.id, slot);
          if (jpg) docs[slot] = jpg;
        }
        if (!Object.keys(docs).length) return reply(res, 200, { ok: false, reason: "no_photos" });
        let result = null;
        try {
          result = await extractDocs(docs);
        } catch (err) {
          console.error("document reading failed:", err.message);
        }
        const logged = { ...c, audit: [...c.audit, { t, ev: "docs_read", ok: !!result }] };
        await store.save(logged, { etag: found.etag }).catch(() => {});
        if (!result) return reply(res, 200, { ok: false, reason: "unread" });
        return reply(res, 200, { ok: true, ...result });
      }

      // Data + document photos sent; the signature happens at pickup, in person.
      if (body.action === "submit") {
        guestOpen();
        const data = validateSignData(body.data);
        const problem = signRuleProblems(data, c)[0];
        if (problem) throw new ContractError(problem.code, `Rule failed: ${problem.field} ${problem.code}`);
        const docHashes = {};
        for (const slot of DOC_SLOTS) {
          const jpg = await store.getDoc(c.id, slot);
          if (jpg) docHashes[slot] = sha256(jpg);
        }
        const missing = requiredDocSlots(data.docType).filter((slot) => !docHashes[slot]);
        if (missing.length) throw new ContractError("docs_required", `Missing document photos: ${missing.join(", ")}`);
        const unsureDocs = unsureDocSlots(c, docHashes, body.checkedDocs);
        const submitted = markSubmitted(c, { data, docHashes, unsureDocs, ip: firstIp(req), userAgent: String(req.headers?.["user-agent"] || ""), now: t });
        await store.save(submitted, { etag: found.etag });
        try {
          await onSubmitted(submitted);
        } catch (err) {
          console.error("submitted notice failed:", err.message);
        }
        return reply(res, 200, { ok: true });
      }

      // ── on the staff device, at pickup (kiosk link from the admin) ──
      if (body.action === "code" || body.action === "sign") {
        if (found.via !== "kiosk") throw new ContractError("in_person_required", "The contract is signed in person at pickup", 403);
        const staff = await requireStaffHere(req, c);
        // The kiosk link stays open after the guest signed (for the lessor), not for signing again.
        if (c.status !== "verified") throw new ContractError("not_open", "Already signed by the guest", 409);
        if (body.action === "code") {
          const issued = issueOtp(c, { now: t, secret });
          await store.save(issued.contract, { etag: found.etag });
          await sendCode(issued.contract, issued.code);
          return reply(res, 200, { sent: true, emailHint: publicView(issued.contract).emailHint });
        }
        const consents = requireConsents(body.consents);
        const signaturePng = decodeSignaturePng(body.signature);
        const acta = await requireCheckin(c);
        // The email code, unless the guest cannot open the mailbox at pickup: then the
        // identity rests on the original documents staff have just checked (logged).
        const noCode = body.noCode === true;
        if (!noCode) {
          const checked = checkOtp(c, body.code, { now: t, secret });
          if (!checked.ok) {
            if (checked.contract !== c) await store.save(checked.contract, { etag: found.etag });
            const status = checked.reason === "too_many_attempts" ? 429 : 400;
            throw new ContractError(checked.reason, `Code check failed: ${checked.reason}`, status);
          }
        }
        await store.putSignature(c.id, "guest", signaturePng);
        const guestSigned = markGuestSigned(c, {
          consents,
          signatureHash: sha256(signaturePng),
          ip: firstIp(req),
          userAgent: String(req.headers?.["user-agent"] || ""),
          staff: staff.email || "admin-token",
          now: t,
        });
        // What the guest saw on annex I-A when signing: the PDF is built from this copy.
        guestSigned.guestSignature.acta = { ...actaFields(acta), datetime: acta.datetime || spainWallClock(t) };
        guestSigned.guestSignature.emailCode = !noCode;
        if (noCode) guestSigned.audit.push({ t, ev: "signed_without_code", by: staff.email || "admin-token" });
        await store.save(guestSigned, { etag: found.etag });
        return reply(res, 200, { ok: true, id: c.id, lessor: await lessorHere(req, c) });
      }
      return reply(res, 400, { error: "Unknown action", code: "bad_action" });
    } catch (err) {
      return fail(res, err);
    }
  }

  return { admin, guest };
}
