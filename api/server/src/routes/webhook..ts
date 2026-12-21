import { noteBadSignature } from "../lib/alerts";
import { confirmCoachPayment, isCoachReference } from "./coachApply/service";
import Elysia from "elysia";
import crypto from 'crypto';
import User from "./user/model";
import Notify from "./notifications/model";
import { sendMail } from "../middleware/sendMail";
import { applyDisputeEvent, applyRefundEvent, confirmStoreOrder, isStoreReference } from "./store/service";
import { Subscription } from "./subscriptions/model";
import CoachAssignment from "./coachAssigments/model";
import Transaction from "./transactions/model";
import TrainingPackage from "./subscriptions/trainingPackage.model";
import Coach from "./coach/model";
import mongoose from "mongoose";
import { issueTicket } from "./match/issueTicket";

/**
 * Gives a player who paid for training their coach.
 *
 * - The player chose a coach at checkout: they get that coach straight away.
 * - No coach was chosen: an existing assigned coach is kept (a renewal), otherwise
 *   the player waits as "Pending" for an admin to assign one.
 * A player keeps a single assignment record, so renewals don't pile up duplicates.
 */
async function assignTrainingCoach(playerId: string, chosenCoachId?: unknown) {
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
        await Notify.create({
            userID: playerId,
            title: "Your coach is confirmed",
            message: `Your training payment was successful. ${coach.coachName.trim()} is your coach. Open "My coach" to see their profile.`,
            type: "info"
        });
        return;
    }

    if (existing?.status === "Assigned" && existing.coachId) {
        await Notify.create({
            userID: playerId,
            title: "Training renewed",
            message: "Your training payment was successful. You'll keep training with your current coach.",
            type: "info"
        });
        return;
    }

    if (!existing) {
        await CoachAssignment.create({ status: "Pending", playerId });
    }
    await Notify.create({
        userID: playerId,
        title: "Coach Assignment Pending",
        message: "Your training payment was successful. A coach will be assigned to you shortly.",
        type: "info"
    });
}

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
            const { event, data } = body;
            console.log(event)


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
                    console.log(`Unhandled event type: ${event}`);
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

function parseReference(reference: string) {
    // asher04-membership-monthly-1751175591198
    // asher04-membership-quarterly-1751175683345
    // asher04-membership-yearly-1751175683345

    // asher04-training-standard-1months-1751175764059
    // asher04-training-standard-3months-1751175764059
    try {
        console.log(`DEBUG: parseReference called with: "${reference}"`);
        const parts = reference.split('-');
        console.log(`DEBUG: Split parts:`, parts);

        let paymentType = 'unknown';
        let planType = 'unknown';
        let duration = 1;

        if (parts.length >= 2) {
            paymentType = parts[1];
        }

        if (parts.length >= 3) {
            planType = parts[2];
        }

        console.log(`DEBUG: Initial values - paymentType: "${paymentType}", planType: "${planType}"`);

        // For membership plans, duration is determined by the plan type (parts[2])
        // For training plans, duration might be in parts[3]
        if (paymentType.toLowerCase() === 'membership') {
            console.log(`DEBUG: Processing membership plan`);
            // Handle membership duration based on plan type
            switch (planType.toLowerCase()) {
                case 'monthly':
                    duration = 1;
                    break;
                case 'quarterly':
                    duration = 3;
                    break;
                case 'yearly':
                    duration = 12;
                    break;
                default:
                    duration = 1;
                    break;
            }
            console.log(`DEBUG: Membership duration set to: ${duration}`);
        } else if (paymentType.toLowerCase() === 'training' && parts.length >= 4) {
            console.log(`DEBUG: Processing training plan`);
            // For training, check parts[3] for duration
            const durationPart = parts[3];
            console.log(`DEBUG: Training duration part: "${durationPart}"`);

            // Match formats like "1months" or "3months"
            const numericMonthMatch = durationPart.match(/(\d+)months?/);
            console.log(`DEBUG: Numeric match result:`, numericMonthMatch);
            
            if (numericMonthMatch && numericMonthMatch[1]) {
                duration = parseInt(numericMonthMatch[1]);
                console.log(`DEBUG: Training duration parsed from numeric: ${duration}`);
            } else {
                // Handle word-based durations for training
                switch (durationPart.toLowerCase()) {
                    case 'monthly':
                        duration = 1;
                        break;
                    case 'quarterly':
                        duration = 3;
                        break;
                    case 'yearly':
                        duration = 12;
                        break;
                    default:
                        duration = 1;
                        break;
                }
                console.log(`DEBUG: Training duration set from word-based: ${duration}`);
            }
        } else {
            console.log(`DEBUG: No special processing - paymentType: "${paymentType}", parts.length: ${parts.length}`);
        }

        const result = {
            paymentType,
            planType,
            duration
        };
        console.log(`DEBUG: Final parseReference result:`, result);
        return result;
    } catch (error) {
        console.error('Error parsing reference:', error);
        return {
            paymentType: 'unknown',
            planType: 'unknown',
            duration: 1
        };
    }
}


