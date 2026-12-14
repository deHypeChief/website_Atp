import Elysia from "elysia";
import { isAdmin_Authenticated } from "../../../middleware/isAdminAuth";
import { Subscription } from "../../subscriptions/model";
import TrainingPackage from "../../subscriptions/trainingPackage.model";
import CoachAssignment from "../../coachAssigments/model";
import { planState } from "../../../lib/planState";

/**
 * Players section: one row per player who has, or had, a membership or training plan,
 * with each plan's state (active / grace / expired / unpaid / none) and end date, their
 * coach, and a contact. Mounted under /admin.
 */
const plans = new Elysia()
    .use(isAdmin_Authenticated)
    .get("/plans", async () => {
        const now = new Date();
        const [subs, packages, assignments]: any[] = await Promise.all([
            Subscription.find({ $or: [{ "membership.plan": { $ne: "none" } }, { "training.plan": { $nin: ["none", null, ""] } }] })
                .populate("user", "fullName username email phoneNumber picture").lean(),
            TrainingPackage.find({}, { slug: 1, name: 1 }).lean(),
            CoachAssignment.find({}, { playerId: 1, coachId: 1, status: 1 }).populate("coachId", "coachName").lean(),
        ]);
        const packageName = new Map(packages.map((p: any) => [p.slug, p.name]));
        const coachOf = new Map(assignments.map((a: any) => [String(a.playerId), a]));
        const rows = subs.filter((s: any) => s.user).map((s: any) => {
            const a: any = coachOf.get(String(s.user._id));
            const trainingSlug = s.training?.plan && s.training.plan !== "none" ? s.training.plan : null;
            return {
                _id: String(s._id),
                player: { _id: String(s.user._id), name: s.user.fullName || s.user.username || "Player", email: s.user.email, phone: s.user.phoneNumber || "", picture: s.user.picture || "" },
                membership: {
                    plan: s.membership?.plan && s.membership.plan !== "none" ? s.membership.plan : null,
                    state: planState(s.membership, now),
                    endDate: s.membership?.endDate || null,
                    autoRenew: !!s.membership?.autoRenew,
                },
                training: {
                    plan: trainingSlug,
                    name: trainingSlug ? packageName.get(trainingSlug) || trainingSlug : null,
                    state: planState(s.training, now),
                    endDate: s.training?.endDate || null,
                },
                coach: a ? { name: a.coachId?.coachName?.trim() || null, status: a.status } : null,
            };
        });
        return { plans: rows };
    });

export default plans;
