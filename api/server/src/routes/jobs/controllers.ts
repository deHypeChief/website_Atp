import Elysia from "elysia";
import { sendMail } from "../../middleware/sendMail";
import { paystack } from "../../middleware/paystack";
import { isAdmin_Authenticated } from "../../middleware/isAdminAuth";
import { runSubscriptionExpiry } from "./expiry";

// Run the expiry check on demand. The hourly schedule runs it in the server itself
// (middleware/cronJob.ts); this route is admin-only.
export const jobs = new Elysia()
    .use(sendMail)
    .use(paystack)
    .use(isAdmin_Authenticated)
    .post("/handleSubscribtions", async ({ set, mailConfig, generateAtpEmail, paystack_Transaction_Subscriptions }) => {
        try {
            const r = await runSubscriptionExpiry({ mail: mailConfig, atpEmail: generateAtpEmail, charge: paystack_Transaction_Subscriptions });
            return { message: "Subscription checks completed", ...r };
        } catch (err: Error | unknown) {
            set.status = 500;
            return { message: "Error while processing expired subscriptions", error: err instanceof Error ? err.message : "Unknown error" };
        }
    });

export default jobs;
