import Elysia from "elysia";
import { paystack } from "../../../middleware/paystack";
import { sendMail } from "../../../middleware/sendMail";
import { isUser_Authenticated } from "../../../middleware/isUserAuth";
import { duesFor, type PlanKey } from "../../../lib/membershipPrices";
import { billingConfig, findPackage, memberDiscountFor } from "./packageStore";
import { getPerks, memberPrice } from "../../../lib/memberPerks";
import { effectiveStatus, isActive } from "../../../lib/planStatus";
import { Subscription } from "../model";
import Notify from "../../notifications/model";
import { referenceUser, toKobo } from "../../../lib/paystackHelpers";
import PlanPayment from "../planPayment.model";
import Coach from "../../coach/model";
import mongoose from "mongoose";
import { maxMonthsFor, trainingPrice } from "../../../lib/trainingPrice";

/**
 * Returns the coach when the package offers them: a package that pins coaches only
 * offers those, one with coach levels offers coaches of those levels, and one with
 * neither offers every coach.
 */
async function coachForPackage(pkg: { coachIds?: unknown[]; coachLevels?: string[] }, coachId: string) {
    if (!mongoose.isValidObjectId(coachId)) return null;
    const coach = await Coach.findById(coachId).select("_id level active").lean();
    // A hidden coach can't be chosen at checkout.
    if (!coach || coach.active === false) return null;
    const pinned = (pkg.coachIds || []).map(String);
    if (pinned.length) return pinned.includes(String(coach._id)) ? coach : null;
    const levels = pkg.coachLevels || [];
    if (levels.length) return levels.includes(coach.level) ? coach : null;
    return coach;
}

