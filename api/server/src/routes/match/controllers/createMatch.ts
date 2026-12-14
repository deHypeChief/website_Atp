import Elysia from "elysia";
import Match from "../model";
import { isUser_Authenticated } from "../../../middleware/isUserAuth";
import Tournament from "../../tournament/model";
import Notify from "../../notifications/model";
import { sendMail } from "../../../middleware/sendMail";
import { paystack } from "../../../middleware/paystack";
import Transaction from "../../transactions/model";
import { paystackError } from "../../../lib/paystackHelpers";
import { issueTicket } from "../issueTicket";



const createMatch = new Elysia()
    .use(paystack)
    .use(isUser_Authenticated)
    .use(sendMail)
    .get("/getUserMatches", async ({ set, user }) => {
        try {
            // Find matches for the authenticated user
            const matches = await Match.find({ user: user._id }).populate("tournament");

            // Initialize counters for match wins and each medal type
            let matchCount = 0;
            let goldCount = 0;
            let silverCount = 0;
            let bronzeCount = 0;

            // Loop through each match to count wins and each medal type
            matches.forEach((item) => {
                if (item.won) {
                    matchCount += 1;
                }
                // Count each medal type
                if (item.medal === "gold") {
                    goldCount += 1;
                } else if (item.medal === "silver") {
                    silverCount += 1;
                } else if (item.medal === "bronze") {
                    bronzeCount += 1;
                }
            });

            // Send successful response with match data and medal counts
            set.status = 200;
            return {
                message: "Matches found",
                matches,
                matchesWon: matchCount,
                medals: {
                    gold: goldCount,
                    silver: silverCount,
                    bronze: bronzeCount
                }
            };
        } catch (err) {
            console.log(err);
            set.status = 500;
            return {
                message: "Error retrieving matches" // Updated error message for clarity
            };
        }
    })
    .get("/:tournament/matchCallback", async ({
        paystack_VerifyTransaction,
        generateAtpEmail,
        mailConfig,
        set,
        user,
        query,
        params: { tournament }
    }) => {
        try {
            const existingMatch = await Match.findOne({ tournament, user: user._id });
            const tour = await Tournament.findById(tournament);

            if (existingMatch) {
                set.status = 200;
                return { message: "You have already registered for the tournament" };
            }

            if (!tour) {
                set.status = 404;
                return { message: "Tournament not found" };
            }

            const reference = String(query.tx_ref || query.reference || "").trim();
            if (!reference || reference === "null") {
                set.status = 400;
                return { message: "Transaction reference is missing" };
            }

            // One payment can only ever confirm one ticket.
            const alreadyUsed = await Match.findOne({ flutterPaymentId: reference });
            if (alreadyUsed) {
                set.status = 409;
                return { message: "This payment has already been used for a ticket." };
            }

            let paystackResponse;
            try {
                paystackResponse = await paystack_VerifyTransaction(reference);
            } catch (verifyErr) {
                console.error(`[PAY-VERIFY] Could not verify ${reference}:`, paystackError(verifyErr) ?? verifyErr);
                set.status = 502;
                return { message: "We couldn't confirm your payment with Paystack yet. Please refresh this page in a minute." };
            }

            const payment = paystackResponse?.data;
            const result = await issueTicket({ reference, payment, user, tournamentId: String(tour._id), mail: { mailConfig, generateAtpEmail } });

            if (result.status === "already-registered" || result.status === "exists") {
                // Paystack's confirmation got here first (or the page was refreshed): the ticket is already issued.
                set.status = 200;
                return { message: "You have already registered for the tournament" };
            }
            if (result.status === "problem") {
                console.error(`[PAY-VERIFY] Ticket not issued for ${reference}: ${result.problem}`, {
                    status: payment?.status,
                    amount: payment?.amount,
                    currency: payment?.currency,
                    email: payment?.customer?.email,
                    metadata: payment?.metadata,
                });
                set.status = 400;
                return {
                    message: payment?.status && payment.status !== "success"
                        ? "This payment wasn't completed, so no ticket was issued. Please try paying again."
                        : "We couldn't match this payment to your ticket. Please contact ATP with your payment reference."
                };
            }
            const match = result.match;

            set.status = 201;
            return {
                message: "Ticket registration successfully",
                match,
                tournament: tour,
                user
            };

        } catch (err) {
            console.error("Error creating match:", err);
            set.status = 500;
            return { message: "Error during match registration" };
        }
    })
    // Whether the signed-in player is already registered for a tournament. Always checks the
    // signed-in player (any "user" in the body is ignored), and returns only the registration.
    .post("/matchCheck", async ({ set, body, user }) => {
        const { tournament } = body as any;

        try {
            const existingMatch = await Match.findOne({ tournament, user: user._id })
                .select("tournament tourCheck createdAt")
                .populate("tournament", "name date location");

            if (existingMatch) {
                set.status = 200;
                return {
                    message: "User is already registered for this match.",
                    match: existingMatch
                };
            }

            set.status = 200;
            return { message: "User not found" };

        } catch (err) {
            console.error("Error checking match:", err);
            set.status = 500;
            return { message: "Error during match check" };
        }
    })

export default createMatch;