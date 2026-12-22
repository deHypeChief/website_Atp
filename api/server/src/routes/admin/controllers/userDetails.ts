import { esc } from "../../../middleware/sendMail";
import { effectiveStatus } from "../../../lib/planStatus";
import Elysia from "elysia";
import mongoose from "mongoose";
import { isAdmin_Authenticated } from "../../../middleware/isAdminAuth";
import User, { PRIVATE_USER_FIELDS } from "../../user/model";
import { Subscription } from "../../subscriptions/model";
import TrainingPackage from "../../subscriptions/trainingPackage.model";
import Coach from "../../coach/model";
import CoachAssignment from "../../coachAssigments/model";
import Match from "../../match/model";
import StoreOrder from "../../store/order.model";
import { parseNaira, referenceStream } from "./analytics";
import { planState } from "../../../lib/planState";
import ResetToken from "../../user/resetToken.model";
import Notify from "../../notifications/model";
import { atpEmail, sendAtpMail } from "../../../middleware/sendMail";

// The playing levels players pick from at sign-up (values kept exactly as stored).
export const PLAYING_LEVELS = ["kids amatuer", "kids mid-level", "kids professional", "adult amatuer", "adult mid-level", "adult professional"];

/*
 * Admin: everything one user has signed up for, in one read.
 *
 * Read-only. It only runs find/findOne queries and writes nothing, so it cannot change
 * or corrupt any record. Sources:
 * - Tournaments: Match documents. One is created only after Paystack confirms the ticket
 *   payment, so every entry here is a paid registration; flutterPaymentId holds its reference.
 * - Membership and training: the user's Subscription (status, plan, end date) and its
 *   paymentHistory for the payments list.
 * - Coach: the latest CoachAssignment for the player, falling back to user.assignedCoach.
 */

