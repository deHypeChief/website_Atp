import Elysia, { t } from "elysia";
import mongoose from "mongoose";
import { isUser_Authenticated } from "../../middleware/isUserAuth";
import { isAdmin_Authenticated } from "../../middleware/isAdminAuth";
import { PerkSettings, FreeSession } from "./model";
import { clearPerksCache, getPerks, membershipOf, quarterOf } from "../../lib/memberPerks";
import { PLAN_KEYS, checkPrices, clearPricesCache, getPrices, type Prices } from "../../lib/membershipPrices";
import { MembershipPrices } from "./model";
import CoachAssignment from "../coachAssigments/model";
import Notify from "../notifications/model";

const publicNumbers = (p: Awaited<ReturnType<typeof getPerks>>) => ({
    trainingDiscount: p.trainingDiscount, tournamentDiscount: p.tournamentDiscount, storeDiscount: p.storeDiscount,
    earlyAccessHours: p.earlyAccessHours, freeSessions: p.freeSessions,
    hasPremiumGroup: Boolean(p.premiumGroupLink), hasFreeGroup: Boolean(p.freeGroupLink),
});

/** Whether this player can claim a free session now, and their claim for this quarter if any. */
async function freeSessionState(userId: unknown, premium: boolean, plan: string) {
    const perks = await getPerks();
    const quarter = quarterOf();
    const current: any = await FreeSession.findOne({ user: userId, quarter, status: { $ne: "cancelled" } })
        .populate("coach", "coachName").lean();
    let reason = "";
    if (!perks.freeSessions) reason = "Free sessions aren't being offered right now.";
    else if (!premium) reason = "Free sessions come with a quarterly or yearly Premium membership.";
    else if (!["quarterly", "yearly"].includes(plan)) reason = "Free sessions come with quarterly and yearly Premium. Your monthly plan doesn't include one.";
    else if (current) reason = "You've claimed this quarter's free session.";
    return { eligible: !reason, reason, quarter, current };
}

const SESSION_STATUS = ["requested", "scheduled", "done", "cancelled"] as const;

/** Tells the player what happened to their free session. Shared with the coach portal. */
export async function notifyFreeSession(session: any) {
    const when = session.scheduledAt ? new Date(session.scheduledAt).toLocaleString("en-GB", { timeZone: "Africa/Lagos", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }) : "";
    const text: Record<string, string> = {
        scheduled: `Your free coaching session is booked${when ? ` for ${when}` : ""}${session.venue ? ` at ${session.venue}` : ""}.${session.reply ? ` ${session.reply}` : ""}`,
        done: "Your free coaching session is marked as done. See you on court!",
        cancelled: `Your free coaching session request was cancelled.${session.reply ? ` ${session.reply}` : ""} You can claim it again this quarter.`,
    };
    if (!text[session.status]) return;
    await Notify.create({ userID: session.user, title: "Your free coaching session", message: text[session.status], type: session.status === "cancelled" ? "alert" : "success", category: "training", link: "/u/coach" }).catch(() => {});
}

const perksPublic = new Elysia({ prefix: "/perks" })
    .get("/", async ({ set }) => {
        set.headers["cache-control"] = "public, max-age=120";
        // The plan prices ride along so the website's plan cards show what checkout will charge.
        return { perks: { ...publicNumbers(await getPerks()), prices: await getPrices() } };
    });

const perksPlayer = new Elysia({ prefix: "/perks" })
    .use(isUser_Authenticated)
    // Everything a player's dashboard needs about their perks. The Premium group link is only sent to members.
    .get("/me", async ({ user }) => {
        const perks = await getPerks();
        const { premium, plan, endDate } = await membershipOf(user._id);
        return {
            premium, plan, endDate,
            perks: publicNumbers(perks),
            groups: { free: perks.freeGroupLink || null, premium: premium ? perks.premiumGroupLink || null : null },
            freeSession: await freeSessionState(user._id, premium, plan),
        };
    })
    .post("/free-session", async ({ user, body, set }) => {
        const { premium, plan } = await membershipOf(user._id);
        const state = await freeSessionState(user._id, premium, plan);
        if (!state.eligible) { set.status = 400; return { message: state.reason }; }
        const assignment: any = await CoachAssignment.findOne({ playerId: user._id, status: "Assigned" }).select("coachId").lean();
        const session = await FreeSession.create({ user: user._id, quarter: state.quarter, coach: assignment?.coachId || null, note: (body.note || "").trim().slice(0, 500) });
        await Notify.create({ userID: user._id, title: "Free session requested", message: assignment?.coachId ? "Your coach will pick a time and you'll be notified here." : "The ATP team will book your session and let you know here.", type: "info", category: "training", link: "/u/coach" }).catch(() => {});
        return { message: "Your free session is requested. You'll be told here when it's booked.", session };
    }, { body: t.Object({ note: t.Optional(t.String({ maxLength: 500 })) }) })
    .post("/free-session/:id/cancel", async ({ user, params, set }) => {
        if (!mongoose.isValidObjectId(params.id)) { set.status = 400; return { message: "Invalid request" }; }
        const session = await FreeSession.findOne({ _id: params.id, user: user._id });
        if (!session) { set.status = 404; return { message: "Request not found" }; }
        if (session.status !== "requested") { set.status = 400; return { message: "It's already booked. Message your coach or ATP to change it." }; }
        session.status = "cancelled"; await session.save();
        return { message: "Request cancelled. You can claim it again this quarter." };
    });

