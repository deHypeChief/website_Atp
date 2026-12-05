import Elysia from "elysia";
import { paystack } from "../../../middleware/paystack";
import { sendMail } from "../../../middleware/sendMail";
import { isUser_Authenticated } from "../../../middleware/isUserAuth";
import BillingConfig from "./billingContent";
import { billingConfig, findPackage } from "./packageStore";
import { Subscription } from "../model";
import Notify from "../../notifications/model";
import { referenceUser, toKobo } from "../../../lib/paystackHelpers";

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

            set.status = 200;
            return {
                message: 'Billing retrieved successfully',
                data: billing,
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
            if (typeof body.autoRenew !== 'boolean') {
                set.status = 400;
                return {
                    message: 'Invalid auto-renewal value',
                };
            }

            // Update auto-renewal status
            billing.membership.autoRenew = body.autoRenew;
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

            const membershipConfig = BillingConfig.dues[type as 'monthly' | 'quarterly' | 'yearly'];


            const paystackResponse = await paystack_Transaction({
                reference: `${referenceUser(user.username)}-membership-${type}-${Date.now()}`,
                amount: toKobo(membershipConfig.price),
                currency: "NGN",
                callback_url: `${process.env.ACTIVE_ORIGIN}/u/bills/membership/${type}/${membershipConfig.duration}/${autoRenew}`,
                email: user.email,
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
    .post("/pay/training/:type/:duration", async ({ paystack_Transaction, set, user, params: { type, duration } }) => {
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

            // Durations look like "1month" or "3months" and must name a tier this package sells.
            const wantedMonths = Number(String(duration).match(/^(\d+)months?$/)?.[1] ?? 0);
            const selectedPlan = trainingConfig.plans.find(plan => plan.months === wantedMonths);

            if (!selectedPlan) {
                set.status = 400;
                return {
                    message: 'This package does not offer that duration',
                };
            }

            // Calculate price with member discount if applicable
            const basePrice = selectedPlan.price;
            const finalPrice = billing.membership.status === "Paid"
                ? basePrice * (1 - trainingConfig.discount / 100)
                : basePrice;

            // generate a unique reference for the transaction
            const paystackResponse = await paystack_Transaction({
                reference: `${referenceUser(user.username)}-training-${type}-${duration}-${Date.now()}`,
                amount: toKobo(finalPrice),
                currency: "NGN",
                callback_url: `${process.env.ACTIVE_ORIGIN}/u/bills/training/${type}/${duration}/none`,
                email: user.email,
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
