import Elysia from "elysia";
import { isUser_Authenticated } from "../../../middleware/isUserAuth";
import Tournament from "../model";
import { paystack } from "../../../middleware/paystack";
import { referenceUser, parseNaira, toKobo, paystackError, PAYMENT_MESSAGES } from "../../../lib/paystackHelpers";
import { getPerks, memberPrice, membershipOf } from "../../../lib/memberPerks";
import PlanPayment from "../../subscriptions/planPayment.model";

const registerTour = new Elysia()
    .use(isUser_Authenticated)
    .use(paystack)
    .get("/register/:tourId", async ({ paystack_Transaction, set, user, params: { tourId } }) => {
        try {
            const tour = await Tournament.findById(tourId);

            if (!tour) {
                set.status = 400;
                return {
                    message: "Invalid tour ID"
                };
            }

            const fullPrice = parseNaira(tour.price);
            if (fullPrice === null) {
                console.error(`[PAY-PRICE] Tournament ${tourId} has a price Paystack can't be charged: "${tour.price}"`);
                set.status = 400;
                return { message: PAYMENT_MESSAGES.price };
            }

            if (!user.email) {
                set.status = 400;
                return { message: PAYMENT_MESSAGES.email };
            }

            // Premium perks: members register first, and pay the member price.
            const [{ premium }, perks] = await Promise.all([membershipOf(user._id), getPerks()]);
            const opensAt = (tour as any).publicRegistrationAt ? new Date((tour as any).publicRegistrationAt) : null;
            if (!premium && opensAt && opensAt.getTime() > Date.now()) {
                set.status = 403;
                const when = opensAt.toLocaleString("en-GB", { timeZone: "Africa/Lagos", weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", hour12: true });
                return { message: `Premium members are registering first. Registration opens to everyone on ${when}. Go Premium to register now.`, code: "MEMBERS_FIRST", opensAt };
            }
            const discount = premium ? perks.tournamentDiscount : 0;
            const price = discount > 0 ? memberPrice(fullPrice, discount) : fullPrice;

            if (!process.env.ACTIVE_ORIGIN) {
                console.error("[PAY-CONFIG] ACTIVE_ORIGIN is not set, so Paystack has no page to return players to.");
                set.status = 500;
                return { message: PAYMENT_MESSAGES.config };
            }

            const reference = `${referenceUser(user.username)}-ticket-${Date.now()}`;
            // Recorded before checkout: a ticket is issued only for this player, tournament and amount.
            await PlanPayment.create({ reference, user: user._id, kind: "ticket", plan: String(tour._id), months: 1, amountKobo: Number(toKobo(price)) });
            const paystackResponse = await paystack_Transaction({
                reference,
                amount: toKobo(price),
                currency: "NGN",
                callback_url: `${process.env.ACTIVE_ORIGIN}/u/ticket/${tourId}`,
                email: user.email,
                // Checked again when the player returns, so a payment can only
                // confirm the ticket it was started for.
                metadata: {
                    purpose: "tournament_ticket",
                    tournamentId: String(tour._id),
                    userId: String(user._id),
                    // Set here, by the server: the ticket check accepts the member price only when this is present.
                    ...(discount > 0 ? { memberDiscount: discount } : {}),
                },
            })

            set.status = 200;
            return {
                paystackResponse
            };

        } catch (err) {
            set.status = 500;

            if (err instanceof Error && err.message.startsWith("PAYSTACK_SECRET_KEY")) {
                console.error("[PAY-CONFIG]", err.message);
                return { message: PAYMENT_MESSAGES.config };
            }

            console.error("[PAY-GATEWAY] Tournament payment could not start:", paystackError(err) ?? err);
            return { message: PAYMENT_MESSAGES.gateway };
        }
    });


export default registerTour
