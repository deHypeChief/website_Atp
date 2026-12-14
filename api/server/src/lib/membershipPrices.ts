import { MembershipPrices } from "../routes/perks/model";

/**
 * Premium membership prices. The admin sets them in Money → Membership prices; until then the
 * defaults below apply. Checkout, auto-renewal and the website's plan cards all read them here,
 * so what a player sees is what Paystack charges.
 */
export const PLAN_MONTHS = { monthly: 1, quarterly: 3, yearly: 12 } as const;
export type PlanKey = keyof typeof PLAN_MONTHS;
export const PLAN_KEYS = Object.keys(PLAN_MONTHS) as PlanKey[];
export type PlanPrice = { price: number, dollarPrice: number };
export type Prices = Record<PlanKey, PlanPrice>;

/** Yearly is four quarters less 15%. */
export const DEFAULT_PRICES: Prices = {
    monthly: { price: 6000, dollarPrice: 5 },
    quarterly: { price: 15000, dollarPrice: 10 },
    yearly: { price: 51000, dollarPrice: 34 },
};
const LABEL: Record<PlanKey, string> = { monthly: "Monthly", quarterly: "Quarterly", yearly: "Yearly" };
const naira = (n: number) => `₦${Math.round(n).toLocaleString("en-NG")}`;

let cache: { at: number, prices: Prices } | null = null;
/** The saved prices (cached for a minute; saving clears the cache). */
export async function getPrices(): Promise<Prices> {
    if (cache && Date.now() - cache.at < 60_000) return cache.prices;
    const doc: any = await MembershipPrices.findOne({ key: "main" }).lean();
    const prices = Object.fromEntries(PLAN_KEYS.map(k => [k, {
        price: Number(doc?.[k]?.price) || DEFAULT_PRICES[k].price,
        dollarPrice: doc?.[k]?.dollarPrice != null ? Number(doc[k].dollarPrice) : DEFAULT_PRICES[k].dollarPrice,
    }])) as Prices;
    cache = { at: Date.now(), prices };
    return prices;
}
export const clearPricesCache = () => { cache = null; };

/** What to charge for a plan and how many months it adds. */
export async function duesFor(plan: PlanKey) {
    const p = (await getPrices())[plan];
    return { ...p, duration: PLAN_MONTHS[plan] };
}

/**
 * Why these prices can't be saved, or null if they're fine. Each price is whole naira between
 * ₦100 and ₦10,000,000, and a longer plan never costs more per month than a shorter one.
 */
export function checkPrices(p: Prices): string | null {
    for (const k of PLAN_KEYS) {
        const { price, dollarPrice } = p[k] || ({} as PlanPrice);
        if (!Number.isInteger(price) || price < 100 || price > 10_000_000) return `${LABEL[k]} price must be a whole number of naira between ₦100 and ₦10,000,000.`;
        if (typeof dollarPrice !== "number" || !Number.isFinite(dollarPrice) || dollarPrice < 0 || dollarPrice > 100_000) return `${LABEL[k]} dollar price must be between $0 and $100,000.`;
    }
    for (const [longer, shorter] of [["quarterly", "monthly"], ["yearly", "quarterly"]] as [PlanKey, PlanKey][]) {
        const a = p[longer].price / PLAN_MONTHS[longer], b = p[shorter].price / PLAN_MONTHS[shorter];
        if (a > b) return `${LABEL[longer]} works out at ${naira(a)} a month, more than ${LABEL[shorter].toLowerCase()} (${naira(b)} a month). A longer plan can't cost more per month.`;
    }
    return null;
}
