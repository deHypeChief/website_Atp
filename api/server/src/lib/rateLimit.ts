/**
 * Request limits, so a script can't guess passwords, flood sign-ups, request endless reset codes
 * or fill the storage with uploads.
 *
 * Counts are kept in this server's memory, which is right while ATP runs one API container. Each
 * rule counts requests per client address within a time window; going over answers 429 with how
 * long to wait. A few rules also count per account (see `hit`).
 */

type Rule = { name: string, method: string, path: RegExp, max: number, windowMs: number, message?: string };

const MIN = 60_000, HOUR = 60 * MIN;

/** Checked in order; every matching rule must allow the request. */
export const RULES: Rule[] = [
  // Sign-in for every kind of account.
  { name: "signin", method: "POST", path: /^\/(signUser|admin\/signAdmin(\/code)?|vendor\/login|coach\/portal\/login)$/, max: 10, windowMs: 10 * MIN, message: "Too many sign-in attempts. Wait 10 minutes and try again." },
  { name: "signin-hour", method: "POST", path: /^\/(signUser|admin\/signAdmin(\/code)?|vendor\/login|coach\/portal\/login)$/, max: 40, windowMs: HOUR, message: "Too many sign-in attempts. Try again in an hour." },
  // New accounts and email codes.
  { name: "signup", method: "POST", path: /^\/(createUser|store\/account\/join|verify-email(\/resend)?)$/, max: 8, windowMs: HOUR, message: "Too many tries from here. Try again in an hour." },
  { name: "codes", method: "POST", path: /^\/(forgot-password|vendor\/forgot-password|coach\/portal\/forgot|store\/guest\/find)$/, max: 6, windowMs: HOUR, message: "Too many code requests. Try again in an hour." },
  { name: "code-entry", method: "POST", path: /^\/(reset-password|vendor\/reset-password|coach\/portal\/set-password|verify-email)$/, max: 20, windowMs: HOUR, message: "Too many tries. Try again in an hour." },
  // Checking out without an account: each one holds stock for 30 minutes.
  { name: "guest-checkout", method: "POST", path: /^\/store\/guest\/checkout$/, max: 15, windowMs: HOUR, message: "Too many checkouts from here. Try again in an hour, or sign in to check out." },
  // Public forms.
  { name: "forms", method: "POST", path: /^\/(vendor\/apply|coach-apply|coach-apply\/photo|subscribe-newsletter)$/, max: 10, windowMs: HOUR, message: "Too many submissions from here. Try again in an hour." },
  // Community posts, comments, likes, votes and reports.
  { name: "community", method: "POST", path: /^\/(community|engagement)\//, max: 60, windowMs: HOUR, message: "You're posting very fast. Take a break and try again later." },
  // Uploads.
  { name: "uploads", method: "POST", path: /\/(uploads\/[a-z-]+|photo)$/, max: 60, windowMs: HOUR, message: "Too many uploads. Try again in an hour." },
  // Everything else: a ceiling that only a script reaches.
  { name: "all", method: "*", path: /./, max: 600, windowMs: MIN, message: "Too many requests. Slow down and try again in a minute." },
];

const hits = new Map<string, number[]>();
let lastSweep = Date.now();

/** Records one request for `key` and says whether it is within `max` per `windowMs`. */
export function hit(key: string, max: number, windowMs: number): { ok: boolean, retryAfter: number } {
  const now = Date.now();
  if (now - lastSweep > 5 * MIN) sweep(now);
  const recent = (hits.get(key) || []).filter(t => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(key, recent);
    return { ok: false, retryAfter: Math.ceil((windowMs - (now - recent[0])) / 1000) };
  }
  recent.push(now);
  hits.set(key, recent);
  return { ok: true, retryAfter: 0 };
}

function sweep(now: number) {
  lastSweep = now;
  for (const [key, times] of hits) if (!times.length || now - times[times.length - 1] > 2 * HOUR) hits.delete(key);
}

/**
 * The visitor's address. Behind Coolify's proxy the socket address is the proxy's, so the address
 * comes from X-Forwarded-For. Each trusted proxy appends the address it saw, so the entry
 * PROXY_HOPS from the end is the one no visitor can fake (1 = Coolify only; 2 if Cloudflare sits in front).
 */
export function clientIp(request: Request, server?: { requestIP?: (r: Request) => { address: string } | null } | null): string {
  const hops = Math.max(0, Number(process.env.PROXY_HOPS ?? 1));
  const forwarded = (request.headers.get("x-forwarded-for") || "").split(",").map(s => s.trim()).filter(Boolean);
  if (hops > 0 && forwarded.length >= hops) return forwarded[forwarded.length - hops];
  return server?.requestIP?.(request)?.address || "unknown";
}

/** The rule (if any) this request breaks. Each matching rule counts the request. */
export function checkRequest(request: Request, server?: any): { rule: Rule, retryAfter: number } | null {
  if (process.env.RATE_LIMITS === "off") return null;
  const path = new URL(request.url).pathname.replace(/\/+$/, "") || "/";
  if (request.method === "OPTIONS" || path === "/health" || path.startsWith("/webhook/")) return null;
  const ip = clientIp(request, server);
  for (const rule of RULES) {
    if (rule.method !== "*" && rule.method !== request.method) continue;
    if (!rule.path.test(path)) continue;
    const r = hit(`${rule.name}:${ip}`, rule.max, rule.windowMs);
    if (!r.ok) return { rule, retryAfter: r.retryAfter };
  }
  return null;
}

/** For tests: forget every count. */
export const resetLimits = () => hits.clear();
