// Helpers shared by every flow that starts a Paystack payment.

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
 * Turns a stored price such as "40000", "40,000" or "₦40,000" into a number of naira.
 * Returns null when no positive amount can be read from it.
 */
export function parseNaira(value: unknown): number | null {
    const amount = Number(String(value ?? "").replace(/[^0-9.]/g, ""));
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
