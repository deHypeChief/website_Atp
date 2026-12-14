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

/** The four tiers with their benefit lists. `duration` is the key the payment endpoint expects; "" is free. */
/**
 * Prices must match the server's BillingConfig.dues (api/server/.../billingContent.ts), which is
 * what Paystack charges. The "Save x%" line is worked out against paying monthly for the same time.
 */
const MONTHLY_NGN = 6000;
const saving = (priceNGN, months) => `Save ${Math.round((1 - priceNGN / (MONTHLY_NGN * months)) * 100)}% on this plan`;

export function membershipPlans(perks) {
  return [
    { title: "Free Plan", priceNGN: 0, priceUSD: 0, duration: "", extra: "", content: benefits(perks, { freeSession: false }) },
    { title: "Premium Monthly", extra: "", priceNGN: MONTHLY_NGN, priceUSD: 5, duration: "monthly", content: benefits(perks, { freeSession: false }) },
    { title: "Premium Quarterly", extra: saving(15000, 3), priceNGN: 15000, priceUSD: 10, duration: "quarterly", content: benefits(perks, { freeSession: true }) },
    { title: "Premium Yearly", extra: saving(51000, 12), priceNGN: 51000, priceUSD: 34, duration: "yearly", content: benefits(perks, { freeSession: true }) },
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