const subscriptions = new Elysia()
    .use(paystack)
    .use(sendMail)
    .use(isUser_Authenticated)
    .get("/pay/me", async ({ set, user }) => {
        try {
            const billing = await Subscription.findOne({ user: user._id });

            if (!billing) {
                set.status = 400;
                return {
                    message: 'User Billing not found',
                };
            }

            // An ended plan reads as "Expired" here even before the hourly job has marked it.
            const data = billing.toObject();
            data.membership.status = effectiveStatus(billing.membership) as typeof data.membership.status;
            data.training.status = effectiveStatus(billing.training) as typeof data.training.status;
            set.status = 200;
            return {
                message: 'Billing retrieved successfully',
                data,
            };
        } catch (err) {
            console.error(err);
            set.status = 500;
            return { message: "Error getting billing info" };
        }
    })
    .get("/pay/page", async ({ set, user }) => {
        try {
            const billing = await Subscription.findOne({ user: user._id }).lean();
            if (!billing) {
                set.status = 404;
                return { message: "User billing not found" };
            }
            set.headers["cache-control"] = "private, max-age=60";
            return {
                message: "Billing page retrieved successfully",
                user: {
                    _id: user._id,
                    fullName: user.fullName,
                    username: user.username,
                    email: user.email,
                    picture: user.picture,
                },
                billing: { message: "Billing retrieved successfully", data: billing },
                config: await billingConfig(),
            };
        } catch (err) {
            console.error(err);
            set.status = 500;
            return { message: "Error getting billing page" };
        }
    })
    .get("/pay/info", async ({ set }) => {
        try {
            set.status = 200;
            return {
                message: 'Payment info retrieved successfully',
                data: await billingConfig(),
            };
        } catch (err) {
            console.error(err);
            set.status = 500;
            return { message: "Error getting payment info" };
        }
    })
    .post("/pay/set/autoRenew", async ({ set, user, body }) => {
        try {
            const billing = await Subscription.findOne({ user: user._id });

            if (!billing) {
                set.status = 400;
                return {
                    message: 'User Billing not found',
                };
            }

            // Validate autoRenew value
            const { autoRenew } = body as { autoRenew?: unknown };
            if (typeof autoRenew !== 'boolean') {
                set.status = 400;
                return {
                    message: 'Invalid auto-renewal value',
                };
            }

            // Update auto-renewal status
            billing.membership.autoRenew = autoRenew;
            await billing.save();

            set.status = 200;
            return { message: "Auto-renewal status updated successfully" };
        } catch (err) {
            console.error(err);
            set.status = 500;
            return { message: "Error setting auto-renewal" };
        }
    })
    .post("/pay/membership/:type/:autoRenew", async ({ paystack_Transaction, set, user, params: { type, autoRenew } }) => {
        try {
            const billing = await Subscription.findOne({ user: user._id });

            if (!billing) {
                set.status = 400;
                return {
                    message: 'User Billing not found',
                };
            }

            // Validate membership type
            const membershipTypes = ['monthly', 'quarterly', 'yearly'];
            if (!membershipTypes.includes(type)) {
                set.status = 400;
                return {
                    message: 'Invalid membership type',
                };
            }

            const membershipConfig = await duesFor(type as PlanKey);
            const reference = `${referenceUser(user.username)}-membership-${type}-${Date.now()}`;
            const amount = toKobo(membershipConfig.price);
            // Recorded before checkout: the webhook only grants a plan it finds here, for this amount.
            await PlanPayment.create({ reference, user: user._id, kind: "membership", plan: type, months: membershipConfig.duration, amountKobo: Number(amount), autoRenew: String(autoRenew) === "true" });

            const paystackResponse = await paystack_Transaction({
                reference,
                amount,
                currency: "NGN",
                callback_url: `${process.env.ACTIVE_ORIGIN}/u/bills/membership/${type}/${membershipConfig.duration}/${autoRenew}`,
                email: user.email,
                metadata: { userId: String(user._id), kind: "membership", plan: type },
            });

            set.status = 200;
            return { paystackResponse };
        } catch (err) {
            console.error(err);
            set.status = 500;
            return {
                message: err instanceof Error && err.message.startsWith("PAYSTACK_SECRET_KEY")
                    ? "Payment setup is incomplete. Add a valid Paystack secret key to the API environment."
                    : "Unable to start membership payment. Please try again."
            };
        }
    })
    .post("/pay/training/:type/:duration", async ({ paystack_Transaction, set, user, body, params: { type, duration } }) => {
        try {
            const billing = await Subscription.findOne({ user: user._id });

            if (!billing) {
                set.status = 400;
                return {
                    message: 'User Billing not found',
                };
            }

            // Packages are admin managed, so the package itself is the source of truth.
            const trainingConfig = await findPackage(type);
            if (!trainingConfig) {
                set.status = 400;
                return {
                    message: 'Invalid training package type',
                };
            }

            // Durations look like "1month" or "7months": any length from 1 month up to the
            // package's limit. A bundle price set for that length is used; otherwise monthly × months.
            const wantedMonths = Number(String(duration).match(/^(\d+)months?$/)?.[1] ?? 0);
            const quote = wantedMonths >= 1 && wantedMonths <= maxMonthsFor(trainingConfig)
                ? trainingPrice(trainingConfig.plans, wantedMonths)
                : null;

            if (!quote) {
                set.status = 400;
                return {
                    message: `Choose between 1 and ${maxMonthsFor(trainingConfig)} months for this package.`,
                };
            }

            // The coach the player picked must be one this package offers.
            const requestedCoach = String((body as { coachId?: string } | undefined)?.coachId || "").trim();
            let coachId: string | undefined;
            if (requestedCoach) {
                const coach = await coachForPackage(trainingConfig, requestedCoach);
                if (!coach) {
                    set.status = 400;
                    return {
                        message: 'That coach is not available on this package. Please choose another coach.',
                    };
                }
                coachId = String(coach._id);
            }

            // Calculate price with member discount if applicable
            const basePrice = quote.price;
            // Whole naira, so the total on the website and the amount charged always match.
            const finalPrice = isActive(billing.membership)
                ? memberPrice(basePrice, memberDiscountFor(trainingConfig, await getPerks()))
                : Math.round(basePrice);

            const reference = `${referenceUser(user.username)}-training-${trainingConfig.slug}-${wantedMonths}months-${Date.now()}`;
            const amount = toKobo(finalPrice);
            // Recorded before checkout: the webhook only grants training it finds here, for this amount.
            await PlanPayment.create({ reference, user: user._id, kind: "training", plan: trainingConfig.slug, months: wantedMonths, amountKobo: Number(amount), coachId });
            const paystackResponse = await paystack_Transaction({
                reference,
                amount,
                currency: "NGN",
                callback_url: `${process.env.ACTIVE_ORIGIN}/u/bills/training/${type}/${wantedMonths}months/none`,
                email: user.email,
                // Read by the webhook to give the player the coach they chose.
                metadata: { userId: String(user._id), kind: "training", package: trainingConfig.slug, ...(coachId ? { coachId } : {}) },
            });

            set.status = 200;
            return { paystackResponse };
        } catch (err) {
            console.error(err);
            set.status = 500;
            return {
                message: err instanceof Error && err.message.startsWith("PAYSTACK_SECRET_KEY")
                    ? "Payment setup is incomplete. Add a valid Paystack secret key to the API environment."
                    : "Unable to start training payment. Please try again."
            };
        }
    })
    .get("/pay/callback/:type/:subType/:duration/:autoRenew", async ({
        paystack_VerifyTransaction,
        mailConfig,
        generateAtpEmail,
        set,
        user,
        query,
        params: { type, subType, duration, autoRenew }
    }) => {
        try {

            if (!query.tx_ref) {
                set.status = 400;
                return { message: "Transaction reference is missing" };
            }

            const paystackResponse = await paystack_VerifyTransaction(query.tx_ref);

            if (!paystackResponse.status) {
                set.status = 400;
                return { message: "Payment transaction error" };
            }

            set.status = 200;
            return {
                message: "Payment Successful"
            };
        } catch (err) {
            console.error("Error checking payment status:", err);

            // Create error notification
            await Notify.create({
                userID: user._id,
                title: "Payment Processing Error",
                message: "We encountered an issue processing your payment. Please contact support for assistance.",
                type: "error"
            })
                .catch(notifyErr =>
                    console.error("Failed to create error notification:",
                        notifyErr
                    ));

            set.status = 500;
            return { message: "Error during payment validation check" };
        }
    });

export default subscriptions 
