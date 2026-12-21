import { CoachApplication } from "../../coachApply/model";
import { openAlerts, resolveAlert } from "../../../lib/alerts";
import Elysia from "elysia";
import mongoose from "mongoose";
import { isAdmin_Authenticated } from "../../../middleware/isAdminAuth";
import User from "../../user/model";
import { Subscription } from "../../subscriptions/model";
import Coach from "../../coach/model";
import CoachAssignment from "../../coachAssigments/model";
import Tournament from "../../tournament/model";
import Match from "../../match/model";
import StoreComplaint from "../../store/complaint.model";
import Vendor from "../../vendor/vendor.model";
import VendorPayable from "../../vendor/payable.model";
import Product from "../../store/product.model";
import StoreOrder from "../../store/order.model";
import { CommunityComment } from "../../community/model";
import { FreeSession } from "../../perks/model";
import { activeFilter } from "../../../lib/planStatus";

const DAY = 86_400_000;
const idSince = (date: Date) => mongoose.Types.ObjectId.createFromTime(Math.floor(date.getTime() / 1000));

/**
 * The admin's Today page: what needs someone now, and a few headline numbers.
 * Every count links to the page where it's dealt with (the admin app owns those links).
 */
const today = new Elysia()
    .use(isAdmin_Authenticated)
    // Clears an alert once someone has dealt with it. It comes back if the problem happens again.
    .post("/alerts/:kind/dismiss", async ({ params: { kind } }: any) => { await resolveAlert(kind); return { message: "Dismissed" }; })
    .get("/today", async () => {
        const now = new Date();
        const weekAgo = new Date(now.getTime() - 7 * DAY);
        const weekAhead = new Date(now.getTime() + 7 * DAY);
        const [
            waitingForCoach, freeSessionRequests, ordersToShip, problemReports, refundsFailed, vendorApplications, vendorItemsToReview, vendorsOwed, vendorItemsToCheck, vendorItemsLate, coachesWithoutLogin, coachApplications,
            membershipsEnding, trainingEnding, members, training, signupsThisWeek, commentsThisWeek, upcoming,
        ] = await Promise.all([
            CoachAssignment.countDocuments({ status: "Pending" }),
            FreeSession.countDocuments({ status: "requested" }),
            StoreOrder.countDocuments({ paymentStatus: "Paid", status: "Processing" }),
            StoreComplaint.countDocuments({ status: "open" }),
            StoreOrder.countDocuments({ "refund.status": "failed" }),
            Vendor.countDocuments({ status: "pending" }),
            Product.countDocuments({ vendor: { $ne: null }, "review.status": "submitted", vendorArchived: { $ne: true } }),
            VendorPayable.distinct("vendor", { status: "owed" }).then(list => list.length),
            StoreOrder.countDocuments({ paymentStatus: "Paid", status: "Processing", parts: { $elemMatch: { status: "to_send", droppedAt: { $ne: null } } } }),
            StoreOrder.countDocuments({ paymentStatus: "Paid", status: "Processing", parts: { $elemMatch: { status: "to_send", lateAlertAt: { $ne: null } } } }),
            Coach.countDocuments({ active: { $ne: false }, portalAccess: { $ne: true } }),
            CoachApplication.countDocuments({ status: "submitted" }),
            Subscription.countDocuments({ ...activeFilter("membership", now), "membership.endDate": { $lte: weekAhead } }),
            Subscription.countDocuments({ ...activeFilter("training", now), "training.endDate": { $lte: weekAhead } }),
            Subscription.countDocuments(activeFilter("membership", now)),
            Subscription.countDocuments(activeFilter("training", now)),
            User.countDocuments({ _id: { $gte: idSince(weekAgo) } }),
            CommunityComment.countDocuments({ createdAt: { $gte: weekAgo }, status: "visible" }),
            Tournament.find({ closedAt: null, date: { $gte: new Date(now.getTime() - 3 * DAY) } }).sort({ date: 1 }).limit(3).select("name date publicRegistrationAt category").lean(),
        ]);
        const counts = await Promise.all(upcoming.map((t: any) => Match.countDocuments({ tournament: t._id })));
        return {
            alerts: (await openAlerts()).map((a: any) => ({ kind: a.kind, title: a.title, message: a.message, lastAt: a.lastAt, count: a.count })),
            attention: { waitingForCoach, freeSessionRequests, ordersToShip, problemReports, refundsFailed, vendorApplications, vendorItemsToReview, vendorsOwed, vendorItemsToCheck, vendorItemsLate, coachesWithoutLogin, coachApplications, membershipsEnding, trainingEnding },
            numbers: { members, training, signupsThisWeek, commentsThisWeek },
            tournaments: upcoming.map((t: any, i: number) => ({
                _id: t._id, name: t.name, date: t.date, category: t.category,
                registered: counts[i], membersOnlyUntil: t.publicRegistrationAt && t.publicRegistrationAt > now ? t.publicRegistrationAt : null,
            })),
        };
    });

export default today;
