import mongoose from "mongoose";
import User from "../user/model";
import Notify from "../notifications/model";
import Transaction from "../transactions/model";
import CoachAssignment from "../coachAssigments/model";
import Coach from "../coach/model";
import TrainingPackage from "./trainingPackage.model";
import { Subscription } from "./model";
import PlanPayment from "./planPayment.model";
import { raiseAlert } from "../../lib/alerts";
import { atpEmail, esc, sendAtpMail } from "../../middleware/sendMail";

/** When a newly paid period starts: at the current end date if the plan is still running, otherwise now. */
export function startOfNextPeriod(plan: { status?: string, endDate?: Date | null }): Date {
    const now = new Date();
    const end = plan?.endDate ? new Date(plan.endDate) : null;
    return plan?.status === "Paid" && end && end.getTime() > now.getTime() ? new Date(end) : now;
}

function addGracePeriod(date: Date, days = 7): Date {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Gives a player who paid for training their coach.
 *
 * - The player chose a coach at checkout: they get that coach straight away.
 * - No coach was chosen: an existing assigned coach is kept (a renewal), otherwise
 *   the player waits as "Pending" for an admin to assign one.
 * A player keeps a single assignment record, so renewals don't pile up duplicates.
 */
export async function assignTrainingCoach(playerId: string, chosenCoachId?: unknown) {
    const coachId = typeof chosenCoachId === "string" && mongoose.isValidObjectId(chosenCoachId) ? chosenCoachId : null;
    const coach = coachId ? await Coach.findById(coachId).select("coachName").lean() : null;
    const existing = await CoachAssignment.findOne({ playerId }).sort({ updatedAt: -1 });

    if (coach) {
        if (existing) {
            existing.coachId = coach._id as any;
            existing.status = "Assigned";
            await existing.save();
        } else {
            await CoachAssignment.create({ status: "Assigned", coachId: coach._id, playerId });
        }
        await Notify.create({ userID: playerId, title: "Your coach is confirmed", message: `Your training payment was successful. ${coach.coachName.trim()} is your coach. Open "My coach" to see their profile.`, type: "info" });
        return;
    }
    if (existing?.status === "Assigned" && existing.coachId) {
        await Notify.create({ userID: playerId, title: "Training renewed", message: "Your training payment was successful. You'll keep training with your current coach.", type: "info" });
        return;
    }
    if (!existing) await CoachAssignment.create({ status: "Pending", playerId });
    await Notify.create({ userID: playerId, title: "Coach Assignment Pending", message: "Your training payment was successful. A coach will be assigned to you shortly.", type: "info" });
}

type Claim =
    | { ok: true, pay: any }
    | { ok: false, reason: "unknown" | "already" | "amount" | "currency", pay?: any };

/**
 * Marks a recorded membership or training payment as paid, once.
 *
 * Paystack's amount (kobo) and currency must match what ATP recorded when the payment started.
 * The update only succeeds while the record is still pending, so a second delivery of the same
 * event, or the webhook and a renewal job arriving together, can't grant the plan twice.
 */
export async function claimPlanPayment(reference: string, amountKobo: number, currency = "NGN"): Promise<Claim> {
    const pay: any = await PlanPayment.findOne({ reference });
    if (!pay) return { ok: false, reason: "unknown" };
    if (pay.status === "paid") return { ok: false, reason: "already", pay };
    if (String(currency || "NGN").toUpperCase() !== String(pay.currency || "NGN").toUpperCase()) {
        await PlanPayment.updateOne({ _id: pay._id, status: "pending" }, { $set: { status: "short", note: `Paid in ${currency}` } });
        return { ok: false, reason: "currency", pay };
    }
    if (Number(amountKobo) !== Number(pay.amountKobo)) {
        await PlanPayment.updateOne({ _id: pay._id, status: "pending" }, { $set: { status: "short", note: `Paid ${amountKobo} kobo, expected ${pay.amountKobo}` } });
        return { ok: false, reason: "amount", pay };
    }
    const claimed = await PlanPayment.findOneAndUpdate({ _id: pay._id, status: "pending" }, { $set: { status: "paid", paidAt: new Date() } }, { new: true });
    if (!claimed) return { ok: false, reason: "already", pay };
    return { ok: true, pay: claimed };
}

/** Gives the player what a claimed payment bought, and tells them. */
export async function grantPlan(pay: any, extra: { cardAuth?: any } = {}) {
    const user: any = await User.findById(pay.user).select("email fullName");
    if (!user) throw new Error(`Player ${pay.user} not found for ${pay.reference}`);
    const billing: any = await Subscription.findOne({ user: user._id });
    if (!billing) throw new Error(`Subscription record not found for ${user._id}`);

    const amount = pay.amountKobo / 100;
    const months = pay.months;
    let billName = "";
    let type: "membership" | "training" = "membership";

    if (pay.kind === "membership" || pay.kind === "renewal") {
        const before = { status: billing.membership.status, endDate: billing.membership.endDate };
        billing.membership.status = "Paid";
        billing.membership.plan = ["monthly", "quarterly", "yearly"].includes(pay.plan) ? pay.plan : "monthly";
        // An automatic renewal carries on from the old end date, so the member keeps their renewal day.
        const end = pay.kind === "renewal" && before.endDate ? new Date(before.endDate) : startOfNextPeriod(before);
        end.setMonth(end.getMonth() + months);
        billing.membership.endDate = end;
        billing.membership.gracePeriod = addGracePeriod(end);
        billing.membership.remindedDays = [];
        // Auto-renew only when the member asked for it and Paystack says the card can be charged again.
        if (pay.kind === "membership") {
            const auth = extra.cardAuth;
            if (pay.autoRenew && auth?.reusable && auth?.authorization_code) {
                billing.membership.autoRenew = true;
                billing.cardAuthToken = auth.authorization_code;
            }
        }
        billName = `${capitalize(billing.membership.plan)} Membership (${months} month${months > 1 ? "s" : ""})${pay.kind === "renewal" ? " renewal" : ""}`;
    } else {
        type = "training";
        const before = { plan: billing.training.plan, status: billing.training.status, endDate: billing.training.endDate };
        billing.training.status = "Paid";
        const paidPackage: any = await TrainingPackage.findOne({ slug: pay.plan }).lean();
        billing.training.plan = pay.plan;
        const same = before.plan === billing.training.plan;
        const end = same ? startOfNextPeriod(before) : new Date();
        end.setMonth(end.getMonth() + months);
        billing.training.endDate = end;
        billing.training.gracePeriod = addGracePeriod(end);
        billing.training.remindedDays = [];
        billName = `${paidPackage?.name ?? capitalize(pay.plan)} Training (${months} month${months > 1 ? "s" : ""})`;
    }

    if (!billing.paymentHistory.some((entry: any) => entry.transactionRef === pay.reference)) {
        billing.paymentHistory.push({ type, date: new Date(), amount, status: "paid", transactionRef: pay.reference });
    }
    await billing.save();

    // The plan is granted from here on; a failure below must not undo it or let a retry grant it again.
    try {
        await Transaction.create({ amount, type: pay.kind === "renewal" ? "Membership Renewal" : type, date: new Date(), status: "Complete", user: user._id });
        if (type === "training") await assignTrainingCoach(String(user._id), pay.coachId);
        await Notify.create({ userID: user._id, title: "Payment Successful", message: `Your payment of ₦${amount.toLocaleString()} for ${billName} was successful.`, type: "success" });
    } catch (error) {
        console.error(`After-payment steps failed for ${pay.reference}:`, error);
    }
    const site = process.env.ACTIVE_ORIGIN || "https://atpinternational.org";
    sendAtpMail(user.email, `Payment received: ${billName}`, atpEmail({
        title: "Payment received",
        preheader: `₦${amount.toLocaleString()} for ${billName}. Thank you.`,
        content: `<p>Hi ${esc(String(user.fullName || "there").split(" ")[0])},</p><p>We've received your payment of <strong>₦${amount.toLocaleString()}</strong> for <strong>${esc(billName)}</strong>. Thank you.</p><p>Reference: ${esc(pay.reference)}. Keep this email as your receipt.</p><p><a href="${site}/u">Open your dashboard</a></p>`,
    }));
    return { user, billName };
}

/** Webhook entry point for a membership or training charge. */
export async function confirmPlanPayment(data: any) {
    const reference = String(data?.reference || "");
    const claim = await claimPlanPayment(reference, Number(data?.amount), data?.currency);
    if (!claim.ok) {
        if (claim.reason === "already") return { ok: true, already: true };
        console.error(`[PAY-WEBHOOK] Plan payment ${reference} not granted: ${claim.reason}`);
        if (claim.reason === "unknown") {
            await raiseAlert("plan_unknown_reference", "A payment ATP didn't start", `Paystack confirmed reference ${reference} for ${Number(data?.amount) / 100} ${data?.currency || "NGN"}, but ATP has no record of starting it. Nothing was granted. Check it in Paystack.`);
        } else {
            await raiseAlert("plan_amount_mismatch", "A plan payment didn't match its price", `Paystack reference ${reference} paid ${Number(data?.amount) / 100} ${data?.currency || "NGN"} instead of ${claim.pay.amountKobo / 100} NGN. Nothing was granted. Check it in Paystack and refund or contact the player.`);
            if (claim.pay?.user) await Notify.create({ userID: claim.pay.user, title: "Payment needs checking", message: "We received a payment that didn't match the price of your plan, so nothing was changed yet. The ATP team will contact you.", type: "alert" }).catch(() => {});
        }
        return { ok: false, reason: claim.reason };
    }
    try {
        await grantPlan(claim.pay, { cardAuth: data?.authorization });
        return { ok: true };
    } catch (error: any) {
        // Paid but not granted: put the record back so a retry from Paystack can finish the job.
        await PlanPayment.updateOne({ _id: claim.pay._id }, { $set: { status: "pending", paidAt: null } });
        throw error;
    }
}
