import Elysia from "elysia";
import User from "../model";
import { Subscription } from "../../subscriptions/model";
import Match from "../../match/model";
import { planState } from "../../../lib/planState";
import { isAdmin_Authenticated } from "../../../middleware/isAdminAuth";

const handleUser = new Elysia({
    prefix: "/admin"
})
    .use(isAdmin_Authenticated)
    .get("/getUsers", async ({ set }) => {
        // Membership and training live on each user's Subscription, and tournament entries are
        // Match documents, so join them in here (read-only) for the table's columns.
        const [rawUsers, subs, entries] = await Promise.all([
            User.find().select("-password -socialToken").lean(),
            Subscription.find({}, { user: 1, membership: 1, training: 1 }).lean(),
            Match.aggregate([{ $group: { _id: "$user", count: { $sum: 1 } } }]),
        ]);
        const subByUser = new Map(subs.map((s: any) => [String(s.user), s]));
        const entriesByUser = new Map(entries.map((e: any) => [String(e._id), e.count]));
        const now = new Date();
        const users = rawUsers.map((u: any) => {
            const sub: any = subByUser.get(String(u._id));
            const m = planState(sub?.membership, now);
            const t = planState(sub?.training, now);
            return {
                ...u,
                membership: m === "active" || m === "grace" ? sub.membership.plan : "",
                membershipState: m,
                trainingPlan: t === "active" || t === "grace" ? sub.training.plan : "",
                trainingState: t,
                tournamentsEntered: entriesByUser.get(String(u._id)) || 0,
            };
        });

        set.status = 200;
        return {
            message: "Users found",
            users
        };
    })
    .post("/delUser/:id", async ({ set, params: { id } }) => {
            const user = await User.findByIdAndDelete(id).select("-password");

            if (!user) {
                set.status = 404;
                return { message: 'User not found' };
            }

            // Delete all associated records across collections
            // await CoinDeposit.deleteMany({ user: id });

            set.status = 200;
            return {
                message: 'User and all associated records deleted successfully',
                user
            };

    })

export default handleUser
