import mongoose from "mongoose";
import User from "./model";
import ResetToken from "./resetToken.model";
import Notify from "../notifications/model";
import Match from "../match/model";
import Leader from "../leaderboards/model";
import Coach from "../coach/model";
import CoachAssignment from "../coachAssigments/model";
import { CustomMatch } from "../customMatch/model";
import { CommunityComment, CommunityTopic } from "../community/model";
import Engagement from "../engagement/model";
import { Assessment, TrainingClass, CoachMessage } from "../coachPortal/models";
import { FreeSession } from "../perks/model";
import StoreOrder from "../store/order.model";
import NewsletterSubscriber from "../newsletterSubscriber.model";
import PlanPayment from "../subscriptions/planPayment.model";

/**
 * Deletes a player's account: one routine for the player's own request and for an admin.
 *
 * Personal details and everything the player made (posts, comments, polls, progress notes,
 * bookings) are removed. Money records are kept, because ATP needs them for tax, refunds and
 * chargebacks: transactions, payment history and store orders stay, with the buyer's name, phone
 * and address on orders replaced by "Deleted account".
 */
export async function deleteAccount(userId: unknown) {
    const id = new mongoose.Types.ObjectId(String(userId));
    const user: any = await User.findById(id).select("email fullName").lean();
    if (!user) return { ok: false as const };
    const sid = String(id);

    // What the player made.
    const topics = await CommunityTopic.find({ author: id }).select("_id").lean();
    await CommunityComment.deleteMany({ $or: [{ author: id }, { topic: { $in: topics.map(t => t._id) } }] });
    await CommunityTopic.deleteMany({ author: id });
    await CommunityTopic.updateMany({}, { $pull: { likedBy: sid } });
    await Engagement.deleteMany({ author: id });
    await Engagement.updateMany({ participants: sid }, { $pull: { participants: sid } });

    // Coaching.
    await Assessment.deleteMany({ player: id });
    await TrainingClass.updateMany({ $or: [{ players: id }, { attended: id }] }, { $pull: { players: id, attended: id } });
    await CoachMessage.updateMany({ players: id }, { $pull: { players: id } });
    await FreeSession.deleteMany({ user: id });
    await CoachAssignment.deleteMany({ playerId: id });
    const coaches = await Coach.find({ "comment.userID": id });
    for (const coach of coaches) {
        coach.comment = coach.comment.filter((c: any) => String(c.userID) !== sid) as any;
        coach.avgRate = coach.comment.length ? coach.comment.reduce((sum: number, c: any) => sum + c.rating, 0) / coach.comment.length : 0;
        await coach.save();
    }

    // Tournaments: the player's tickets and results.
    await Match.deleteMany({ user: id });
    await CustomMatch.deleteMany({ "participants.userId": sid });
    await Leader.deleteMany({ $or: [{ gold: id }, { silver: id }, { bronze: id }] });

    // Money records stay, without personal details.
    await StoreOrder.updateMany({ user: id }, { $set: { "delivery.name": "Deleted account", "delivery.phone": "", "delivery.address": "", "delivery.note": "" } });
    await PlanPayment.updateMany({ user: id }, { $set: { note: "Account deleted" } });

    // Sign-in, messages and the account itself.
    await ResetToken.deleteMany({ userId: id });
    await Notify.deleteMany({ userID: id });
    if (user.email) await NewsletterSubscriber.deleteMany({ email: String(user.email).toLowerCase() });
    await User.deleteOne({ _id: id });
    return { ok: true as const, email: user.email as string, fullName: user.fullName as string };
}
