/**
 * What a training package costs for a number of months. The same rule as the server
 * (api/server/src/lib/trainingPrice.ts), so the total shown is the total charged:
 * a bundle price set for that length wins; otherwise the monthly rate × months.
 */
export function trainingPrice(plans = [], months) {
  const tiers = [...plans].filter((t) => t.months > 0).sort((a, b) => a.months - b.months);
  if (!tiers.length || !Number.isInteger(months) || months < 1) return null;
  const perMonth = tiers[0].price / tiers[0].months;
  const fullPrice = Math.round(perMonth * months);
  const exact = tiers.find((t) => t.months === months);
  return exact
    ? { price: exact.price, fullPrice: Math.max(fullPrice, exact.price), bundle: exact.price < fullPrice, perMonth }
    : { price: fullPrice, fullPrice, bundle: false, perMonth };
}

/** The lengths offered as one-tap choices: the usual ones plus any bundle lengths, up to the cap. */
export function quickMonths(plans = [], maxMonths = 12) {
  const set = new Set([1, 3, 6, 12, ...plans.map((t) => t.months)]);
  return [...set].filter((m) => m >= 1 && m <= maxMonths).sort((a, b) => a - b);
}

/** "10" for a bundle 10% under the monthly rate × months (0 when there's no saving). */
export const savingPercent = (quote) => (quote?.bundle && quote.fullPrice ? Math.round((1 - quote.price / quote.fullPrice) * 100) : 0);

export const monthsLabel = (months) => `${months} month${months === 1 ? "" : "s"}`;

/** A short line about a coach for cards: who they coach and how long they've coached. */
export function coachMeta(coach = {}) {
  const ages = (coach.ageGroups || []).map((a) => a.replace(/\s*\(.*\)/, ""));
  const years = coach.experienceYears > 0 ? `${coach.experienceYears} yrs coaching` : "";
  return [...ages, years].filter(Boolean).join(" · ");
}