const perksAdmin = new Elysia({ prefix: "/perks/admin" })
    .use(isAdmin_Authenticated)
    .get("/", async () => ({ settings: await getPerks() }))
    // Membership prices (Money → Membership prices). New purchases and auto-renewals use them at once.
    .get("/prices", async () => ({ prices: await getPrices() }))
    .put("/prices", async ({ body, set, admin }: any) => {
        const prices = Object.fromEntries(PLAN_KEYS.map(k => [k, { price: Number(body?.[k]?.price), dollarPrice: Number(body?.[k]?.dollarPrice) }])) as Prices;
        const problem = checkPrices(prices);
        if (problem) { set.status = 400; return { message: problem }; }
        await MembershipPrices.findOneAndUpdate({ key: "main" }, { $set: { ...prices, updatedBy: admin?.adminName || admin?.adminEmail || "" } }, { upsert: true });
        clearPricesCache();
        return { message: "Prices saved. New purchases and renewals use them now.", prices: await getPrices() };
    })
    .put("/", async ({ body, set }) => {
        const pct = (v: unknown) => Math.min(100, Math.max(0, Math.round(Number(v) || 0)));
        const link = (v: unknown) => {
            const s = String(v ?? "").trim();
            return !s || /^https:\/\/(chat\.whatsapp\.com|wa\.me|whatsapp\.com)\//i.test(s) ? s : null;
        };
        const free = link(body.freeGroupLink), premium = link(body.premiumGroupLink);
        if (free === null || premium === null) { set.status = 400; return { message: "Paste the WhatsApp invite link (https://chat.whatsapp.com/…)." }; }
        const fields = {
            trainingDiscount: pct(body.trainingDiscount), tournamentDiscount: pct(body.tournamentDiscount), storeDiscount: pct(body.storeDiscount),
            earlyAccessHours: Math.min(720, Math.max(0, Math.round(Number(body.earlyAccessHours) || 0))),
            freeSessions: Boolean(body.freeSessions), freeGroupLink: free, premiumGroupLink: premium,
        };
        await PerkSettings.updateOne({ key: "main" }, { $set: fields }, { upsert: true });
        clearPerksCache();
        return { message: "Perks saved. The website and checkout use them straight away.", settings: await getPerks() };
    }, { body: t.Object({ trainingDiscount: t.Any(), tournamentDiscount: t.Any(), storeDiscount: t.Any(), earlyAccessHours: t.Any(), freeSessions: t.Any(), freeGroupLink: t.Optional(t.String()), premiumGroupLink: t.Optional(t.String()) }) })
    .get("/free-sessions", async ({ query }) => {
        const filter: Record<string, unknown> = {};
        if (query.status && SESSION_STATUS.includes(query.status as any)) filter.status = query.status;
        const sessions = await FreeSession.find(filter).sort({ createdAt: -1 }).limit(300)
            .populate("user", "fullName username email phoneNumber").populate("coach", "coachName").lean();
        return { sessions };
    })
    .patch("/free-sessions/:id", async ({ params, body, set }) => {
        if (!mongoose.isValidObjectId(params.id)) { set.status = 400; return { message: "Invalid request" }; }
        const session: any = await FreeSession.findById(params.id);
        if (!session) { set.status = 404; return { message: "Request not found" }; }
        const problem = await updateFreeSession(session, body);
        if (problem) { set.status = 400; return { message: problem }; }
        return { message: "Saved. The player has been told.", session };
    }, { body: t.Object({ status: t.Optional(t.String()), scheduledAt: t.Optional(t.Nullable(t.String())), venue: t.Optional(t.String()), reply: t.Optional(t.String()), coach: t.Optional(t.Nullable(t.String())) }) });

type FreeSessionChange = { status?: string, scheduledAt?: string | null, venue?: string, reply?: string, coach?: string | null };

/** Books, closes or cancels a free session and tells the player. Returns a problem to show, or null. Shared with the coach portal. */
export async function updateFreeSession(session: any, body: FreeSessionChange): Promise<string | null> {
    const before = session.status;
    if (body.status && SESSION_STATUS.includes(body.status as any)) session.status = body.status;
    if (body.scheduledAt !== undefined) {
        const when = body.scheduledAt ? new Date(body.scheduledAt) : null;
        if (when && isNaN(when.getTime())) return "That date and time could not be read.";
        session.scheduledAt = when;
    }
    if (body.venue !== undefined) session.venue = String(body.venue).trim().slice(0, 120);
    if (body.reply !== undefined) session.reply = String(body.reply).trim().slice(0, 500);
    if (body.coach !== undefined) session.coach = body.coach && mongoose.isValidObjectId(body.coach) ? body.coach : null;
    if (session.status === "scheduled" && !session.scheduledAt) return "Pick a date and time to book the session.";
    await session.save();
    if (session.status !== before || session.status === "scheduled") await notifyFreeSession(session);
    return null;
}

const perksPlugin = new Elysia().use(perksPublic).use(perksPlayer).use(perksAdmin);
export default perksPlugin;
