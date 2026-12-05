import Elysia from "elysia";
import { isUser_Authenticated } from "../../../middleware/isUserAuth";
import Tournament from "../model";
import { paystack } from "../../../middleware/paystack";
import { referenceUser, parseNaira, toKobo, paystackError, PAYMENT_MESSAGES } from "../../../lib/paystackHelpers";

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

            const price = parseNaira(tour.price);
            if (price === null) {
                console.error(`[PAY-PRICE] Tournament ${tourId} has a price Paystack can't be charged: "${tour.price}"`);
                set.status = 400;
                return { message: PAYMENT_MESSAGES.price };
            }

            if (!user.email) {
                set.status = 400;
                return { message: PAYMENT_MESSAGES.email };
            }

            if (!process.env.ACTIVE_ORIGIN) {
                console.error("[PAY-CONFIG] ACTIVE_ORIGIN is not set, so Paystack has no page to return players to.");
                set.status = 500;
                return { message: PAYMENT_MESSAGES.config };
            }

            const paystackResponse = await paystack_Transaction({
                reference: `${referenceUser(user.username)}-ticket-${Date.now()}`,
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
