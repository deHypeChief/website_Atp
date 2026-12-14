import { PerkSettings } from "../routes/perks/model";
import { Subscription } from "../routes/subscriptions/model";
import { activeFilter, isActive } from "./planStatus";

export type Perks = {
    trainingDiscount: number; tournamentDiscount: number; storeDiscount: number;
    earlyAccessHours: number; freeSessions: boolean; freeGroupLink: string; premiumGroupLink: string;
};
export const DEFAULT_PERKS: Perks = {
    trainingDiscount: 10, tournamentDiscount: 10, storeDiscount: 10, earlyAccessHours: 48,
    freeSessions: true, freeGroupLink: "", premiumGroupLink: "",
};

let cache: { at: number, perks: Perks } | null = null;
/** The admin's perk settings (cached for a minute; saving clears the cache). */
export async function getPerks(): Promise<Perks> {
    if (cache && Date.now() - cache.at < 60_000) return cache.perks;
    const doc: any = await PerkSettings.findOne({ key: "main" }).lean();
    const perks = { ...DEFAULT_PERKS, ...(doc ? Object.fromEntries(Object.keys(DEFAULT_PERKS).map(k => [k, doc[k]]).filter(([, v]) => v !== undefined)) : {}) } as Perks;
    cache = { at: Date.now(), perks };
    return perks;
}
export const clearPerksCache = () => { cache = null; };

/** The player's membership, read through its end date: { premium, plan } */
export async function membershipOf(userId: unknown) {
    const sub: any = userId ? await Subscription.findOne({ user: userId }).select("membership").lean() : null;
    const premium = isActive(sub?.membership);
    return { premium, plan: premium ? String(sub?.membership?.plan || "") : "none", endDate: sub?.membership?.endDate || null };
}

/** Which of these players are Premium right now (for badges). */
export async function premiumIds(userIds: unknown[]): Promise<Set<string>> {
    const ids = [...new Set(userIds.map(String).filter(Boolean))];
    if (!ids.length) return new Set();
    const subs = await Subscription.find({ user: { $in: ids }, ...activeFilter("membership") }).select("user").lean();
    return new Set(subs.map((s: any) => String(s.user)));
}

/** Whole-naira price after a member discount. */
export const memberPrice = (price: number, percent: number) => Math.round(price * (1 - Math.min(100, Math.max(0, percent)) / 100));

/** "2026-Q4" for a date. */
export const quarterOf = (d = new Date()) => {
    // Lagos time, so a claim at 00:30 on 1 January counts for the new quarter.
    const lagos = new Date(d.getTime() + 60 * 60 * 1000);
    return `${lagos.getUTCFullYear()}-Q${Math.floor(lagos.getUTCMonth() / 3) + 1}`;
};

/** Marks `author.isPremium` on every item (and nested lists) that has a populated author. */
export async function flagPremiumAuthors<T>(items: T[]): Promise<T[]> {
    const authors: any[] = [];
    const walk = (x: any) => {
        if (!x || typeof x !== "object") return;
        if (Array.isArray(x)) return x.forEach(walk);
        if (x.author && typeof x.author === "object" && x.author._id) authors.push(x.author);
        for (const key of ["previewComments", "comments"]) if (Array.isArray(x[key])) x[key].forEach(walk);
    };
    walk(items);
    const premium = await premiumIds(authors.map(a => a._id));
    authors.forEach(a => { a.isPremium = premium.has(String(a._id)); });
    return items;
}