const userDetails = new Elysia()
    .use(isAdmin_Authenticated)
    // Change a player's playing level (e.g. they picked the wrong one at sign-up). Only the
    // level field is written.
    .patch("/users/:id/level", async ({ params, body, set }) => {
        const level = String((body as any)?.level || "");
        if (!mongoose.isValidObjectId(params.id)) {
            set.status = 400;
            return { message: "Invalid user id" };
        }
        if (!PLAYING_LEVELS.includes(level)) {
            set.status = 400;
            return { message: "Choose one of the playing levels" };
        }
        const user = await User.findByIdAndUpdate(params.id, { $set: { level } }, { new: true }).select("_id level").lean();
        if (!user) {
            set.status = 404;
            return { message: "User not found" };
        }
        return { message: "Playing level updated", level: user.level };
    })
    // Change a player's email (a typo at sign-up, a new address). Saved in lower case, the way the
    // sign-in page sends it. Both addresses are told, so a wrong change doesn't go unnoticed.
    .patch("/users/:id/email", async ({ params, body, set }) => {
        const email = String((body as any)?.email || "").trim().toLowerCase();
        if (!mongoose.isValidObjectId(params.id)) { set.status = 400; return { message: "Invalid user id" }; }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) { set.status = 400; return { message: "That email address doesn't look right" }; }
        const user: any = await User.findById(params.id).select("email fullName");
        if (!user) { set.status = 404; return { message: "User not found" }; }
        const before = String(user.email || "");
        if (before.toLowerCase() === email) {
            if (before !== email) { user.email = email; await user.save(); }
            return { message: "That's already this player's email", email };
        }
        const escaped = email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const taken = await User.findOne({ _id: { $ne: user._id }, email: { $regex: `^${escaped}$`, $options: "i" } }).select("_id").lean();
        if (taken) { set.status = 409; return { message: "Another account already uses this email" }; }
        user.email = email;
        await user.save();
        // A reset code sent to the old address shouldn't work any more.
        await ResetToken.deleteMany({ userId: user._id });
        await Notify.create({ userID: user._id, type: "info", category: "general", title: "Your email was updated", message: `The ATP team changed your account email to ${email}. Sign in with this email from now on.` });
        const name = user.fullName || "there";
        sendAtpMail(email, "Your ATP account email was updated", atpEmail({ title: "Email updated", content: `<p>Hi ${esc(name)},</p><p>The ATP team has set this address, <b>${email}</b>, as the email for your ATP account. Use it to sign in from now on; your password hasn't changed.</p>` }));
        if (before) sendAtpMail(before, "Your ATP account email was changed", atpEmail({ title: "Email changed", content: `<p>Hi ${esc(name)},</p><p>The ATP team changed the email on your ATP account from this address to <b>${email}</b>. If you didn't ask for this, contact the ATP team.</p>` }));
        return { message: "Email updated. The player has been told at both addresses.", email };
    })
    .get("/users/:id/overview", async ({ params, set }) => {
        if (!mongoose.isValidObjectId(params.id)) {
            set.status = 400;
            return { message: "Invalid user id" };
        }
        const user: any = await User.findById(params.id).select(PRIVATE_USER_FIELDS).lean();
        if (!user) {
            set.status = 404;
            return { message: "User not found" };
        }

        const [sub, matches, assignment, orders]: any[] = await Promise.all([
            Subscription.findOne({ user: user._id }).lean(),
            Match.find({ user: user._id }).populate("tournament", "name date time location category price").lean(),
            CoachAssignment.findOne({ playerId: user._id }).sort({ updatedAt: -1 }).lean(),
            StoreOrder.find({ user: user._id, paymentStatus: "Paid" }, { total: 1 }).lean(),
        ]);

        const now = new Date();
        const trainingSlug = sub?.training?.plan && sub.training.plan !== "none" ? sub.training.plan : null;
        const trainingPackage: any = trainingSlug ? await TrainingPackage.findOne({ slug: trainingSlug }, { name: 1, audience: 1 }).lean() : null;

        const coachId = assignment?.coachId || user.assignedCoach;
        const coach: any = coachId ? await Coach.findById(coachId, { coachName: 1, level: 1, imageUrl: 1 }).lean() : null;

        const tournaments = matches
            .map((m: any) => {
                const t = m.tournament;
                return {
                    id: String(t?._id || m.tournament || ""),
                    name: t?.name || "Deleted tournament",
                    date: t?.date || null,
                    time: t?.time || "",
                    location: t?.location || "",
                    category: t?.category || "",
                    fee: t ? parseNaira(t.price) : 0,
                    paid: true,
                    reference: m.flutterPaymentId || "",
                    ticket: m.token || "",
                    checkedIn: !!m.tourCheck,
                    won: !!m.won,
                    medal: m.medal && m.medal !== "null" ? m.medal : null,
                    upcoming: t?.date ? new Date(t.date).getTime() >= now.getTime() - 86_400_000 : false,
                };
            })
            .sort((a: any, b: any) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());

        // Same Paystack reference can appear twice (webhook and verify); keep one.
        const seen = new Set<string>();
        const payments = (sub?.paymentHistory || [])
            .filter((p: any) => {
                const key = p.transactionRef || `${p.date}-${p.amount}`;
                if (seen.has(key)) return false;
                seen.add(key);
                return true;
            })
            .map((p: any) => ({ date: p.date, amount: p.amount, status: p.status, reference: p.transactionRef, kind: referenceStream(p.transactionRef) }))
            .sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime());

        return {
            user,
            membership: {
                plan: sub?.membership?.plan || "none",
                status: effectiveStatus(sub?.membership),
                state: planState(sub?.membership, now),
                endDate: sub?.membership?.endDate || null,
                graceUntil: sub?.membership?.gracePeriod || null,
                autoRenew: !!sub?.membership?.autoRenew,
            },
            training: {
                plan: trainingSlug,
                name: trainingPackage?.name || trainingSlug,
                audience: trainingPackage?.audience || null,
                status: effectiveStatus(sub?.training),
                state: planState(sub?.training, now),
                endDate: sub?.training?.endDate || null,
                graceUntil: sub?.training?.gracePeriod || null,
            },
            coach: coach ? { name: coach.coachName, level: coach.level, imageUrl: coach.imageUrl, status: assignment?.status || "Assigned" } : null,
            tournaments,
            payments,
            store: { paidOrders: orders.length, spent: orders.reduce((sum: number, o: any) => sum + (o.total || 0), 0) },
            totals: {
                tournamentsEntered: tournaments.length,
                tournamentFees: tournaments.reduce((sum: number, t: any) => sum + t.fee, 0),
                subscriptionPayments: payments.filter((p: any) => p.status === "paid").reduce((sum: number, p: any) => sum + (p.amount || 0), 0),
            },
        };
    });

export default userDetails;
