import { esc } from "../../middleware/sendMail";
import Match from "./model";
import Tournament from "../tournament/model";
import Transaction from "../transactions/model";
import Notify from "../notifications/model";
import TournamentDraw, { drawPostedNotice } from "../draw/model";
import { ticketPaymentProblem } from "../../lib/paystackHelpers";
import PlanPayment from "../subscriptions/planPayment.model";

/*
 * Turns a confirmed Paystack ticket payment into a tournament registration.
 *
 * Three routes lead here, and whichever arrives first wins; the others find the ticket
 * already issued and do nothing:
 *   - the player's browser returning from Paystack (/match/:tournament/matchCallback);
 *   - Paystack's own confirmation to the server (the charge.success webhook), which still
 *     arrives when the checkout window stalls or is closed before it finishes;
 *   - an admin entering the payment reference by hand (/admin/tickets/from-reference).
 *
 * The payment is checked exactly as before: a completed NGN payment of at least the entry
 * fee, by this player's email, for this tournament, and one payment per ticket.
 */

type Player = { _id: unknown; email?: string; fullName?: string };
type Mailer = { mailConfig: (to: string, subject: string, html: string) => unknown; generateAtpEmail: (opts: { title: string; content: string }) => string };

export type TicketResult =
    | { status: "created"; match: any; tournament: any }
    | { status: "exists"; match: any }                 // this payment already issued a ticket
    | { status: "already-registered"; match: any }     // the player already holds a ticket for this tournament
    | { status: "problem"; problem: string };

export async function issueTicket(opts: {
    reference: string;
    payment: any;                 // Paystack transaction (from verify, or the webhook's data)
    user: Player;
    tournamentId?: string | null; // defaults to the payment's metadata
    mail?: Mailer;
}): Promise<TicketResult> {
    const { reference, payment, user, mail } = opts;

    const used = await Match.findOne({ flutterPaymentId: reference }).lean();
    if (used) return { status: "exists", match: used };

    // The record ATP wrote when the payment started says whose ticket it is, for which tournament and how much.
    const recorded: any = await PlanPayment.findOne({ reference, kind: "ticket" }).lean();
    if (recorded && String(recorded.user) !== String(user._id)) return { status: "problem", problem: "payment was started by another player" };
    if (recorded && opts.tournamentId && String(opts.tournamentId) !== String(recorded.plan)) return { status: "problem", problem: "payment was for another tournament" };
    const tournamentId = String(recorded?.plan || opts.tournamentId || payment?.metadata?.tournamentId || "");
    if (!tournamentId) return { status: "problem", problem: "the payment doesn't say which tournament it was for" };
    const tour: any = await Tournament.findById(tournamentId).catch(() => null);
    if (!tour) return { status: "problem", problem: "tournament not found" };

    const already = await Match.findOne({ tournament: tour._id, user: user._id }).lean();
    if (already) return { status: "already-registered", match: already };

    const problem = ticketPaymentProblem(payment, {
        reference,
        tournamentId: String(tour._id),
        userId: String(user._id),
        email: user.email,
        price: tour.price,
        recordedKobo: recorded?.amountKobo,
    });
    if (problem) return { status: "problem", problem };

    let match: any;
    try {
        match = await new Match({ tournament: tour._id, user: user._id, flutterPaymentId: reference }).save();
    } catch (err: any) {
        // Browser and webhook landing at the same moment: the unique reference index stops a second ticket.
        if (err?.code === 11000) {
            const existing = await Match.findOne({ flutterPaymentId: reference }).lean();
            if (existing) return { status: "exists", match: existing };
        }
        throw err;
    }
    if (recorded) await PlanPayment.updateOne({ _id: recorded._id }, { $set: { status: "paid", paidAt: new Date() } });

    await announceTicket(match, tour, user, mail, "Tournament Registration", Number(payment?.amount) > 0 ? Number(payment.amount) / 100 : undefined);
    return { status: "created", match, tournament: tour };
}

/** Records the registration and tells the player: notification with their ticket code, and email. */
async function announceTicket(match: any, tour: any, user: Player, mail: Mailer | undefined, transactionType: string, paid?: number) {
    // What the player actually paid (a member pays less); manual tickets fall back to the list price.
    await Transaction.create({ amount: paid ?? tour.price, type: transactionType, date: new Date(), status: "Complete", user: user._id });
    await Notify.create({
        userID: user._id,
        title: `Tournament Registration Successful 🎉`,
        message: `Hey ${user.fullName}, you've successfully registered for the ${tour.name}! Your unique registration code is: ${match.token}. Keep this code safe as it will be required to participate. Best of luck in the tournament! 🏆`,
        type: "info",
    });
    // Registered after the draw was posted (e.g. a late or manual registration): tell them too.
    const draw: any = await TournamentDraw.findOne({ tournament: tour._id, released: true }).select("_id").lean();
    if (draw) await Notify.create(drawPostedNotice(user._id, tour.name));
    if (mail && user.email) {
        mail.mailConfig(
            user.email,
            `The ATP Tournament! 🏅: ${tour.name}`,
            mail.generateAtpEmail({
                title: "You're Officially Registered for the ATP Tournament! 🏅",
                content: `
                    <p>Hi ${esc(user.fullName)},</p>
                    <p>We're excited to confirm that you've successfully registered for the <strong>${esc(tour.name)}</strong> tournament! 🎉</p>
                    <p>Your unique tournament code is:</p>
                    <br/>
                    <h1 style="color: #FFD60A; font-size: 4rem">${match.token}</h1>
                    <br/>
                    <p>Please keep this code safe as you'll need it to join the tournament and check your match updates.</p>
                    <p>If you have any questions, feel free to reach out. We can't wait to see you in action! 💪</p>
                    <br/>
                    <p>Good luck and may the best player win!</p>
                    <p>Best regards,</p>
                    <p>The ATP Tournament Team</p>
                `,
            })
        );
    }
}

/**
 * Admin exception: register a player who has paid but whose Paystack reference can't be found.
 * No payment check is possible, so the entry is marked as manual and keeps the admin's reason.
 */
export async function issueManualTicket(opts: { user: Player; tournamentId: string; note: string; mail?: Mailer }): Promise<TicketResult> {
    const { user, note, mail } = opts;
    const tour: any = await Tournament.findById(opts.tournamentId).catch(() => null);
    if (!tour) return { status: "problem", problem: "tournament not found" };
    const already = await Match.findOne({ tournament: tour._id, user: user._id }).lean();
    if (already) return { status: "already-registered", match: already };
    const match = await new Match({
        tournament: tour._id, user: user._id,
        flutterPaymentId: `manual-${Date.now()}-${String(user._id)}`,
        manualNote: note,
    }).save();
    await announceTicket(match, tour, user, mail, "Tournament Registration (manual)");
    return { status: "created", match, tournament: tour };
}