/** When a newly paid period starts: at the current end date if the plan is still running, otherwise now. */
export function startOfNextPeriod(plan: { status?: string, endDate?: Date | null }): Date {
    const now = new Date();
    const end = plan?.endDate ? new Date(plan.endDate) : null;
    return plan?.status === "Paid" && end && end.getTime() > now.getTime() ? new Date(end) : now;
}

function addGracePeriod(date: Date, days: number = 7): Date {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
}

async function handleChargeSuccess(data: any, mailConfig: any, generateAtpEmail: any) {
    const { reference, amount, customer } = data;
    const amountInNaira = amount / 100;

    console.log(`DEBUG: Webhook received data:`, JSON.stringify(data, null, 2));
    console.log(`DEBUG: Reference from webhook: "${reference}"`);

    const user = await User.findOne({ email: customer.email }) as { _id: string; email: string; fullName: string };

    try {
        console.log(`DEBUG: Processing reference: "${reference}"`);
        const { paymentType, planType, duration } = parseReference(reference);
        console.log(`DEBUG: Parsed result - Type=${paymentType}, Plan=${planType}, Duration=${duration} months`);

        // Tournament tickets: register the player here too. The browser normally does this when
        // the player returns from Paystack, but if the checkout window stalls or is closed, this
        // confirmation is the only thing that arrives, and the player must not end up paid but
        // unregistered.
        if (paymentType.toLowerCase() === 'ticket') {
            const player: any = user || (data?.metadata?.userId ? await User.findById(data.metadata.userId).catch(() => null) : null);
            if (!player) {
                console.error(`[PAY-WEBHOOK] Ticket ${reference}: no player for ${customer?.email}`);
                return;
            }
            const result = await issueTicket({ reference, payment: data, user: player, mail: { mailConfig, generateAtpEmail } });
            if (result.status === "problem") {
                console.error(`[PAY-WEBHOOK] Ticket not issued for ${reference}: ${result.problem}`, { amount: data?.amount, email: customer?.email, metadata: data?.metadata });
                await Notify.create({
                    userID: player._id,
                    title: "Payment received: registration pending",
                    message: `We received your payment of ₦${amountInNaira.toLocaleString()} but couldn't confirm your tournament registration automatically. The ATP team will sort it out. Your payment reference is ${reference}.`,
                    type: "alert",
                });
            } else {
                console.log(`[PAY-WEBHOOK] Ticket ${reference}: ${result.status}`);
            }
            // Keep the payment on the player's record (shown in admin). Not a second "Payment Successful" message.
            const record = await Subscription.findOne({ user: player._id });
            if (record && !record.paymentHistory.some((entry: any) => entry.transactionRef === reference)) {
                record.paymentHistory.push({ type: 'ticket', date: new Date(), amount: amountInNaira, status: 'paid', transactionRef: reference });
                await record.save();
            }
            return;
        }

        if (!user) {
            console.error(`User not found for email: ${customer.email}`);
            return;
        }

        const billing = await Subscription.findOne({ user: user._id });

        if (!billing) {
            console.error(`Subscription record not found for user: ${user._id}`);
            return;
        }

        let billName = '';
        let pType = "ticket";
        const normalizedPlanType = planType.toLowerCase();

        switch (paymentType.toLowerCase()) {
            case 'membership': {
                const before = { status: billing.membership.status, endDate: billing.membership.endDate };
                billing.membership.status = 'Paid';
                const allowedPlans = ["monthly", "quarterly", "yearly", "none"] as const;
                billing.membership.plan = allowedPlans.includes(normalizedPlanType as any)
                    ? normalizedPlanType as typeof allowedPlans[number]
                    : "none";

                // Renewing before the plan ends adds to it: the new period starts at the current end date.
                const renewalDate = startOfNextPeriod(before);
                renewalDate.setMonth(renewalDate.getMonth() + duration);
                billing.membership.endDate = renewalDate;
                billing.membership.gracePeriod = addGracePeriod(renewalDate);
                billing.membership.remindedDays = [];

                const label = billing.membership.plan === "none" ? "Basic" : capitalize(billing.membership.plan);
                billName = `${label} Membership (${duration} month${duration > 1 ? 's' : ''})`;

                pType = "membership";
                break;
            }

            case 'training': {
                const before = { plan: billing.training.plan, status: billing.training.status, endDate: billing.training.endDate };
                billing.training.status = 'Paid';

                // Packages are admin managed, so the slug from the reference is checked
                // against the collection rather than a fixed list. A package deleted after
                // checkout still resolves here, since only the name lookup needs it.
                const paidPackage = await TrainingPackage.findOne({ slug: normalizedPlanType }).lean();
                billing.training.plan = paidPackage ? paidPackage.slug : normalizedPlanType || "none";

                // Renewing before the plan ends adds to it (same package); a new package starts today.
                const sameTraining = before.plan === billing.training.plan;
                const trainingRenewalDate = sameTraining ? startOfNextPeriod(before) : new Date();
                trainingRenewalDate.setMonth(trainingRenewalDate.getMonth() + duration);
                billing.training.endDate = trainingRenewalDate;
                billing.training.gracePeriod = addGracePeriod(trainingRenewalDate);
                billing.training.remindedDays = [];

                const label = paidPackage?.name
                    ?? (billing.training.plan === "none" ? "Basic" : capitalize(billing.training.plan));
                billName = `${label} Training (${duration} month${duration > 1 ? 's' : ''})`;

                pType = "training";

                try {
                    await assignTrainingCoach(user._id.toString(), data?.metadata?.coachId);
                } catch (coachErr) {
                    console.error(`Error assigning coach for user ${user._id}:`, coachErr);
                }

                break;
            }

            default: {
                console.log(`Unknown payment type: ${paymentType}`);
                billName = `Payment (${reference})`;
                break;
            }
        }

        billing.paymentHistory.push({
            type: paymentType,
            date: new Date(),
            amount: amountInNaira,
            status: 'paid',
            transactionRef: reference
        });

        await billing.save();

        await Transaction.create({
            amount: amountInNaira,
            type: pType,
            date: new Date(),
            status: "Complete",
            user: user._id
        });

        await Notify.create({
            userID: user._id,
            title: "Payment Successful",
            message: `Your payment of ₦${amountInNaira.toLocaleString()} for ${billName} was successful.`,
            type: "success"
        });

        mailConfig(
            user.email,
            "Payment Confirmation",
            generateAtpEmail({
                title: "Payment Successful",
                content: `
                <p>Hi ${user.fullName},</p>
                <p>Your payment of <strong>₦${amountInNaira.toLocaleString()}</strong> for ${billName} has been successfully processed.</p>
                <p>Transaction Reference: ${reference}</p>
                <p>Thank you for your payment!</p>
              `
            })
        );

        console.log(`Successfully processed payment for ${user.fullName}: ${billName}, Amount: ₦${amountInNaira}`);

    } catch (error) {
        if (user) {
            await Notify.create({
                userID: user._id,
                title: "Payment Processing Error",
                message: "We encountered an issue processing your payment. Please contact support for assistance.",
                type: "error"
            }).catch(notifyErr => console.error("Failed to create error notification:", notifyErr));
        }
        console.error('Error handling charge.success:', error);
    }
}

function capitalize(text: string): string {
    return text.charAt(0).toUpperCase() + text.slice(1);
}
