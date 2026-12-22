import { esc } from "../../middleware/sendMail";
// Reminds players before their membership or training plan ends (a week, 3 days and a day
// before), and ends plans whose time is up. Runs every hour (see middleware/cronJob.ts),
// and an admin can run it on demand (POST /jobs/handleSubscribtions).
import dayjs from "dayjs";
import Notify from "../notifications/model";
import { Subscription } from "../subscriptions/model";
import { duesFor } from "../../lib/membershipPrices";
import PlanPayment from "../subscriptions/planPayment.model";
import { claimPlanPayment, grantPlan } from "../subscriptions/planGrant";
import CoachAssignment from "../coachAssigments/model";
import Transaction from "../transactions/model";

type Mailer = (to: string, subject: string, html: string) => unknown;
type Charger = (args: { amount: string, email: string, authorization_code: string, reference?: string }) => Promise<any>;
type Deps = { mail?: Mailer, atpEmail?: (o: { title: string, content: string }) => string, charge?: Charger };

// A plan that ended a while ago (the job wasn't running then) is ended quietly: a dashboard
// notification, but no email out of the blue, and never a card charge.
const STALE_AFTER_DAYS = 7;
// Auto-renew only charges a saved card within this window after the end date.
const RENEW_WITHIN_DAYS = 3;
// Reminders before a plan ends: a week, 3 days and a day before.
export const REMIND_DAYS = [7, 3, 1];
const DAY_MS = 864e5;

const endsIn = (days: number, end: Date) =>
    days <= 1 ? `tomorrow (${dayjs(end).format("ddd D MMM")})` : `in ${days} days, on ${dayjs(end).format("ddd D MMM")}`;

/**
 * Sends the "ends in 7 days / 3 days / tomorrow" reminders for running plans. Each goes once per end
 * date (renewing moves the end date, so the next period gets its own). When a plan is already inside
 * a window (say 2 days left when this first runs), only the most urgent reminder is sent.
 */
async function sendReminders(deps: { email: (user: any, title: string, body: string) => void }, now: Date) {
    let sent = 0;
    const horizon = new Date(now.getTime() + Math.max(...REMIND_DAYS) * DAY_MS);
    const subs = await Subscription.find({
        $or: [
            { "membership.status": "Paid", "membership.endDate": { $gt: now, $lte: horizon } },
            { "training.status": "Paid", "training.endDate": { $gt: now, $lte: horizon } },
        ],
    }).populate("user");
    for (const sub of subs) {
        try {
            const user = sub.user as any;
            if (!user?._id) continue;
            let changed = false;
            for (const kind of ["membership", "training"] as const) {
                const plan: any = sub[kind];
                if (plan?.status !== "Paid" || !plan.endDate) continue;
                const left = (new Date(plan.endDate).getTime() - now.getTime()) / DAY_MS;
                if (left <= 0) continue;
                const forThisEnd = plan.remindedFor && new Date(plan.remindedFor).getTime() === new Date(plan.endDate).getTime();
                const already: number[] = forThisEnd ? [...(plan.remindedDays || [])] : [];
                const due = REMIND_DAYS.filter(d => left <= d);
                if (!due.length) continue;
                const mostUrgent = Math.min(...due);
                if (!already.includes(mostUrgent)) {
                    const what = kind === "membership" ? "membership" : "training plan";
                    const title = mostUrgent <= 1 ? `Your ${what} ends tomorrow` : `Your ${what} ends in ${mostUrgent} days`;
                    const body = `Your ${what} ends ${endsIn(mostUrgent, plan.endDate)}. Renew from Billing to keep ${kind === "membership" ? "your member benefits" : "training with your coach"}.`;
                    await Notify.create({ userID: user._id, type: "alert", category: "billing", title, message: body });
                    deps.email(user, title, `${body.replace("Billing", "Billing on the ATP website")}`);
                    sent++;
                }
                plan.remindedFor = plan.endDate;
                plan.remindedDays = [...new Set([...already, ...due])];
                changed = true;
            }
            if (changed) await sub.save();
        } catch (err) {
            console.error(`Reminder check failed for subscription ${sub._id}:`, err);
        }
    }
    return sent;
}

export async function runSubscriptionExpiry({ mail, atpEmail, charge }: Deps = {}, now = new Date()) {
    const today = dayjs(now);
    const result = { membershipsEnded: 0, trainingEnded: 0, renewed: 0, failed: 0, reminders: 0 };
    const due = await Subscription.find({
        $or: [
            { "membership.status": "Paid", "membership.endDate": { $lte: now } },
            { "training.status": "Paid", "training.endDate": { $lte: now } },
        ],
    }).populate("user");

    const email = (user: any, title: string, body: string) => {
        if (!mail || !atpEmail || !user?.email) return;
        try { mail(user.email, title, atpEmail({ title, content: `<p>Hello ${esc(user.fullName || "there")},</p><p>${body}</p>` })); } catch (err) { console.error("Expiry email failed:", err); }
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
                    const dues = await duesFor(plan);
                    const price = dues.price;
                    // Recorded first, like every plan payment, so the webhook for this charge and
                    // this job can't both extend the membership (subscriptions/planGrant.ts).
                    const reference = `renew-${String(user._id)}-${Date.now()}`;
                    const amountKobo = Math.round(price * 100);
                    await PlanPayment.create({ reference, user: user._id, kind: "renewal", plan, months: dues.duration, amountKobo });
                    try {
                        const r = await charge({ amount: String(amountKobo), email: user.email, authorization_code: sub.cardAuthToken, reference });
                        if (r?.status && r.data?.status === "success") {
                            const claim = await claimPlanPayment(reference, Number(r.data.amount), r.data.currency);
                            if (claim.ok) await grantPlan(claim.pay);
                            renewed = claim.ok || claim.reason === "already";
                            if (renewed) result.renewed++;
                            else result.failed++;
                        } else {
                            await PlanPayment.updateOne({ reference }, { $set: { status: "failed" } });
                            sub.paymentHistory.push({ type: "membership", date: now, amount: price, status: "failed", transactionRef: reference });
                            result.failed++;
                        }
                    } catch (err) { console.error("Auto-renewal charge failed:", err); await PlanPayment.updateOne({ reference, status: "pending" }, { $set: { status: "failed" } }); result.failed++; }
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
    result.reminders = await sendReminders({ email }, now);
    return result;
}
