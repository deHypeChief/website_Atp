import PAYSTACK from "../config/paystack.config";

/**
 * Paystack calls made outside a request (webhook, background jobs, admin actions).
 * Amounts are in kobo, as Paystack expects.
 */
export async function verifyTransaction(reference: string) {
  const response = await PAYSTACK.get(`/transaction/verify/${encodeURIComponent(reference)}`);
  return response.data?.data as { status: string, amount: number, reference: string, paid_at?: string } | undefined;
}

/** Full refund unless an amount (kobo) is given. Throws with Paystack's message on failure. */
export async function refundTransaction(reference: string, amountKobo?: number, note?: string) {
  try {
    const response = await PAYSTACK.post("/refund", { transaction: reference, ...(amountKobo ? { amount: amountKobo } : {}), ...(note ? { merchant_note: note } : {}) });
    return response.data?.data as { status?: string, amount?: number } | undefined;
  } catch (error: any) {
    throw new Error(error?.response?.data?.message || error?.message || "Paystack refused the refund");
  }
}
