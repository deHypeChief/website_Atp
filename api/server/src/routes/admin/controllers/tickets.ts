import Elysia, { t } from "elysia";
import mongoose from "mongoose";
import { isAdmin_Authenticated } from "../../../middleware/isAdminAuth";
import { paystack } from "../../../middleware/paystack";
import { sendMail } from "../../../middleware/sendMail";
import { paystackError } from "../../../lib/paystackHelpers";
import User from "../../user/model";
import { issueManualTicket, issueTicket } from "../../match/issueTicket";

/*
 * Admin: register a player from a Paystack payment reference, for a payment that went
 * through but never produced a ticket (e.g. the checkout window stalled). The reference is
 * checked with Paystack itself, then given the same checks as any ticket payment.
 */
const tickets = new Elysia()
    .use(isAdmin_Authenticated)
    .use(paystack)
    .use(sendMail)
    .post("/tickets/from-reference", async ({ body, set, paystack_VerifyTransaction, mailConfig, generateAtpEmail }) => {
        const reference = body.reference.trim();
        if (!/^[A-Za-z0-9.=-]+$/.test(reference) || !reference.includes("-ticket-")) {
            set.status = 400;
            return { message: "That isn't a tournament ticket reference. It looks like name-ticket-1234567890." };
        }

        let payment: any;
        try {
            payment = (await paystack_VerifyTransaction(reference))?.data;
        } catch (err) {
            set.status = 502;
            return { message: paystackError(err) || "Paystack couldn't be reached. Try again in a minute." };
        }
        if (!payment) {
            set.status = 404;
            return { message: "Paystack has no payment with that reference." };
        }

        // The player the payment was started by; an admin's pick has to agree with it.
        const metaUser = payment?.metadata?.userId;
        let player: any = metaUser && mongoose.isValidObjectId(metaUser) ? await User.findById(metaUser).lean() : null;
        if (!player && payment?.customer?.email) player = await User.findOne({ email: String(payment.customer.email).toLowerCase() }).lean();
        if (!player) {
            set.status = 404;
            return { message: `No ATP account matches the payer (${payment?.customer?.email || "unknown email"}).` };
        }
        if (body.userId && String(player._id) !== body.userId) {
            set.status = 400;
            return { message: `This payment was made by ${player.fullName || player.email}, not this player.` };
        }

        const result = await issueTicket({ reference, payment, user: player, mail: { mailConfig, generateAtpEmail } });
        switch (result.status) {
            case "created":
                return { message: `${player.fullName} is now registered for ${result.tournament.name}. Ticket ${result.match.token} has been sent to them.`, ticket: result.match.token };
            case "exists":
                return { message: `This payment already has a ticket (${result.match.token}). Nothing to do.`, ticket: result.match.token };
            case "already-registered":
                return { message: `${player.fullName} is already registered for this tournament (ticket ${result.match.token}).`, ticket: result.match.token };
            default:
                set.status = 400;
                return { message: `No ticket issued: ${result.problem}.` };
        }
    }, { body: t.Object({ reference: t.String({ minLength: 5, maxLength: 120 }), userId: t.Optional(t.String()) }) })
    // Exception for a player who has paid but whose payment reference can't be traced. Requires a
    // written reason, which is stored on the entry; the ticket shows as "manual" in exports.
    .post("/tickets/manual", async ({ body, set, mailConfig, generateAtpEmail }) => {
        if (!mongoose.isValidObjectId(body.userId) || !mongoose.isValidObjectId(body.tournamentId)) {
            set.status = 400;
            return { message: "Choose a player and a tournament." };
        }
        const note = body.note.trim();
        if (note.length < 5) {
            set.status = 400;
            return { message: "Add a short reason, e.g. \"Paid on Paystack 11 Dec, reference unavailable\"." };
        }
        const player: any = await User.findById(body.userId).lean();
        if (!player) {
            set.status = 404;
            return { message: "Player not found." };
        }
        const result = await issueManualTicket({ user: player, tournamentId: body.tournamentId, note, mail: { mailConfig, generateAtpEmail } });
        if (result.status === "created") return { message: `${player.fullName} is now registered for ${result.tournament.name} (manual entry). Ticket ${result.match.token} has been sent to them.`, ticket: result.match.token };
        if (result.status === "already-registered") return { message: `${player.fullName} is already registered for this tournament (ticket ${result.match.token}).`, ticket: result.match.token };
        set.status = 400;
        return { message: result.status === "problem" ? `Not registered: ${result.problem}.` : "Not registered." };
    }, { body: t.Object({ userId: t.String(), tournamentId: t.String(), note: t.String({ maxLength: 300 }) }) });

export default tickets;
