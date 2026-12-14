/**
 * What a training package costs for a given number of months.
 *
 * A package sells by the month. The admin can also set bundle prices for particular lengths
 * (say 3 months for less than three times the monthly price); when the player picks one of
 * those lengths the bundle price is charged, otherwise it's the monthly rate × months.
 * The website and the checkout use this same rule, so the total a player sees is the total
 * they pay.
 */
export const DEFAULT_MAX_MONTHS = 12;
export const MAX_MONTHS_LIMIT = 24;

type Tier = { months: number; price: number };

export function maxMonthsFor(pkg: { maxMonths?: number; plans?: Tier[] }) {
    const longestTier = Math.max(0, ...(pkg.plans || []).map(tier => tier.months));
    const cap = Math.round(Number(pkg.maxMonths) || DEFAULT_MAX_MONTHS);
    return Math.min(MAX_MONTHS_LIMIT, Math.max(1, cap, longestTier));
}

/** { price, fullPrice, bundle }: `fullPrice` is the plain monthly rate × months, for showing a saving. */
export function trainingPrice(plans: Tier[] = [], months: number) {
    const tiers = [...plans].filter(t => t.months > 0).sort((a, b) => a.months - b.months);
    if (!tiers.length || !Number.isInteger(months) || months < 1) return null;
    const perMonth = tiers[0].price / tiers[0].months;
    const fullPrice = Math.round(perMonth * months);
    const exact = tiers.find(t => t.months === months);
    return exact
        ? { price: exact.price, fullPrice: Math.max(fullPrice, exact.price), bundle: exact.price < fullPrice }
        : { price: fullPrice, fullPrice, bundle: false };
}
