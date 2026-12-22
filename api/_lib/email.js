// Booking-change emails, sent through Resend from info@campervlc.com.
import { vehicleLabel, vehicleOf } from "../../shared/vehicles.js";
import { balanceDueOf, overpaidOf, receivedOf } from "../../shared/booking-changes.js";
import { ownerTo } from "./vehicles.js";
import { ruDay, ruExtras, ruNights, ruRange } from "./staff-text.js";

const FROM = "Camper Retreat VLC <info@campervlc.com>";
const REPLY_TO = "info@campervlc.com";

export function siteUrl() {
  return process.env.SITE_URL || "https://campervlc.com";
}

export function manageBookingUrl(bookingRef) {
  return `${siteUrl()}/manage-booking?ref=${encodeURIComponent(bookingRef)}`;
}

export function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function range(s) {
  return `${s.startDate} ${s.pickupTime} → ${s.endDate} ${s.returnTime}`;
}

function extrasList(ids) {
  const optional = (ids || []).filter((id) => id !== "cleaning_fee");
  return optional.length ? optional.join(", ") : "none";
}

// Resend answers 4xx/5xx with a JSON body and fetch does not reject on those,
// so check the status and throw. The API key is never logged.
// idempotencyKey: a repeated request with the same key is not sent again.
export async function postToResend(body, { fetchImpl = fetch, idempotencyKey = null } = {}) {
  const res = await fetchImpl("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "<response body unreadable>");
    console.error(`Resend send FAILED: ${res.status} · to=${body.to} · subject=${body.subject} · ${detail}`);
    throw new Error(`Resend ${res.status} for ${body.to}: ${detail}`);
  }
  return res.json().catch(() => ({}));
}

function settlementLine(change, booking, payUrl) {
  const s = change.settlement;
  if (s.type === "refund") {
    return `<p><strong>Refund:</strong> €${s.amount} back to your card. It usually arrives within 5–10 business days.</p>`;
  }
  if (s.type === "charge") {
    return `<p><strong>Paid for this change:</strong> €${s.amount} ✅</p>${change.excess > 0 ? `<p>You had already paid the balance in the meantime, so we have refunded €${change.excess} to your card. It usually arrives within 5–10 business days.</p>` : ""}`;
  }
  const due = balanceDueOf(booking);
  if (due > 0) {
    return `<p><strong>Balance due on pickup:</strong> €${due}</p>${payUrl ? `<p>You can also pay it online by card: <a href="${esc(payUrl)}">pay €${due}</a></p>` : ""}`;
  }
  return `<p>Nothing more to pay.</p>`;
}

