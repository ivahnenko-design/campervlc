// Yescapa calendar events the site must ignore (by UID). TEMPORARY.
// 38413048: the owner's own "Uso personal" block 24.12.2026–01.01.2027. The owner
// removed it on Yescapa on 2026-12-05, but Yescapa's export feed kept it, so the
// site still showed the dates taken and the owner could not book his own trip.
// Remove this entry once that booking is made (the trip's own booking then keeps
// the dates closed on the site) — or after 2027-01-02, when it no longer matters.
export const IGNORED_ICAL_UIDS = ["38413048@www.yescapa.es"];

/** @param {string | null | undefined} uid */
export function isIgnoredIcalUid(uid) {
  return !!uid && IGNORED_ICAL_UIDS.includes(uid.trim());
}
