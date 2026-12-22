// A free-text email from staff to the guest of an order (admin, "Написать письмо").
import { vehicleOf } from "../../shared/vehicles.js";
import { ContractError } from "./contracts.js";
import { brandedHtml, ownerContact } from "./contract-email.js";
import { esc, postToResend } from "./email.js";

const FROM = "Camper Retreat VLC <info@campervlc.com>";
export const MAX_SUBJECT = 150;
export const MAX_TEXT = 5000;

/** Checked fields of the form, or a ContractError. */
export function cleanMessage(body) {
  const subject = String(body.subject ?? "")
    .replace(/\s+/g, " ")
    .trim();
  const text = String(body.text ?? "")
    .replace(/\r\n?/g, "\n")
    .trim();
  const sendId = String(body.sendId ?? "");
  if (!subject || subject.length > MAX_SUBJECT)
    throw new ContractError("bad_subject", `Subject: 1 to ${MAX_SUBJECT} characters`);
  if (!text || text.length > MAX_TEXT)
    throw new ContractError("bad_text", `Text: 1 to ${MAX_TEXT} characters`);
  if (!/^[\w-]{16,64}$/.test(sendId)) throw new ContractError("bad_send_id", "sendId is required");
  return { subject, text, sendId };
}

/**
 * The email itself. Replies go to the owner's mailbox (and to the manager who
 * wrote), because campervlc.com has no incoming mail; the owner gets a blind copy.
 * @param target { email, language } of the contract or the site booking
 */
export function buildGuestMessage(target, { subject, text }, { staff, owner = ownerContact() }) {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
  const replyTo = [owner];
  if (staff?.role === "manager" && staff.email && staff.email.toLowerCase() !== owner.toLowerCase())
    replyTo.unshift(staff.email);
  return {
    from: FROM,
    to: target.email,
    bcc: owner,
    reply_to: replyTo,
    subject,
    text,
    html: brandedHtml({
      lang: target.language || "en",
      title: subject,
      preheader: text.slice(0, 120),
      body: paragraphs,
    }),
  };
}

/** The same sendId never sends twice (Resend keeps the key for 24 hours). */
export const sendGuestMessage = (target, message, { staff, send = postToResend }) =>
  send(buildGuestMessage(target, message, { staff }), {
    idempotencyKey: `guest-message/${message.sendId}`,
  });

/** The addressee of an order: a contract or a site booking. */
export const contractTarget = (c) => ({
  email: c.email || "",
  language: c.language,
  vehicleId: vehicleOf(c),
});
export const bookingTarget = (b) => ({
  email: b.guestEmail || "",
  language: b.language || "es",
  vehicleId: vehicleOf(b),
});
