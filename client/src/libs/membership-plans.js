/**
 * The ATP membership tiers.
 *
 * One list feeds both the player's billing page and the public home page, so a price or a
 * benefit only has to be changed in one place to be right in both. `duration` is the key
 * the payment endpoint expects, and "" marks the tier that is never charged for.
 */
/** The perk numbers the admin sets (see /perks). These defaults show until they load. */
export const DEFAULT_PERKS = { trainingDiscount: 10, tournamentDiscount: 10, storeDiscount: 10, earlyAccessHours: 48, freeSessions: true };

/**
 * The benefit list for each tier, written from the admin's perk numbers. The first
 * FREE_PLAN_INCLUDED lines come with every account; the rest are Premium.
 */
function benefits(perks, { freeSession }) {
  const p = { ...DEFAULT_PERKS, ...(perks || {}) };
  const lines = [
    "Player dashboard, tournament entry and draws",
    "Leaderboard and the community clubhouse",
    "Free ATP WhatsApp community",
    p.trainingDiscount > 0 && `${p.trainingDiscount}% off every training package`,
    p.tournamentDiscount > 0 && `${p.tournamentDiscount}% off tournament entry`,
    p.earlyAccessHours > 0 && `Register for tournaments ${p.earlyAccessHours} hours before everyone else`,
    p.storeDiscount > 0 && `${p.storeDiscount}% off at ATP Royale`,
    "Premium badge on the leaderboard and in the community",
    "Premium WhatsApp group and member socials",
    p.freeSessions && (freeSession ? "1 free coaching session every quarter" : "No 1 free coaching session every quarter"),
  ];
  return lines.filter(Boolean);
}

/**
 * Premium prices until the server's load. The admin sets the real ones (Money → Membership
 * prices) and they arrive with the perk numbers; checkout charges the same saved prices.
 */
export const DEFAULT_PRICES = {
  monthly: { price: 6000, dollarPrice: 5 },
  quarterly: { price: 15000, dollarPrice: 10 },
  yearly: { price: 51000, dollarPrice: 34 },
};
const PLAN_MONTHS = { monthly: 1, quarterly: 3, yearly: 12 };

/** "Save 17% on this plan": against paying monthly for the same time. Empty when there's no saving. */
function savingLine(prices, plan) {
  const pct = Math.round((1 - prices[plan].price / (prices.monthly.price * PLAN_MONTHS[plan])) * 100);
  return pct > 0 ? `Save ${pct}% on this plan` : "";
}

/** The four tiers with their benefit lists. `duration` is the key the payment endpoint expects; "" is free. */
export function membershipPlans(perks) {
  const prices = { ...DEFAULT_PRICES, ...(perks?.prices || {}) };
  const tier = (title, plan, freeSession) => ({
    title, priceNGN: prices[plan].price, priceUSD: prices[plan].dollarPrice, duration: plan,
    extra: plan === "monthly" ? "" : savingLine(prices, plan), content: benefits(perks, { freeSession }),
  });
  return [
    { title: "Free Plan", priceNGN: 0, priceUSD: 0, duration: "", extra: "", content: benefits(perks, { freeSession: false }) },
    tier("Premium Monthly", "monthly", false),
    tier("Premium Quarterly", "quarterly", true),
    tier("Premium Yearly", "yearly", true),
  ];
}

/** With the default numbers, for anything rendered before the perk settings load. */
export const MEMBERSHIP_PLANS = membershipPlans();

/** Benefits from this position on are the paid extras the free tier does not include. */
export const FREE_PLAN_INCLUDED = 3;

/** How long a tier runs, for the price line. */
export const DURATION_SUFFIX = { monthly: "/ month", quarterly: "/ quarter", yearly: "/ year" };

/**
 * Whether a tier actually grants a benefit.
 *
 * The free tier only carries the opening benefits, and any plan can spell out an absence
 * in the benefit itself ("No Free Training / Quarter"), which is the same thing.
 */
export const perkIncluded = (plan, index) =>
  !String(plan.content[index] || "").startsWith("No ") &&
  (plan.duration !== "" || index < FREE_PLAN_INCLUDED);

/** True while a session is stored. The dashboard re-checks the token on arrival. */
export const isSignedIn = () => Boolean(localStorage.getItem("user-payload"));

/** What the payment summary needs to charge for a membership tier. */
export const membershipPayload = (plan) => ({
  key: plan.duration,
  type: "Membership Package",
  plan: plan.title,
  price: plan.priceNGN,
  duration: plan.duration,
});

/**
 * Route to the billing page with the payment summary already open on a chosen plan.
 *
 * A visitor is sent through signup first and returned to the same summary, so the choice
 * survives the detour instead of dropping them on the dashboard.
 */
export function billingCheckoutPath(payload) {
  const target = `/u/billings?pay=${encodeURIComponent(JSON.stringify(payload))}`;
  return isSignedIn() ? target : `/signup?redirect=${encodeURIComponent(target)}`;
}
