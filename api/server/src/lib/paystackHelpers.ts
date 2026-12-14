// Helpers shared by every flow that starts or confirms a Paystack payment.

/**
 * Paystack only accepts letters, numbers, "-", "." and "=" in a reference,
 * and the webhook splits references on "-" to find the payment type.
 * Usernames can contain spaces, underscores, hyphens or symbols, so only
 * their letters and numbers go into the reference.
 */
export function referenceUser(username?: string | null): string {
    const cleaned = (username ?? "").replace(/[^a-zA-Z0-9]/g, "");
    return cleaned || "player";
}

/**
 * Reads a stored naira price. Accepts plain amounts with optional thousands
 * commas, spaces and a leading "₦", "N" or "NGN" (e.g. "40000", "40,000",
 * "₦40,000", "NGN 40,000.50"). Anything else, such as "40k" or "forty
 * thousand", returns null rather than a guess, so a player is never charged
 * the wrong amount.
 */
export function parseNaira(value: unknown): number | null {
    const text = String(value ?? "").trim();
    if (!/^(?:₦|NGN|N)?\s*\d{1,3}(?:,?\d{3})*(?:\.\d{1,2})?$/i.test(text)) {
        return null;
    }
    const amount = Number(text.replace(/^(?:₦|NGN|N)/i, "").replace(/[\s,]/g, ""));
    return Number.isFinite(amount) && amount > 0 ? amount : null;
}

/** Paystack wants the amount in kobo, as a whole number. */
export function toKobo(naira: number): string {
    return Math.round(naira * 100).toString();
}

/** The reason Paystack gave for refusing a request, when there is one. */
export function paystackError(err: unknown): string | undefined {
    const response = (err as { response?: { status?: number; data?: { message?: string } } })?.response;
    return response?.data?.message;
}

/**
 * Messages players see when a payment cannot start. The technical reason is
 * logged on the server; the code lets staff match a player's report to the log.
 */
export const PAYMENT_MESSAGES = {
    price: "This tournament's entry fee isn't set up correctly yet. Please contact ATP. (Code: PAY-PRICE)",
    config: "Online payments are temporarily unavailable. Please contact ATP. (Code: PAY-CONFIG)",
    gateway: "We couldn't reach the payment provider. Please try again in a few minutes. (Code: PAY-GATEWAY)",
    email: "Add an email address to your profile before paying.",
} as const;

/**
 * Returns why a verified Paystack transaction must not issue a ticket,
 * or null when it is a completed payment of the right amount by this
 * player for this tournament.
 */
export function ticketPaymentProblem(
    payment: any,
    expected: { reference: string; tournamentId: string; userId: string; email?: string; price: unknown }
): string | null {
    if (!payment) return "Paystack returned no transaction";
    if (payment.status !== "success") return `transaction status is "${payment.status}"`;
    if (payment.reference && payment.reference !== expected.reference) return "reference does not match";
    if (!String(payment.reference || expected.reference).includes("-ticket-")) return "not a ticket payment";
    if (payment.currency && payment.currency !== "NGN") return `currency is ${payment.currency}`;

    const fullPrice = parseNaira(expected.price);
    if (fullPrice === null) return "tournament price is not a valid amount";
    // A Premium member's ticket was started at the member price; our server wrote that discount
    // into the transaction's metadata when it opened the payment, so it can be trusted here.
    const meta0 = typeof payment.metadata === "object" && payment.metadata ? payment.metadata : null;
    const memberDiscount = Math.min(100, Math.max(0, Number(meta0?.memberDiscount) || 0));
    const price = memberDiscount ? Math.round(fullPrice * (1 - memberDiscount / 100)) : fullPrice;
    if (Number(payment.amount) < Number(toKobo(price))) return `paid ${payment.amount} kobo, expected ${toKobo(price)}`;

    const paidBy = String(payment.customer?.email || "").toLowerCase();
    if (!expected.email || paidBy !== expected.email.toLowerCase()) return "paid by a different email";

    // Payments started before this check existed carry no metadata.
    const meta = typeof payment.metadata === "object" && payment.metadata ? payment.metadata : null;
    if (meta?.tournamentId && meta.tournamentId !== expected.tournamentId) return "payment was for another tournament";
    if (meta?.userId && meta.userId !== expected.userId) return "payment was for another player";

    return null;
}