export function buildChangeEmails(booking, change, { payUrl = null } = {}) {
  const old = change.old;
  const now = change.new;
  const byHand = receivedOf(booking);
  const over = overpaidOf(booking);
  const datesChanged =
    old.startDate !== now.startDate ||
    old.endDate !== now.endDate ||
    old.pickupTime !== now.pickupTime ||
    old.returnTime !== now.returnTime;
  const added = now.extraIds.filter((id) => !old.extraIds.includes(id));
  const removed = old.extraIds.filter((id) => !now.extraIds.includes(id));
  const retentionLine = change.retention
    ? `<p><strong>Retained for removed nights (${change.retentionPct}%, clause 4.1):</strong> €${change.retention}</p>`
    : "";

  const guest = {
    from: FROM,
    to: booking.guestEmail,
    reply_to: REPLY_TO,
    subject: `Booking updated – ${booking.bookingRef}`,
    html: `
      <h2>Hi ${esc(booking.guestFirstName)}, your booking has been updated</h2>
      <p><strong>Booking reference:</strong> ${esc(booking.bookingRef)}</p>
      <p><strong>Dates:</strong> ${esc(range(now))} (${now.nights} nights)</p>
      ${datesChanged ? `<p style="color:#666">Previously: ${esc(range(old))} (${old.nights} nights)</p>` : ""}
      <p><strong>Extras:</strong> ${esc(extrasList(now.extraIds))}</p>
      <hr />
      <p><strong>New total (incl. IVA 21%):</strong> €${now.totalWithIva}</p>
      ${retentionLine}
      <p><strong>Paid so far:</strong> €${Math.round((now.amountPaid + byHand) * 100) / 100}</p>
      ${settlementLine(change, booking, payUrl)}
      <hr />
      <p>See or change your booking: <a href="${manageBookingUrl(booking.bookingRef)}">${manageBookingUrl(booking.bookingRef)}</a></p>
      <p>Questions? Reply to this email or WhatsApp us.</p>
      <p>— Camper Retreat VLC team</p>
    `,
  };

  const stripeIds = [
    ...(change.refunds || []).map((r) => `возврат ${r.refundId} (${r.amount} € из ${r.paymentIntentId})`),
    change.payment ? `оплата ${change.payment.paymentIntentId} (${change.payment.amount} €)` : null,
  ].filter(Boolean);

  const settled = {
    refund: `вернули гостю ${change.settlement.amount} €`,
    charge: `гость доплатил картой ${change.settlement.amount} €`,
    balance: `гость доплатит при выдаче на ${change.settlement.amount} € больше`,
  };
  const owner = {
    from: FROM,
    to: ownerTo(vehicleOf(booking), process.env.OWNER_EMAIL),
    reply_to: REPLY_TO,
    subject: `Бронь изменена: ${booking.guestFirstName} ${booking.guestLastName} · ${booking.bookingRef}`,
    html: `
      <h2>${change.by ? `Бронь изменена в админке (${esc(change.by)})` : "Гость изменил бронь"}</h2>
      ${
        datesChanged
          ? `<p style="font-size:16px;color:#b42318"><strong>⚠️ Исправьте даты в календаре Yescapa вручную.</strong></p>`
          : ""
      }
      <p><strong>Номер брони:</strong> ${esc(booking.bookingRef)}</p>
      <p><strong>Автодом:</strong> ${esc(vehicleLabel(vehicleOf(booking)))}</p>
      <p><strong>Гость:</strong> ${esc(booking.guestFirstName)} ${esc(booking.guestLastName)} · ${esc(booking.guestEmail)} · ${esc(booking.guestPhone)}</p>
      <p><strong>Было:</strong> ${esc(ruRange(old))} (${ruNights(old.nights)})<br/><strong>Стало:</strong> ${esc(ruRange(now))} (${ruNights(now.nights)})</p>
      <p><strong>Добавлены допы:</strong> ${esc(ruExtras(added))} · <strong>убраны:</strong> ${esc(ruExtras(removed))}</p>
      <hr />
      <p><strong>Всего с IVA:</strong> ${old.totalWithIva} € → ${now.totalWithIva} €</p>
      ${change.retention ? `<p><strong>Удержали за убранные ночи (${change.retentionPct}%, пункт 4.1):</strong> ${change.retention} €</p>` : ""}
      <p><strong>Получено картой:</strong> ${old.amountPaid} € → ${now.amountPaid} €</p>
      ${byHand > 0 ? `<p><strong>Получено вручную:</strong> ${byHand} €</p>` : ""}
      ${over > 0 ? `<p style="color:#b42318"><strong>Вручную получено на ${over} € больше, чем оставалось.</strong> Сами эти деньги не вернутся: решите с гостем.</p>` : ""}
      <p><strong>Осталось взять при выдаче:</strong> ${balanceDueOf(booking, old.balanceDue)} € → ${balanceDueOf(booking, now.balanceDue)} €</p>
      <p><strong>Расчет за изменение:</strong> ${settled[change.settlement.type] || "без доплаты и возврата"}</p>
      ${change.excess > 0 ? `<p style="color:#b42318"><strong>На карту возвращено ${change.excess} €:</strong> остаток был уже оплачен другим платежом или наличными. Проверьте возврат в Stripe.</p>` : ""}
      ${stripeIds.length ? `<p><strong>Stripe:</strong> ${esc(stripeIds.join(" · "))}</p>` : ""}
      <p style="color:#666">Номер изменения ${esc(change.id)}, ${esc(ruDay(String(change.at).slice(0, 10)))}</p>
    `,
  };

  return { guest, owner, datesChanged };
}

