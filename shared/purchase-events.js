// What the "payment succeeded" page tells Google about a paid booking.
// One place for both events so the browser page and the tests agree.
//
// - GA4 `purchase` (stream G-RQ04WD7B4G, account "Camper Retreat VLC" under the
//   owner's main Google login, created 2026-12-05; the old G-83QK16R5R5 was in
//   an account nobody could find).
// - Google Ads conversion "Покупка" (account 241-125-4841 "Camper Retreat VLC",
//   created 2026-11-30). Without this event the Ads account sees clicks and
//   spend but no bookings.
//
// Value = the FULL booking price with IVA, also when the guest paid only the
// 50 % deposit (owner's decision, 2026-11-30): the rest is paid before pickup,
// so ad return is measured against the whole booking. Old sessions without a
// stored total fall back to the amount actually paid.
//
// Both events carry the Stripe session id as transaction_id, so a reload or a
// second visit to the page is not counted twice.

export const ADS_PURCHASE_SEND_TO = "AW-18597965676/S2H-CMOhyMIdEOzemaRF";

export function purchaseEvents(sessionId, booking) {
  const total = Number(booking.totalWithIva);
  const value = Number.isFinite(total) && total > 0 ? total : booking.amountPaid;
  return [
    {
      name: "purchase",
      params: {
        transaction_id: sessionId,
        currency: "EUR",
        value,
        coupon: booking.promoCode ?? undefined,
      },
    },
    {
      name: "conversion",
      params: {
        send_to: ADS_PURCHASE_SEND_TO,
        value,
        currency: "EUR",
        transaction_id: sessionId,
      },
    },
  ];
}
