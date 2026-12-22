/**
 * Admin roles. Owners can do everything, including managing admins; Finance can also change
 * prices and perks, see the payments ledger and refund orders; Staff run everything else.
 * Admins created before roles existed ("admin") are Owners, so nobody loses access.
 */
export type AdminRole = "owner" | "finance" | "staff";
const RANK: Record<AdminRole, number> = { staff: 1, finance: 2, owner: 3 };

export const normalizeRole = (role: unknown): AdminRole =>
  role === "finance" || role === "staff" ? role : "owner";

export const hasRole = (role: unknown, need: AdminRole) => RANK[normalizeRole(role)] >= RANK[need];

/**
 * Requests that need more than Staff. Checked for every admin request against the path in
 * lowercase, without a trailing slash (middleware/isAdminAuth.ts), so write every pattern in lowercase.
 */
const RULES: Array<{ methods: RegExp, path: RegExp, need: AdminRole, what: string }> = [
  { methods: /^(POST|PUT|PATCH|DELETE)$/, path: /^\/admin\/admins(\/|$)/, need: "owner", what: "manage admin accounts" },
  { methods: /^GET$/, path: /^\/admin\/activity(\/|$)/, need: "owner", what: "see the activity log" },
  { methods: /^(POST|DELETE)$/, path: /^\/admin\/deluser(\/|$)/, need: "owner", what: "delete player accounts" },
  { methods: /^PUT$/, path: /^\/admin\/security\/policy$/, need: "owner", what: "change sign-in rules" },
  { methods: /^(POST|PUT|PATCH|DELETE)$/, path: /^\/perks\/admin(\/|$)/, need: "finance", what: "change prices or perks" },
  { methods: /^(POST|PUT|PATCH|DELETE)$/, path: /^\/billing\/packages\/admin(\/|$)/, need: "finance", what: "change training prices" },
  { methods: /^GET$/, path: /^\/admin\/payments(\/|$)/, need: "finance", what: "see the payments ledger" },
  { methods: /^POST$/, path: /^\/store\/admin\/orders\/[^/]+\/refund$/, need: "finance", what: "refund orders" },
  { methods: /^POST$/, path: /^\/store\/admin\/orders\/[^/]+\/refund-item$/, need: "finance", what: "refund items" },
  { methods: /^PUT$/, path: /^\/store\/admin\/vendors\/[^/]+\/status$/, need: "owner", what: "approve or pause vendors" },
  { methods: /^(GET|POST|DELETE)$/, path: /^\/store\/admin\/vendor-invites(\/|$)/, need: "owner", what: "invite vendors" },
  { methods: /^(POST|PUT)$/, path: /^\/store\/admin\/vendors\/[^/]+\/bank-confirmed$/, need: "finance", what: "confirm vendor bank details" },
  { methods: /^PUT$/, path: /^\/store\/admin\/listings\/[^/]+\/review$/, need: "finance", what: "set prices on vendor items" },
  { methods: /^(GET|POST)$/, path: /^\/store\/admin\/payouts(\/|$)/, need: "finance", what: "see or record vendor payouts" },
  { methods: /^PUT$/, path: /^\/coach-apply\/admin\/settings$/, need: "finance", what: "change the coach fee" },
];

/** The rule an admin's role doesn't meet for this request, if any. */
export function blockedBy(role: unknown, method: string, path: string) {
  return RULES.find(r => r.methods.test(method.toUpperCase()) && r.path.test(path) && !hasRole(role, r.need));
}
