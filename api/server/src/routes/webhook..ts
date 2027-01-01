import { noteBadSignature } from "../lib/alerts";
import { confirmCoachPayment, isCoachReference } from "./coachApply/service";
import Elysia from "elysia";
import crypto from 'crypto';
import User from "./user/model";
import Notify from "./notifications/model";
import { sendMail } from "../middleware/sendMail";
import { applyDisputeEvent, applyRefundEvent, confirmStoreOrder, isStoreReference } from "./store/service";
import { Subscription } from "./subscriptions/model";
import { issueTicket } from "./match/issueTicket";
import { confirmPlanPayment } from "./subscriptions/planGrant";

/**
 * Paystack signs the exact bytes it sends, so the check uses the raw body kept by the
 * parser below. Re-serialising the parsed JSON can differ from the original (spacing,
 * number formats, escaped characters), which would reject genuine events.
 */
const verifySignature = (signature: string, payload: any, secretKey: string): boolean => {
    const raw = typeof payload?.[RAW] === "string" ? payload[RAW] : JSON.stringify(payload);
    const hash = crypto.createHmac('sha512', secretKey).update(raw).digest('hex');
    const a = Buffer.from(hash), b = Buffer.from(String(signature));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
};
const RAW = "__raw";

const webhook = new Elysia({
    prefix: "/webhook",
})
    // Keep the raw body alongside the parsed JSON, for the signature check.
    .onParse(async (ctx: any) => {
        const request: Request = ctx.request;
        if (!request?.headers?.get("content-type")?.includes("application/json")) return;
        const raw = await request.text();
        let parsed: any = {};
        try { parsed = JSON.parse(raw); } catch { parsed = {}; }
        if (parsed && typeof parsed === "object") Object.defineProperty(parsed, RAW, { value: raw, enumerable: false });
        return parsed;
    })
    .use(sendMail)
    .post("/paystack", async ({ set, headers, body, mailConfig, generateAtpEmail }) => {
        try {
            const signature = headers['x-paystack-signature'];
            const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY;

            if (!signature || !PAYSTACK_SECRET_KEY) {
                set.status = 401
                return { error: 'Invalid signature or missing secret key' };
            }

            // Verify the signature
            const isValidSignature = verifySignature(signature, body, Bun.env.PAYSTACK_SECRET_KEY as string);

            if (!isValidSignature) {
                await noteBadSignature();
                set.status = 401
                return { error: 'Invalid signature' };
            }

            // Extract the event and data
            const { event, data } = body as { event?: string; data?: any };


            // Process different event types
            switch (event) {
                case 'charge.success':
                    // Store orders are confirmed here too, so a buyer who closes the tab
                    // after paying still gets their order.
                    if (isStoreReference(data?.reference)) await confirmStoreOrder(data.reference, Number(data.amount), "paystack");
                    else if (isCoachReference(data?.reference)) await confirmCoachPayment(data.reference, Number(data.amount));
                    else await handleChargeSuccess(data, mailConfig, generateAtpEmail);
                    break;
                case 'refund.processed':
                case 'refund.failed':
                case 'refund.pending':
                    await applyRefundEvent(event, data);
                    break;
                case 'charge.dispute.create':
                case 'charge.dispute.remind':
                case 'charge.dispute.resolve':
                    await applyDisputeEvent(event, data);
                    break;


                default:
                    break;
            }

            set.status = 200;
            return { message: "Webhook Response Successful" };
        } catch (err) {
            console.error('Error processing webhook:', err);
            set.status = 500;
            return { message: "Error during webhook response" };
        }
    })

export default webhook

/** Tournament ticket references look like "<user>-ticket-<tournament>-<time>". */
const isTicketReference = (reference: string) => String(reference || "").split("-")[1]?.toLowerCase() === "ticket";

/**
 * A charge that isn't a store order or a coach fee: a tournament ticket, a membership or a
 * training package. Memberships and training are granted only for a payment ATP recorded when
 * it started, for exactly the recorded amount (subscriptions/planGrant.ts).
 */
async function handleChargeSuccess(data: any, mailConfig: any, generateAtpEmail: any) {
    const reference = String(data?.reference || "");
    const amountInNaira = Number(data?.amount) / 100;
    const customer = data?.customer || {};

    if (isTicketReference(reference)) {
        // The player comes from the payment's metadata (ATP set it when the payment started),
        // falling back to the checkout email for older payments.
        const player: any = data?.metadata?.userId
            ? await User.findById(data.metadata.userId).catch(() => null)
            : await User.findOne({ email: customer.email });
        if (!player) {
            console.error(`[PAY-WEBHOOK] Ticket ${reference}: no player found`);
            return;
        }
        const result = await issueTicket({ reference, payment: data, user: player, mail: { mailConfig, generateAtpEmail } });
        if (result.status === "problem") {
            console.error(`[PAY-WEBHOOK] Ticket not issued for ${reference}: ${result.problem}`);
            await Notify.create({
                userID: player._id,
                title: "Payment received: registration pending",
                message: `We received your payment of ₦${amountInNaira.toLocaleString()} but couldn't confirm your tournament registration automatically. The ATP team will sort it out. Your payment reference is ${reference}.`,
                type: "alert",
            });
        }
        // Keep the payment on the player's record (shown in admin). Not a second "Payment Successful" message.
        const record = await Subscription.findOne({ user: player._id });
        if (record && !record.paymentHistory.some((entry: any) => entry.transactionRef === reference)) {
            record.paymentHistory.push({ type: 'ticket', date: new Date(), amount: amountInNaira, status: 'paid', transactionRef: reference });
            await record.save();
        }
        return;
    }

    await confirmPlanPayment(data);
}
