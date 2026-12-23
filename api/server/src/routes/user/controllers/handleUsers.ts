import Elysia from "elysia";
import mongoose from "mongoose";
import { deleteAccount } from "../deleteAccount";
import User, { PRIVATE_USER_FIELDS } from "../model";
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
            User.find().select(PRIVATE_USER_FIELDS).lean(),
            Subscription.find({}, { user: 1, membership: 1, training: 1 }).lean(),
            Match.aggregate([{ $group: { _id: "$user", count: { $sum: 1 } } }]),
        ]);
        const subByUser = new Map(subs.map((s: any) => [String(s.user), s]));
        const entriesByUser = new Map(entries.map((e: any) => [String(e._id), e.count]));
        const now = new Date();
        // Shopper accounts are the shop's customers (Store → Customers), not players, unless they've since joined.
        const users = rawUsers.filter((u: any) => {
            if (!u.shopper) return true;
            const m = planState((subByUser.get(String(u._id)) as any)?.membership, now);
            return m === "active" || m === "grace";
        }).map((u: any) => {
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
    // Same routine as a player deleting their own account: personal data goes, money records stay.
    .post("/delUser/:id", async ({ set, params: { id } }) => {
        if (!mongoose.isValidObjectId(id)) { set.status = 404; return { message: 'User not found' }; }
        const result = await deleteAccount(id);
        if (!result.ok) { set.status = 404; return { message: 'User not found' }; }
        return { message: 'The account was deleted. Payment records were kept without personal details.' };
    })

export default handleUser