/** The guest paid for a move onto dates taken in the meantime: refunded, nothing changed. */
export function buildRefusedChangeEmail(booking, plan) {
  return {
    from: FROM,
    to: booking.guestEmail,
    reply_to: REPLY_TO,
    subject: `Your booking was not changed, payment refunded – ${booking.bookingRef}`,
    html: `
      <p>Hi ${esc(booking.guestFirstName)},</p>
      <p>While you were paying, someone else booked some of the new days you chose (${esc(plan.after.startDate)} → ${esc(plan.after.endDate)}). We have refunded this payment in full. It usually arrives within 5–10 business days.</p>
      <p>Your booking ${esc(booking.bookingRef)} stays as it was: ${esc(booking.startDate)} → ${esc(booking.endDate)}.</p>
      <p>To choose other dates: <a href="${manageBookingUrl(booking.bookingRef)}">${manageBookingUrl(booking.bookingRef)}</a></p>
      <p>Camper Retreat VLC team</p>
    `,
  };
}

/** Sends both emails; failures are logged, never thrown — the change is already saved. */
export async function sendChangeEmails(booking, change, { send = postToResend, payUrl = null } = {}) {
  const { guest, owner } = buildChangeEmails(booking, change, { payUrl });
  const [g, o] = await Promise.allSettled([send(guest), send(owner)]);
  if (g.status === "rejected") console.error("change email to guest failed for", booking.bookingRef, "-", g.reason);
  if (o.status === "rejected") console.error("change email to owner failed for", booking.bookingRef, "-", o.reason);
}

/** The balance was paid by card (api/_lib/balance.js). `entry.excess` went back to the card. */
export function buildBalanceEmails(booking, entry) {
  const due = balanceDueOf(booking);
  const url = manageBookingUrl(booking.bookingRef);
  return {
    guest: {
      from: FROM,
      to: booking.guestEmail,
      reply_to: REPLY_TO,
      subject: `${entry.amount > 0 ? "Payment received" : "Payment refunded"}: ${booking.bookingRef}`,
      html: `
      <p>Hi ${esc(booking.guestFirstName)},</p>
      ${entry.amount > 0 ? `<p>We have received your payment of €${entry.amount} for booking ${esc(booking.bookingRef)} (${esc(booking.startDate)} → ${esc(booking.endDate)}).</p>` : ""}
      ${entry.excess > 0 ? `<p>€${entry.excess} was more than the balance of your booking, so we have refunded it to your card. It usually arrives within 5–10 business days.</p>` : ""}
      ${booking.status === "cancelled" ? "" : `<p>${due > 0 ? `Balance due on pickup: €${due}.` : "Nothing more to pay."}</p>`}
      <p>Your booking: <a href="${url}">${url}</a></p>
      <p>Camper Retreat VLC team</p>
    `,
    },
    owner: {
      from: FROM,
      to: ownerTo(vehicleOf(booking), process.env.OWNER_EMAIL),
      reply_to: REPLY_TO,
      subject: `${entry.amount > 0 ? `Доплата картой ${entry.amount} €` : "Доплата возвращена"}: ${`${booking.guestFirstName} ${booking.guestLastName}`.replace(/[\r\n]/g, " ")} · ${booking.bookingRef}`,
      html: `
      <h2>${entry.amount > 0 ? `Гость доплатил картой ${entry.amount} €` : "Доплата картой возвращена гостю"}</h2>
      <p><strong>Номер брони:</strong> ${esc(booking.bookingRef)}</p>
      ${booking.status === "cancelled" ? "<p><strong>Бронь отменена.</strong></p>" : `<p><strong>Осталось взять при выдаче:</strong> ${due} €</p>`}
      ${entry.excess > 0 ? `<p style="color:#b42318"><strong>Лишние ${entry.excess} € возвращены на карту:</strong> столько уже не требовалось. Проверьте возврат в Stripe.</p>` : ""}
      <p><strong>Stripe:</strong> ${esc(entry.paymentIntentId)}</p>
    `,
    },
  };
}

export async function sendBalanceEmails(booking, entry, { send = postToResend } = {}) {
  const { guest, owner } = buildBalanceEmails(booking, entry);
  const sent = await Promise.allSettled([send(guest), send(owner)]);
  for (const r of sent) if (r.status === "rejected") console.error("balance email failed for", booking.bookingRef, "-", r.reason);
}
