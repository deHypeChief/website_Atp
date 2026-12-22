/**
 * Settings the API reads from its environment (set in Coolify).
 *
 * Without the database address or the token secrets the API can't run safely, so it refuses to
 * start. Missing optional settings are printed as warnings at start-up so they get noticed.
 */
const REQUIRED = ["MONGO_URI", "USER_JWT", "ADMIN_JWT"] as const;
const PRODUCTION_WANTED = ["PAYSTACK_SECRET_KEY", "ACTIVE_ORIGIN", "SHOP_ORIGIN", "ALLOWED_ORIGINS", "MAIL", "MAIL_PASS", "IMAGING_URL", "IMAGING_TOKEN"] as const;

export const isProduction = () => process.env.NODE_ENV === "production";

/** Where buyers return after paying. Falls back to the live shop in production, never to localhost. */
export const shopOriginSetting = () =>
    (process.env.SHOP_ORIGIN || (isProduction() ? "https://shop.atpinternational.org" : "http://localhost:3003")).replace(/\/$/, "");

export function checkEnvironment() {
    const missing = REQUIRED.filter(key => !process.env[key]);
    if (missing.length) {
        console.error(`The API can't start: set ${missing.join(", ")} in its environment.`);
        process.exit(1);
    }
    const weak = (["USER_JWT", "ADMIN_JWT", "VENDOR_JWT", "COACH_JWT"] as const).filter(key => process.env[key] && String(process.env[key]).length < 32);
    if (weak.length) console.warn(`Security warning: ${weak.join(", ")} should be random values of at least 32 characters.`);
    if (process.env.USER_JWT && process.env.USER_JWT === process.env.ADMIN_JWT) console.warn("Security warning: USER_JWT and ADMIN_JWT must be different.");
    if (isProduction()) {
        const unset = PRODUCTION_WANTED.filter(key => !process.env[key]);
        if (unset.length) console.warn(`Setting warning: ${unset.join(", ")} not set. Some features won't work until they are.`);
        if (process.env.PAYSTACK_SECRET_KEY && !process.env.PAYSTACK_SECRET_KEY.startsWith("sk_live_")) console.warn("Setting warning: PAYSTACK_SECRET_KEY is not a live key.");
    }
}
