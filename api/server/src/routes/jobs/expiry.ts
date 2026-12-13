// Ends memberships and training plans whose time is up. Runs every hour (see middleware/cronJob.ts),
// and an admin can run it on demand (POST /jobs/handleSubscribtions).
import dayjs from "dayjs";
import Notify from "../notifications/model";
import { Subscription } from "../subscriptions/model";
import BillingConfig from "../subscriptions/controllers/billingContent";
import CoachAssignment from "../coachAssigments/model";
import Transaction from "../transactions/model";

type Mailer = (to: string, subject: string, html: string) => unknown;
type Charger = (args: { amount: string, email: string, authorization_code: string }) => Promise<any>;
type Deps = { mail?: Mailer, atpEmail?: (o: { title: string, content: string }) => string, charge?: Charger };

// A plan that ended a while ago (the job wasn't running then) is ended quietly: a dashboard
// notification, but no email out of the blue, and never a card charge.
const STALE_AFTER_DAYS = 7;
// Auto-renew only charges a saved card within this window after the end date.
const RENEW_WITHIN_DAYS = 3;

export async function runSubscriptionExpiry({ mail, atpEmail, charge }: Deps = {}, now = new Date()) {
    const today = dayjs(now);
    const result = { membershipsEnded: 0, trainingEnded: 0, renewed: 0, failed: 0 };
    const due = await Subscription.find({
        $or: [
            { "membership.status": "Paid", "membership.endDate": { $lte: now } },
            { "training.status": "Paid", "training.endDate": { $lte: now } },
        ],
    }).populate("user");

    const email = (user: any, title: string, body: string) => {
        if (!mail || !atpEmail || !user?.email) return;
        try { mail(user.email, title, atpEmail({ title, content: `<p>Hello ${user.fullName || "there"},</p><p>${body}</p>` })); } catch (err) { console.error("Expiry email failed:", err); }
    };

    for (const sub of due) {
        // One bad record mustn't stop the rest.
        try {
            const user = sub.user as any;
            if (!user?._id) continue;

            // Membership
            const m = sub.membership;
            if (m?.status === "Paid" && m.endDate && !today.isBefore(m.endDate)) {
                const endedDaysAgo = today.diff(dayjs(m.endDate), "day");
                const stale = endedDaysAgo > STALE_AFTER_DAYS;
                let renewed = false;
                // Only with a saved card, and soon after the end date: never a surprise charge weeks later.
                if (m.autoRenew && sub.cardAuthToken && charge && endedDaysAgo <= RENEW_WITHIN_DAYS) {
                    const plan = (["monthly", "quarterly", "yearly"] as const).includes(m.plan as any) ? m.plan as "monthly" | "quarterly" | "yearly" : "monthly";
                    const price = BillingConfig.dues[plan]?.price || 0;
                    try {
                        const r = await charge({ amount: String(price * 100), email: user.email, authorization_code: sub.cardAuthToken });
                        if (r?.status && r.data?.status === "success") {
                            renewed = true;
                            sub.paymentHistory.push({ type: "membership", date: now, amount: price, status: "paid", transactionRef: r.data.reference });
                            await Transaction.create({ amount: price, type: "Membership Renewal", date: now, status: "Complete", user: user._id });
                            m.endDate = dayjs(m.endDate).add(BillingConfig.dues[plan]?.duration || 1, "month").toDate();
                            await Notify.create({ userID: user._id, type: "success", category: "billing", title: "Membership renewed", message: `Your ${plan} membership has been renewed. It now runs until ${dayjs(m.endDate).format("D MMM YYYY")}.` });
                            email(user, "Membership renewed", `Your membership has been renewed. It now runs until ${dayjs(m.endDate).format("D MMM YYYY")}.`);
                            result.renewed++;
                        } else {
                            sub.paymentHistory.push({ type: "membership", date: now, amount: price, status: "failed", transactionRef: r?.data?.reference || `AUTOFAIL-${Date.now()}` });
                            result.failed++;
                        }
                    } catch (err) { console.error("Auto-renewal charge failed:", err); result.failed++; }
                }
                if (!renewed) {
                    m.status = "Expired";
                    m.plan = "none";
                    await Notify.create({ userID: user._id, type: "alert", category: "billing", title: "Your membership has ended", message: "Your membership period is over. Renew it from Billing to keep your member benefits." });
                    if (!stale) email(user, "Your membership has ended", "Your membership period is over. Renew it from Billing on the ATP website to keep your member benefits.");
                    result.membershipsEnded++;
                }
            }

            // Training
            const t = sub.training;
            if (t?.status === "Paid" && t.endDate && !today.isBefore(t.endDate)) {
                const stale = today.diff(dayjs(t.endDate), "day") > STALE_AFTER_DAYS;
                t.status = "Expired";
                t.plan = "none";
                await CoachAssignment.deleteMany({ playerId: user._id });
                await Notify.create({ userID: user._id, type: "alert", category: "billing", title: "Your training plan has ended", message: "Your training period is over and your coach has been unassigned. Renew from Billing to continue your sessions." });
                if (!stale) email(user, "Your training plan has ended", "Your training period is over and your coach has been unassigned. Renew from Billing on the ATP website to continue your sessions.");
                result.trainingEnded++;
            }

            await sub.save();
        } catch (err) {
            console.error(`Expiry check failed for subscription ${sub._id}:`, err);
        }
    }
    return result;
}
