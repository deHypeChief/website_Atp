import Elysia from "elysia";
import mongoose from "mongoose";
import { isAdmin_Authenticated } from "../../../middleware/isAdminAuth";
import User from "../../user/model";
import { Subscription } from "../../subscriptions/model";
import TrainingPackage from "../../subscriptions/trainingPackage.model";
import Coach from "../../coach/model";
import CoachAssignment from "../../coachAssigments/model";
import Tournament from "../../tournament/model";
import Match from "../../match/model";
import StoreOrder from "../../store/order.model";
import NewsletterSubscriber from "../../newsletterSubscriber.model";
import { CommunityComment, CommunityTopic } from "../../community/model";
import Engagement from "../../engagement/model";
import { CustomMatch } from "../../customMatch/model";

/*
 * Admin analytics.
 *
 * Where each number comes from (chosen so nothing is counted twice):
 * - Sign-up dates come from the user's MongoDB id, since users carry no createdAt field.
 * - Membership and training revenue come from each subscription's paymentHistory: those
 *   entries are written only for payments Paystack confirmed (webhook) or auto-renewals,
 *   and are de-duplicated by reference. The Transaction collection is not used: it logs
 *   tournament and store payments twice and, until now, logged failed renewals as complete.
 * - Tournament revenue is registrations (created only after a verified payment) times the
 *   tournament's entry fee.
 * - Store revenue is the total of orders marked Paid.
 */

const TZ = "Africa/Lagos";
const DAY = 86_400_000;

type Granularity = "day" | "week" | "month";

const idAt = (date: Date) => mongoose.Types.ObjectId.createFromTime(Math.floor(date.getTime() / 1000));
const idRange = (from: Date, to: Date) => ({ $gte: idAt(from), $lt: idAt(to) });

/** "40000", "₦40,000", "40k" or "40K" → 40000. Anything unreadable counts as 0. */
export function parseNaira(value: unknown): number {
    if (typeof value === "number") return Number.isFinite(value) ? value : 0;
    const text = String(value ?? "").trim().toLowerCase().replace(/[₦,\s]/g, "");
    const match = text.match(/^(\d+(?:\.\d+)?)(k|m)?$/);
    if (!match) return 0;
    const n = Number(match[1]);
    return match[2] === "k" ? n * 1_000 : match[2] === "m" ? n * 1_000_000 : n;
}

/** Which revenue stream a Paystack reference belongs to. */
export function referenceStream(reference: string): "membership" | "training" | "tournament" | "store" | "renewal" {
    const ref = String(reference || "");
    if (ref.startsWith("ATP-STORE-")) return "store";
    if (ref.includes("-membership-")) return "membership";
    if (ref.includes("-training-")) return "training";
    if (ref.includes("-ticket-")) return "tournament";
    // Auto-renewal charges use Paystack's own references.
    return "renewal";
}

/** Calendar day in Lagos for a date, as YYYY-MM-DD. */
function lagosDay(date: Date) {
    return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

/** Bucket key for a Lagos calendar day. Weeks start on Monday. */
function bucketOf(day: string, granularity: Granularity) {
    if (granularity === "day") return day;
    if (granularity === "month") return day.slice(0, 7);
    const d = new Date(`${day}T00:00:00Z`);
    const monday = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY);
    return monday.toISOString().slice(0, 10);
}

function bucketLabel(key: string, granularity: Granularity) {
    if (granularity === "month") {
        const d = new Date(`${key}-01T00:00:00Z`);
        return d.toLocaleDateString("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" });
    }
    const d = new Date(`${key}T00:00:00Z`);
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

/** Every bucket between from and to, in order, so quiet periods show as zero instead of disappearing. */
function bucketsBetween(from: Date, to: Date, granularity: Granularity) {
    const keys: string[] = [];
    for (let t = from.getTime(); t < to.getTime(); t += DAY) {
        const key = bucketOf(lagosDay(new Date(t)), granularity);
        if (keys[keys.length - 1] !== key) keys.push(key);
    }
    return keys;
}

