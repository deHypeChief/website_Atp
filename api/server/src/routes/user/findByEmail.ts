import User from "./model";

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The account for an email, whatever its capital letters: older accounts were saved exactly as
 * typed ("Ada@Example.com"), while the sign-in page sends the address in lower case. An exact match
 * wins; otherwise a case-insensitive one, but only if exactly one account matches.
 */
export async function findUserByEmail(raw: string, select?: string) {
    const email = String(raw || "").trim();
    if (!email) return null;
    const exact = await (select ? User.findOne({ email }).select(select) : User.findOne({ email }));
    if (exact) return exact;
    const ci = { email: { $regex: `^${escape(email)}$`, $options: "i" } };
    const matches = await (select ? User.find(ci).select(select).limit(2) : User.find(ci).limit(2));
    return matches.length === 1 ? matches[0] : null;
}
