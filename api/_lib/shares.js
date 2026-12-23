// Whose money it is: every movement of "Финансы" divided between two participants
// ("a" and "b"). The terms (percent, cleaning fee, names, opening shares) are private:
// they are read from the settings the owner saved, never written in this public code.
//
// settings: {
//   startDate, opening: { a, b },
//   terms: [{ from, sharedA, vehicles: { [id]: { incomeA, expenseA, cleaning } } }],  percents of "a"
//   noCleaning: [rentalKey]
// }
const cents = (n) => Math.round((Number(n) || 0) * 100);

/** The terms in force on a day: the latest that began by then, else the first. */
export function termsOn(settings, date) {
  const list = [...settings.terms].sort((x, y) => (x.from < y.from ? -1 : 1));
  return list.filter((t) => t.from <= date).at(-1) || list[0];
}

/** Exact, with parts of a cent: rounding every line would favour the same person each time. */
const split = (total, percentA) => {
  const b = (total * (100 - percentA)) / 100;
  return { a: total - b, b };
};
/** To euros; "a" takes what is left after "b", so the two always add up to the whole. */
const euros = ({ a, b }) => {
  const whole = Math.round(a + b);
  const roundB = Math.round(Number(b.toFixed(6)));
  return { a: (whole - roundB) / 100 || 0, b: roundB / 100 || 0 };
};

/** The share of a whole rental after `total` cents have come in for it. */
function rentalShare(total, { incomeA, cleaning = 0 }, withCleaning) {
  const fee = withCleaning && total >= cents(cleaning) ? cents(cleaning) : 0;
  const rest = split(total - fee, incomeA);
  return { a: rest.a + fee, b: rest.b, fee };
}

const OWNER = { shared: null, a: 100, b: 0 };
/** Private money of one participant says nothing about the profit of the business. */
const isBusiness = (row) => row.type !== "personal" && row.type !== "tax";

/**
 * `rows`: the movements of financeView. Rental money carries `rentalKey` (and `cancelled`),
 * typed entries carry `type` and `owner`, a company tax carries `from` and `to`, or an owner.
 * A rental keeps the terms of its first payment.
 * @returns {{ byRow: Record<string, {a: number, b: number}>, a: number, b: number, total: number, undivided: string[] }} euros
 */
export function sharesOf(rows, settings) {
  const live = rows.filter((r) => !r.voided).sort((x, y) => (x.date === y.date ? 0 : x.date < y.date ? -1 : 1));
  const parts = new Map();
  const undivided = [];
  const rentals = new Map();
  for (const r of live) {
    if (r.type === "tax" && !r.owner) continue;
    const amount = cents(r.amount);
    if (r.rentalKey) {
      // By the running total of the rental: a deposit and a balance bring one cleaning fee,
      // and a refund gives back exactly what was shared out.
      const seen = rentals.get(r.rentalKey) || { total: 0, a: 0, b: 0, fee: 0, terms: termsOn(settings, r.date).vehicles[r.vehicleId] };
      if (!seen.terms) {
        undivided.push(r.id);
        continue;
      }
      const total = seen.total + amount;
      // What came before the start was shared out with the fee, whatever happened to the rental later.
      const withCleaning = r.date < settings.startDate || (!r.cancelled && !(settings.noCleaning || []).includes(r.rentalKey));
      const now = rentalShare(total, seen.terms, withCleaning);
      // `fee` marks the line where the fee can be switched off: the one it came from, or,
      // when that was before the start, the first payment after it.
      const fee = now.fee > seen.fee || (now.fee > 0 && amount > 0 && !seen.marked && r.date >= settings.startDate);
      parts.set(r.id, { a: now.a - seen.a, b: now.b - seen.b, fee });
      rentals.set(r.rentalKey, { ...seen, ...now, total, marked: seen.marked || (fee && r.date >= settings.startDate) });
      continue;
    }
    const terms = termsOn(settings, r.date);
    const percentA = OWNER[r.owner] ?? (r.owner === "shared" ? terms.sharedA : (terms.vehicles[r.vehicleId]?.expenseA ?? terms.sharedA));
    parts.set(r.id, split(amount, percentA));
  }
  for (const r of live) {
    if (r.type !== "tax" || r.owner) continue;
    // Before the start only a part of the money is known here: such a profit would be wrong.
    if (r.from < settings.startDate) {
      undivided.push(r.id);
      continue;
    }
    const profit = { a: 0, b: 0 };
    for (const o of live) {
      const p = parts.get(o.id);
      if (p && isBusiness(o) && o.date >= r.from && o.date <= r.to) {
        profit.a += p.a;
        profit.b += p.b;
      }
    }
    const [a, b] = [Math.max(0, profit.a), Math.max(0, profit.b)];
    if (a + b === 0) undivided.push(r.id);
    else parts.set(r.id, split(cents(r.amount), (100 * a) / (a + b)));
  }
  const sum = { a: cents(settings.opening.a), b: cents(settings.opening.b) };
  let total = sum.a + sum.b;
  const byRow = {};
  for (const r of live) {
    if (r.date < settings.startDate) continue; // already inside the opening shares
    total += cents(r.amount);
    const p = parts.get(r.id);
    if (!p) continue;
    sum.a += p.a;
    sum.b += p.b;
    byRow[r.id] = { ...euros(p), ...(p.fee ? { fee: true } : {}) };
  }
  const late = new Set(live.filter((r) => r.date >= settings.startDate).map((r) => r.id));
  return { byRow, ...euros(sum), total: total / 100, undivided: undivided.filter((id) => late.has(id)) };
}