function pickGranularity(from: Date, to: Date): Granularity {
    const days = (to.getTime() - from.getTime()) / DAY;
    return days <= 62 ? "day" : days <= 370 ? "week" : "month";
}

function readRange(query: Record<string, string | undefined>) {
    const now = new Date();
    const to = query.to && !Number.isNaN(Date.parse(query.to)) ? new Date(query.to) : now;
    const from = query.from && !Number.isNaN(Date.parse(query.from)) ? new Date(query.from) : new Date(to.getTime() - 30 * DAY);
    const safeFrom = from < to ? from : new Date(to.getTime() - DAY);
    const span = to.getTime() - safeFrom.getTime();
    return { from: safeFrom, to, prevFrom: new Date(safeFrom.getTime() - span), prevTo: safeFrom, granularity: pickGranularity(safeFrom, to) };
}

const personName = (user: any) => (user?.fullName || "").trim() || user?.username || user?.email || "Unknown player";

const analytics = new Elysia()
    .use(isAdmin_Authenticated)
    .get("/analytics", async ({ query, set }) => {
        try {
            const { from, to, prevFrom, prevTo, granularity } = readRange(query as Record<string, string | undefined>);
            const now = new Date();
            const buckets = bucketsBetween(from, to, granularity);
            const toBucket = (date: Date) => bucketOf(lagosDay(date), granularity);

            const [
                totalUsers, newUsers, prevNewUsers, signupDays, googleUsers, usersWithPhone,
                subscriptions, packages, coaches, latestAssignments,
                tournaments, registrationAgg, registrationsInRange, prevRegistrations, registrationDays,
                paidOrders, ordersByStatus, newsletterTotal, newsletterNew,
                topicsTotal, commentsInRange, engagementAgg, customMatchAgg,
            ] = await Promise.all([
                User.countDocuments(),
                User.countDocuments({ _id: idRange(from, to) }),
                User.countDocuments({ _id: idRange(prevFrom, prevTo) }),
                User.aggregate([
                    { $match: { _id: idRange(from, to) } },
                    { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: { $toDate: "$_id" }, timezone: TZ } }, count: { $sum: 1 } } },
                ]),
                User.countDocuments({ socialAuth: true }),
                User.countDocuments({ phoneNumber: { $nin: ["", null] } }),
                Subscription.find({}, { user: 1, membership: 1, training: 1, paymentHistory: 1 }).populate("user", "fullName username email phoneNumber").lean(),
                TrainingPackage.find({}, { slug: 1, name: 1, audience: 1 }).lean(),
                Coach.find({}, { coachName: 1, level: 1, imageUrl: 1, avgRate: 1 }).lean(),
                // The newest assignment per player is the one that counts.
                CoachAssignment.aggregate([
                    { $sort: { updatedAt: -1, _id: -1 } },
                    { $group: { _id: "$playerId", status: { $first: "$status" }, coachId: { $first: "$coachId" }, at: { $first: "$updatedAt" } } },
                ]),
                Tournament.find({}, { name: 1, category: 1, location: 1, date: 1, time: 1, price: 1 }).lean(),
                Match.aggregate([
                    { $group: { _id: "$tournament", total: { $sum: 1 }, checkedIn: { $sum: { $cond: ["$tourCheck", 1, 0] } }, inRange: { $sum: { $cond: [{ $and: [{ $gte: ["$_id", idAt(from)] }, { $lt: ["$_id", idAt(to)] }] }, 1, 0] } } } },
                ]),
                Match.countDocuments({ _id: idRange(from, to) }),
                Match.countDocuments({ _id: idRange(prevFrom, prevTo) }),
                Match.aggregate([
                    { $match: { _id: idRange(from, to) } },
                    { $group: { _id: { day: { $dateToString: { format: "%Y-%m-%d", date: { $toDate: "$_id" }, timezone: TZ } }, tournament: "$tournament" }, count: { $sum: 1 } } },
                ]),
                StoreOrder.find({ paymentStatus: "Paid" }, { total: 1, paidAt: 1, createdAt: 1, items: 1 }).lean(),
                StoreOrder.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
                NewsletterSubscriber.countDocuments(),
                NewsletterSubscriber.countDocuments({ subscribedAt: { $gte: from, $lt: to } }),
                CommunityTopic.countDocuments({ status: "published" }),
                CommunityComment.countDocuments({ createdAt: { $gte: from, $lt: to }, status: "visible" }),
                Engagement.aggregate([{ $group: { _id: null, items: { $sum: 1 }, responses: { $sum: "$totalResponses" } } }]),
                CustomMatch.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
            ]);

            /* ---------- Sign-ups ---------- */
            const signupsByBucket = new Map<string, number>();
            for (const row of signupDays) {
                const key = bucketOf(row._id, granularity);
                signupsByBucket.set(key, (signupsByBucket.get(key) || 0) + row.count);
            }

            /* ---------- Membership & training ---------- */
            const packageName = new Map(packages.map((pkg: any) => [pkg.slug, pkg.name]));
            const planCount: Record<string, number> = { monthly: 0, quarterly: 0, yearly: 0 };
            const packageCount = new Map<string, number>();
            const activeTrainingPlayers = new Map<string, { slug: string; since?: Date }>();
            let lapsedMembers = 0, lapsedTraining = 0, autoRenewOn = 0;
            const expiringSoon: any[] = [];
            const soon = new Date(now.getTime() + 14 * DAY);

            const revenueStreams = ["membership", "training", "tournaments", "store"] as const;
            type Stream = typeof revenueStreams[number];
            const revenue: Record<Stream, number> = { membership: 0, training: 0, tournaments: 0, store: 0 };
            const prevRevenue: Record<Stream, number> = { membership: 0, training: 0, tournaments: 0, store: 0 };
            const revenueSeries = new Map<string, Record<Stream, number>>(buckets.map(key => [key, { membership: 0, training: 0, tournaments: 0, store: 0 }]));
            let newMemberships = 0, newTrainingPlans = 0, renewalsPaid = 0, renewalsFailed = 0;
            const seenRefs = new Set<string>();

            const addRevenue = (stream: Stream, amount: number, date: Date) => {
                if (!amount || !date) return;
                const time = date.getTime();
                if (time >= from.getTime() && time < to.getTime()) {
                    revenue[stream] += amount;
                    const row = revenueSeries.get(toBucket(date));
                    if (row) row[stream] += amount;
                } else if (time >= prevFrom.getTime() && time < prevTo.getTime()) {
                    prevRevenue[stream] += amount;
                }
            };

            for (const sub of subscriptions as any[]) {
                const m = sub.membership || {};
                const t = sub.training || {};
                const memberActive = m.status === "Paid" && m.endDate && new Date(m.endDate) > now && m.plan && m.plan !== "none";
                if (memberActive) {
                    planCount[m.plan] = (planCount[m.plan] || 0) + 1;
                    if (m.autoRenew) autoRenewOn += 1;
                    if (new Date(m.endDate) <= soon) {
                        expiringSoon.push({ name: personName(sub.user), email: sub.user?.email || "", plan: m.plan, endDate: m.endDate, autoRenew: !!m.autoRenew });
                    }
                } else if (m.status === "Expired" || (m.status === "Paid" && m.endDate && new Date(m.endDate) <= now)) {
                    lapsedMembers += 1;
                }

                const trainingActive = t.status === "Paid" && t.endDate && new Date(t.endDate) > now && t.plan && t.plan !== "none";
                if (trainingActive) {
                    packageCount.set(t.plan, (packageCount.get(t.plan) || 0) + 1);
                    if (sub.user?._id) activeTrainingPlayers.set(String(sub.user._id), { slug: t.plan });
                } else if (t.status === "Expired" || (t.status === "Paid" && t.endDate && new Date(t.endDate) <= now)) {
                    lapsedTraining += 1;
                }

                for (const payment of sub.paymentHistory || []) {
                    const ref = String(payment.transactionRef || "");
                    const stream = referenceStream(ref);
                    const date = payment.date ? new Date(payment.date) : null;
                    const inRange = date && date >= from && date < to;
                    if (stream === "renewal" && payment.status === "failed") { if (inRange) renewalsFailed += 1; continue; }
                    if (payment.status !== "paid" || !date) continue;
                    if (stream === "tournament" || stream === "store") continue; // counted from registrations and orders
                    if (ref && seenRefs.has(ref)) continue;
                    if (ref) seenRefs.add(ref);
                    const amount = Number(payment.amount) || 0;
                    if (stream === "training") { addRevenue("training", amount, date); if (inRange) newTrainingPlans += 1; }
                    else { addRevenue("membership", amount, date); if (inRange) { if (stream === "renewal") renewalsPaid += 1; else newMemberships += 1; } }
                }
            }
            expiringSoon.sort((a, b) => new Date(a.endDate).getTime() - new Date(b.endDate).getTime());
            const activeMembers = Object.values(planCount).reduce((a, b) => a + b, 0);

            /* ---------- Coaches ---------- */
            const coachName = new Map(coaches.map((coach: any) => [String(coach._id), (coach.coachName || "").trim()]));
            const perCoach = new Map<string, { assigned: number; activeTraining: number }>(coaches.map((coach: any) => [String(coach._id), { assigned: 0, activeTraining: 0 }]));
            const assignedPlayers = new Set<string>();
            let pendingAssignments = 0, orphanAssignments = 0;
            for (const row of latestAssignments) {
                const player = String(row._id);
                if (row.status === "Assigned" && row.coachId) {
                    const key = String(row.coachId);
                    const stats = perCoach.get(key);
                    if (!stats) { orphanAssignments += 1; continue; } // coach since deleted
                    stats.assigned += 1;
                    if (activeTrainingPlayers.has(player)) stats.activeTraining += 1;
                    assignedPlayers.add(player);
                } else {
                    pendingAssignments += 1;
                }
            }
            // Players paying for training right now who have no coach yet: the list to act on.
            const userById = new Map((subscriptions as any[]).filter(s => s.user?._id).map(s => [String(s.user._id), s.user]));
            const waiting = [...activeTrainingPlayers.entries()]
                .filter(([player]) => !assignedPlayers.has(player))
                .map(([player, info]) => {
                    const user = userById.get(player);
                    return { name: personName(user), email: user?.email || "", phone: user?.phoneNumber || "", package: packageName.get(info.slug) || info.slug };
                });

            /* ---------- Tournaments ---------- */
            const regByTour = new Map(registrationAgg.map((row: any) => [String(row._id), row]));
            const tournamentList = tournaments.map((tour: any) => {
                const stats: any = regByTour.get(String(tour._id)) || { total: 0, checkedIn: 0, inRange: 0 };
                const fee = parseNaira(tour.price);
                return {
                    id: String(tour._id), name: tour.name, category: tour.category, location: tour.location,
                    date: tour.date, time: tour.time, fee,
                    registrations: stats.total, checkedIn: stats.checkedIn, registrationsInRange: stats.inRange,
                    revenue: stats.total * fee,
                    status: tour.date && new Date(tour.date).getTime() >= now.getTime() - DAY ? "upcoming" : "past",
                };
            }).sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime());
            const feeByTour = new Map(tournamentList.map((tour: any) => [tour.id, tour.fee]));
            const registrationSeries = new Map<string, number>(buckets.map(key => [key, 0]));
            for (const row of registrationDays) {
                const key = bucketOf(row._id.day, granularity);
                registrationSeries.set(key, (registrationSeries.get(key) || 0) + row.count);
                const fee = feeByTour.get(String(row._id.tournament)) || 0;
                revenue.tournaments += fee * row.count;
                const r = revenueSeries.get(key); if (r) r.tournaments += fee * row.count;
            }
            const prevTourRevenue = await Match.aggregate([
                { $match: { _id: idRange(prevFrom, prevTo) } },
                { $group: { _id: "$tournament", count: { $sum: 1 } } },
            ]);
            for (const row of prevTourRevenue) prevRevenue.tournaments += (feeByTour.get(String(row._id)) || 0) * row.count;

            /* ---------- Store ---------- */
            const productSales = new Map<string, { name: string; quantity: number; revenue: number }>();
            let storeOrdersInRange = 0;
            for (const order of paidOrders as any[]) {
                const date = new Date(order.paidAt || order.createdAt);
                addRevenue("store", Number(order.total) || 0, date);
                if (date >= from && date < to) {
                    storeOrdersInRange += 1;
                    for (const item of order.items || []) {
                        const key = item.name || String(item.product);
                        const row = productSales.get(key) || { name: key, quantity: 0, revenue: 0 };
                        row.quantity += Number(item.quantity) || 0;
                        row.revenue += (Number(item.price) || 0) * (Number(item.quantity) || 0);
                        productSales.set(key, row);
                    }
                }
            }

            const totalRevenue = Object.values(revenue).reduce((a, b) => a + b, 0);
            const prevTotalRevenue = Object.values(prevRevenue).reduce((a, b) => a + b, 0);
            const engagement = engagementAgg[0] || { items: 0, responses: 0 };

            return {
                range: { from, to, prevFrom, prevTo, granularity },
                generatedAt: now,
                kpis: {
                    users: { total: totalUsers, new: newUsers, prevNew: prevNewUsers },
                    members: { active: activeMembers, share: totalUsers ? activeMembers / totalUsers : 0 },
                    training: { active: activeTrainingPlayers.size },
                    coached: { players: assignedPlayers.size, waiting: waiting.length },
                    registrations: { inRange: registrationsInRange, prev: prevRegistrations },
                    revenue: { total: totalRevenue, prev: prevTotalRevenue },
                },
                signups: {
                    series: buckets.map(key => ({ key, label: bucketLabel(key, granularity), count: signupsByBucket.get(key) || 0 })),
                    bySource: { email: totalUsers - googleUsers, google: googleUsers },
                    withPhone: usersWithPhone,
                },
                membership: {
                    byPlan: (["monthly", "quarterly", "yearly"] as const).map(plan => ({ plan, active: planCount[plan] || 0 })),
                    active: activeMembers,
                    free: Math.max(0, totalUsers - activeMembers - lapsedMembers),
                    lapsed: lapsedMembers,
                    autoRenewOn,
                    newInRange: newMemberships,
                    renewalsPaid,
                    renewalsFailed,
                    expiringSoon: expiringSoon.slice(0, 25),
                },
                training: {
                    byPackage: [...new Set([...packages.map((pkg: any) => pkg.slug), ...packageCount.keys()])]
                        .map(slug => ({ slug, name: packageName.get(slug) || slug, active: packageCount.get(slug) || 0 }))
                        .sort((a, b) => b.active - a.active),
                    active: activeTrainingPlayers.size,
                    lapsed: lapsedTraining,
                    newInRange: newTrainingPlans,
                },
                coaches: {
                    assignedPlayers: assignedPlayers.size,
                    pending: pendingAssignments,
                    orphaned: orphanAssignments,
                    waiting,
                    perCoach: coaches.map((coach: any) => ({
                        id: String(coach._id), name: coachName.get(String(coach._id)) || "Unnamed coach", level: coach.level,
                        image: coach.imageUrl, rating: coach.avgRate || 0,
                        ...(perCoach.get(String(coach._id)) || { assigned: 0, activeTraining: 0 }),
                    })).sort((a: any, b: any) => b.assigned - a.assigned),
                },
                tournaments: {
                    list: tournamentList,
                    registrationsInRange,
                    series: buckets.map(key => ({ key, label: bucketLabel(key, granularity), count: registrationSeries.get(key) || 0 })),
                },
                revenue: {
                    total: totalRevenue,
                    prevTotal: prevTotalRevenue,
                    byStream: revenue,
                    prevByStream: prevRevenue,
                    series: buckets.map(key => ({ key, label: bucketLabel(key, granularity), ...(revenueSeries.get(key) || { membership: 0, training: 0, tournaments: 0, store: 0 }) })),
                },
                store: {
                    paidOrdersInRange: storeOrdersInRange,
                    revenueInRange: revenue.store,
                    byStatus: Object.fromEntries(ordersByStatus.map((row: any) => [row._id, row.count])),
                    topProducts: [...productSales.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 8),
                },
                community: {
                    newsletter: { total: newsletterTotal, newInRange: newsletterNew },
                    publishedTopics: topicsTotal,
                    commentsInRange,
                    engagement: { items: engagement.items, responses: engagement.responses },
                    customMatches: Object.fromEntries(customMatchAgg.map((row: any) => [row._id, row.count])),
                },
            };
        } catch (error) {
            console.error("Analytics failed:", error);
            set.status = 500;
            return { message: "Analytics could not be calculated right now." };
        }
    })
    // Who is registered for one tournament, for the drill-down and CSV export.
    // Everyone who signed up in the range (sign-up time is read from the account id), and each
    // tournament they hold a paid entry for. Powers the "New sign-ups" list in the export.
    .get("/analytics/signups", async ({ query, set }) => {
        try {
            const { from, to } = readRange(query as Record<string, string | undefined>);
            const users: any[] = await User.find({
                _id: { $gte: mongoose.Types.ObjectId.createFromTime(Math.floor(from.getTime() / 1000)), $lte: mongoose.Types.ObjectId.createFromTime(Math.floor(to.getTime() / 1000)) },
            }).select("fullName username email phoneNumber level").sort({ _id: 1 }).lean();
            const entries: any[] = await Match.find({ user: { $in: users.map(u => u._id) } }).select("user tournament token").lean();
            const byUser = new Map<string, Array<{ tournamentId: string; code: string }>>();
            for (const e of entries) {
                const list = byUser.get(String(e.user)) || [];
                list.push({ tournamentId: String(e.tournament), code: e.token || "" });
                byUser.set(String(e.user), list);
            }
            return {
                players: users.map(u => ({
                    name: personName(u), username: u.username || "", email: u.email || "", phone: u.phoneNumber || "", level: u.level || "",
                    signedUpAt: (u._id as mongoose.Types.ObjectId).getTimestamp(), entries: byUser.get(String(u._id)) || [],
                })),
            };
        } catch (err) {
            console.error("Error building sign-up list:", err);
            set.status = 500;
            return { message: "Couldn't build the sign-up list." };
        }
    })
    .get("/analytics/tournaments/:id", async ({ params, set }) => {
        if (!mongoose.isValidObjectId(params.id)) { set.status = 400; return { message: "Invalid tournament." }; }
        const tour: any = await Tournament.findById(params.id).lean();
        if (!tour) { set.status = 404; return { message: "Tournament not found." }; }
        const matches: any[] = await Match.find({ tournament: params.id })
            .populate("user", "fullName username email phoneNumber level")
            .sort({ _id: 1 })
            .lean();
        const fee = parseNaira(tour.price);
        const userIds = matches.map(m => m.user?._id).filter(Boolean);
        const subs: any[] = await Subscription.find({ user: { $in: userIds } }, { user: 1, membership: 1 }).lean();
        const memberOf = new Map(subs.map(s => [String(s.user), s.membership]));
        const now = new Date();
        return {
            tournament: { id: String(tour._id), name: tour.name, date: tour.date, fee, location: tour.location },
            registrants: matches.map(m => {
                const membership: any = memberOf.get(String(m.user?._id));
                const member = membership?.status === "Paid" && membership?.endDate && new Date(membership.endDate) > now ? membership.plan : "";
                return {
                    name: personName(m.user), username: m.user?.username || "", email: m.user?.email || "", phone: m.user?.phoneNumber || "",
                    level: m.user?.level || "", registeredAt: (m._id as mongoose.Types.ObjectId).getTimestamp(),
                    code: m.token || "", checkedIn: !!m.tourCheck, medal: m.medal && m.medal !== "null" ? m.medal : "", member,
                    // An entry only exists once Paystack confirmed the payment, so every row has paid the fee.
                    signedUpAt: m.user?._id ? (m.user._id as mongoose.Types.ObjectId).getTimestamp() : null,
                    paid: fee, reference: m.flutterPaymentId || "",
                };
            }),
        };
    });

export default analytics;
