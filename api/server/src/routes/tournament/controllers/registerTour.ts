import Elysia from "elysia";
import { isUser_Authenticated } from "../../../middleware/isUserAuth";
import Tournament from "../model";
import { paystack } from "../../../middleware/paystack";
import { referenceUser, parseNaira, toKobo, paystackError } from "../../../lib/paystackHelpers";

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
                console.error(`Tournament ${tourId} has an invalid price: "${tour.price}"`);
                set.status = 400;
                return {
                    message: "This tournament's entry fee is not set correctly. Please contact ATP."
                };
            }

            if (!user.email) {
                set.status = 400;
                return {
                    message: "Add an email address to your profile before paying."
                };
            }

            if (!process.env.ACTIVE_ORIGIN) {
                console.error("ACTIVE_ORIGIN is not set, so Paystack has no page to return players to.");
                set.status = 500;
                return {
                    message: "Payment setup is incomplete. Set ACTIVE_ORIGIN in the API environment."
                };
            }

            const paystackResponse = await paystack_Transaction({
                reference: `${referenceUser(user.username)}-ticket-${Date.now()}`,
                amount: toKobo(price),
                currency: "NGN",
                callback_url: `${process.env.ACTIVE_ORIGIN}/u/ticket/${tourId}`,
                email: user.email,
            })

            set.status = 200;
            return {
                paystackResponse
            };

        } catch (err) {
            const reason = paystackError(err);
            console.error("Tournament payment could not start:", reason ?? err);
            set.status = 500;

            if (err instanceof Error && err.message.startsWith("PAYSTACK_SECRET_KEY")) {
                return { message: "Payment setup is incomplete. Add a valid Paystack secret key to the API environment." };
            }
            return {
                message: reason
                    ? `Paystack could not start the payment: ${reason}`
                    : "Unable to start tournament payment. Please try again."
            };
        }
    });


export default registerTour
