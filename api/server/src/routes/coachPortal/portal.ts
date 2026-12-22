import { esc } from "../../middleware/sendMail";
import Elysia, { t } from "elysia";
import mongoose from "mongoose";
import { randomUUID } from "crypto";
import { isCoach_Authenticated, coachSummary } from "./auth";
import { Assessment, CoachMessage, SKILLS, TrainingClass, cleanScores } from "./models";
import CoachAssignment from "../coachAssigments/model";
import { Subscription } from "../subscriptions/model";
import TrainingPackage from "../subscriptions/trainingPackage.model";
import Notify from "../notifications/model";
import { FreeSession } from "../perks/model";
import { updateFreeSession } from "../perks/plugin";
import { readCoachBody } from "../coach/fields";
import { premiumIds } from "../../lib/memberPerks";
import { effectiveStatus } from "../../lib/planStatus";
import { atpEmail, sendAtpMail } from "../../middleware/sendMail";

const isId = (v: unknown): v is string => typeof v === "string" && mongoose.isValidObjectId(v);
export const lagosTime = (d: Date | string) => new Date(d).toLocaleString("en-GB", { timeZone: "Africa/Lagos", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
const firstName = (u: any) => String(u?.fullName || u?.username || "Player").trim().split(" ")[0];
const MESSAGES_PER_DAY = 30;
/** Fields a coach may change on their own profile. Name, email, plan tier, photo and visibility stay with the admin. */
const SELF_EDITABLE = ["title", "bioInfo", "phone", "experienceYears", "playerLevels", "ageGroups", "specialties", "certifications", "venues", "availability"];

/** The players a coach is assigned to, as id strings. */
async function myPlayerIds(coachId: unknown): Promise<string[]> {
    const rows = await CoachAssignment.find({ coachId, status: "Assigned" }).select("playerId").lean();
    return [...new Set(rows.map((r: any) => String(r.playerId)))];
}

/** One row per player: who they are, their training and where they stand. */
async function rosterFor(coachId: unknown) {
    const assignments: any[] = await CoachAssignment.find({ coachId, status: "Assigned" })
        .populate("playerId", "fullName username email phoneNumber picture level dob").sort({ updatedAt: -1 }).lean();
    const players = assignments.filter((a) => a.playerId);
    const ids = players.map((a) => a.playerId._id);
    const [subs, premium, lastAssess, nextClasses] = await Promise.all([
        Subscription.find({ user: { $in: ids } }).select("user training membership").lean(),
        premiumIds(ids),
        Assessment.aggregate([{ $match: { player: { $in: ids }, coach: new mongoose.Types.ObjectId(String(coachId)) } }, { $sort: { date: -1 } }, { $group: { _id: "$player", date: { $first: "$date" }, count: { $sum: 1 } } }]),
        TrainingClass.find({ coach: coachId, status: "scheduled", startsAt: { $gte: new Date() } }).sort({ startsAt: 1 }).select("players startsAt title").lean(),
    ]);
    const slugs = [...new Set(subs.map((s: any) => s.training?.plan).filter((p: string) => p && p !== "none"))];
    const pkgs: any[] = await TrainingPackage.find({ slug: { $in: slugs } }).select("slug name").lean();
    const pkgName = new Map(pkgs.map((p) => [p.slug, p.name]));
    const subOf = new Map(subs.map((s: any) => [String(s.user), s]));
    const assessOf = new Map(lastAssess.map((a: any) => [String(a._id), a]));
    return players.map((a) => {
        const u = a.playerId, id = String(u._id), sub: any = subOf.get(id);
        const status = effectiveStatus(sub?.training);
        const next = nextClasses.find((c: any) => c.players.some((p: any) => String(p) === id));
        return {
            _id: id, fullName: u.fullName || u.username, username: u.username, email: u.email, phone: u.phoneNumber, picture: u.picture, level: u.level, dob: u.dob,
            premium: premium.has(id),
            since: a.updatedAt,
            training: { status, active: status === "Paid", plan: sub?.training?.plan || "none", planName: pkgName.get(sub?.training?.plan) || "", endDate: sub?.training?.endDate || null },
            lastAssessment: assessOf.get(id)?.date || null,
            assessments: assessOf.get(id)?.count || 0,
            nextClass: next ? { _id: next._id, title: next.title, startsAt: next.startsAt } : null,
        };
    });
}

/** Sends one in-app notice per player, and optionally the same text by email. */
async function tellPlayers(playerIds: string[], title: string, message: string, { link = "/u/coach", email = false, coachName = "" } = {}) {
    if (!playerIds.length) return;
    await Notify.insertMany(playerIds.map((id) => ({ userID: id, title, message, type: "info", category: "training", link }))).catch(() => {});
    if (!email) return;
    const users: any[] = await mongoose.model("User").find({ _id: { $in: playerIds } }).select("email fullName username").lean();
    await Promise.all(users.map((u) => sendAtpMail(u.email, title, atpEmail({
        title,
        content: `<p>Hi ${esc(firstName(u))},</p><p>${escapeHtml(message).replace(/\n/g, "<br/>")}</p>${coachName ? `<p>— ${escapeHtml(coachName)}, your ATP coach</p>` : ""}<p><a href="${process.env.ACTIVE_ORIGIN || "https://atpinternational.org"}/u/coach">Open My coach</a></p>`,
    })).catch(() => false)));
}
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

/** Reviews on a coach, newest first, with the reviewer's first name only. */
async function reviewsOf(coach: any) {
    const ids = coach.comment.map((c: any) => c.userID).filter(Boolean);
    const users: any[] = await mongoose.model("User").find({ _id: { $in: ids } }).select("fullName username picture").lean();
    const byId = new Map(users.map((u) => [String(u._id), u]));
    const list = coach.comment.map((c: any) => {
        const u = byId.get(String(c.userID));
        return { _id: c._id, rating: c.rating, comment: c.comment, at: c._id?.getTimestamp?.() || null, player: u ? { name: firstName(u), picture: u.picture } : { name: "Former player" } };
    }).reverse();
    const spread = [5, 4, 3, 2, 1].map((n) => ({ stars: n, count: list.filter((r: any) => Math.round(r.rating) === n).length }));
    return { average: Number(coach.avgRate || 0), count: list.length, spread, reviews: list };
}

const readClass = (body: any, mine: Set<string>) => {
    const out: any = {};
    if (body.title !== undefined) { const v = String(body.title).trim().slice(0, 80); if (!v) return { error: "Give the class a name, e.g. Saturday juniors." }; out.title = v; }
    if (body.startsAt !== undefined) { const d = new Date(body.startsAt); if (isNaN(d.getTime())) return { error: "That date and time could not be read." }; out.startsAt = d; }
    if (body.minutes !== undefined) out.minutes = Math.min(480, Math.max(15, Math.round(Number(body.minutes) || 60)));
    if (body.venue !== undefined) out.venue = String(body.venue).trim().slice(0, 120);
    if (body.notes !== undefined) out.notes = String(body.notes).trim().slice(0, 1000);
    if (body.players !== undefined) {
        const list = body.players === "all" ? [...mine] : Array.isArray(body.players) ? body.players.map(String) : [];
        if (list.some((id: string) => !mine.has(id))) return { error: "You can only add your own players to a class." };
        out.players = [...new Set(list)];
    }
    return { fields: out };
};

const portal = new Elysia({ prefix: "/coach/portal" })
    .use(isCoach_Authenticated)

    // ---------- Profile ----------
    .get("/me", async ({ coach }) => {
        const c: any = coach.toObject();
        delete c.password; delete c.comment;
        return { coach: { ...c, coachName: c.coachName?.trim() }, skills: SKILLS, editable: SELF_EDITABLE };
    })
    .put("/me", async ({ coach, body, set }) => {
        const picked: Record<string, unknown> = {};
        for (const k of SELF_EDITABLE) if (Object.prototype.hasOwnProperty.call(body || {}, k)) picked[k] = (body as any)[k];
        const read = readCoachBody(picked, { partial: true });
        if ("error" in read) { set.status = 400; return { message: read.error }; }
        if ("bioInfo" in read.fields && String(read.fields.bioInfo).length < 20) { set.status = 400; return { message: "Keep a short bio of at least a sentence." }; }
        coach.set(read.fields);
        await coach.save();
        return { message: "Your profile is updated. It shows on your page on the website.", coach: coachSummary(coach) };
    })
    .post("/me/password", async ({ coach, body, set }) => {
        const full: any = await coach.constructor.findById(coach._id).select("+password");
        if (!(await full.comparePassword(body.current))) { set.status = 400; return { message: "Your current password isn't right." }; }
        if (body.next.length < 8) { set.status = 400; return { message: "Use at least 8 characters for your new password." }; }
        full.password = body.next;
        await full.save();
        return { message: "Password changed. You'll stay signed in here." };
    }, { body: t.Object({ current: t.String(), next: t.String() }) })

    // ---------- Overview ----------
    .get("/overview", async ({ coach }) => {
        const roster = await rosterFor(coach._id);
        const now = new Date(), weekEnd = new Date(Date.now() + 7 * 864e5), soon = Date.now() + 14 * 864e5;
        const [upcoming, weekCount, requests, recentMessages] = await Promise.all([
            TrainingClass.find({ coach: coach._id, status: "scheduled", startsAt: { $gte: new Date(Date.now() - 2 * 36e5) } }).sort({ startsAt: 1 }).limit(5).populate("players", "fullName username").lean(),
            TrainingClass.countDocuments({ coach: coach._id, status: "scheduled", startsAt: { $gte: now, $lt: weekEnd } }),
            FreeSession.countDocuments({ coach: coach._id, status: "requested" }),
            CoachMessage.find({ coach: coach._id }).sort({ createdAt: -1 }).limit(3).lean(),
        ]);
        const active = roster.filter((p) => p.training.active);
        return {
            coach: coachSummary(coach),
            stats: {
                players: active.length, pastPlayers: roster.length - active.length, classesThisWeek: weekCount, freeSessionRequests: requests,
                rating: Number(coach.avgRate || 0), reviews: coach.comment.length,
            },
            upcoming,
            endingSoon: active.filter((p) => p.training.endDate && new Date(p.training.endDate).getTime() < soon).map((p) => ({ _id: p._id, fullName: p.fullName, endDate: p.training.endDate })),
            needsAssessment: active.filter((p) => !p.lastAssessment || Date.now() - new Date(p.lastAssessment).getTime() > 45 * 864e5).map((p) => ({ _id: p._id, fullName: p.fullName, lastAssessment: p.lastAssessment })),
            recentMessages,
        };
    })

    // ---------- Players ----------
    .get("/players", async ({ coach }) => ({ players: await rosterFor(coach._id), skills: SKILLS }))
    .get("/players/:id", async ({ coach, params, set }) => {
        const roster = await rosterFor(coach._id);
        const player = roster.find((p) => p._id === params.id);
        if (!player) { set.status = 404; return { message: "This player isn't on your list." }; }
        const [assessments, classes, freeSessions] = await Promise.all([
            Assessment.find({ player: params.id }).sort({ date: -1 }).populate("coach", "coachName").lean(),
            TrainingClass.find({ coach: coach._id, players: params.id }).sort({ startsAt: -1 }).limit(30).select("title startsAt minutes venue status attended").lean(),
            FreeSession.find({ user: params.id }).sort({ createdAt: -1 }).limit(8).lean(),
        ]);
        const done = classes.filter((c: any) => c.status === "done");
        const attended = done.filter((c: any) => c.attended.some((a: any) => String(a) === params.id)).length;
        return {
            player, skills: SKILLS,
            assessments: assessments.map((a: any) => ({ ...a, mine: String(a.coach?._id || a.coach) === String(coach._id) })),
            classes: classes.map((c: any) => ({ ...c, attended: c.attended.some((a: any) => String(a) === params.id) })),
            attendance: { done: done.length, attended },
            freeSessions,
        };
    })

    // ---------- Progress assessments ----------
    .post("/players/:id/assessments", async ({ coach, params, body, set }) => {
        const mine = new Set(await myPlayerIds(coach._id));
        if (!mine.has(params.id)) { set.status = 404; return { message: "This player isn't on your list." }; }
        const scores = cleanScores(body.scores);
        if (!Object.keys(scores).length) { set.status = 400; return { message: "Score at least one skill from 1 to 5." }; }
        const date = body.date ? new Date(body.date) : new Date();
        if (isNaN(date.getTime()) || date.getTime() > Date.now() + 864e5) { set.status = 400; return { message: "Pick today or an earlier date." }; }
        const a = await Assessment.create({ coach: coach._id, player: params.id, date, scores, strengths: body.strengths || "", workOn: body.workOn || "", notes: body.notes || "" });
        await tellPlayers([params.id], "New progress report", `${coach.coachName.trim()} recorded your progress. See your scores and what to work on next.`);
        set.status = 201;
        return { message: "Saved. Your player can see it under My coach.", assessment: a };
    }, { body: t.Object({ scores: t.Record(t.String(), t.Any()), date: t.Optional(t.String()), strengths: t.Optional(t.String({ maxLength: 1000 })), workOn: t.Optional(t.String({ maxLength: 1000 })), notes: t.Optional(t.String({ maxLength: 2000 })) }) })
    .patch("/assessments/:id", async ({ coach, params, body, set }) => {
        const a: any = isId(params.id) ? await Assessment.findOne({ _id: params.id, coach: coach._id }) : null;
        if (!a) { set.status = 404; return { message: "Assessment not found." }; }
        if (body.scores !== undefined) { const s = cleanScores(body.scores); if (!Object.keys(s).length) { set.status = 400; return { message: "Score at least one skill from 1 to 5." }; } a.scores = s; }
        for (const k of ["strengths", "workOn", "notes"] as const) if (body[k] !== undefined) a[k] = body[k];
        if (body.date) { const d = new Date(body.date); if (!isNaN(d.getTime())) a.date = d; }
        await a.save();
        return { message: "Assessment updated.", assessment: a };
    }, { body: t.Object({ scores: t.Optional(t.Record(t.String(), t.Any())), date: t.Optional(t.String()), strengths: t.Optional(t.String({ maxLength: 1000 })), workOn: t.Optional(t.String({ maxLength: 1000 })), notes: t.Optional(t.String({ maxLength: 2000 })) }) })
    .delete("/assessments/:id", async ({ coach, params, set }) => {
        const r = isId(params.id) ? await Assessment.deleteOne({ _id: params.id, coach: coach._id }) : { deletedCount: 0 };
        if (!r.deletedCount) { set.status = 404; return { message: "Assessment not found." }; }
        return { message: "Assessment deleted." };
    })

    // ---------- Classes (the coach's schedule) ----------
    .get("/classes", async ({ coach, query }) => {
        const from = query.from ? new Date(String(query.from)) : new Date(Date.now() - 14 * 864e5);
        const to = query.to ? new Date(String(query.to)) : new Date(Date.now() + 90 * 864e5);
        const classes = await TrainingClass.find({ coach: coach._id, startsAt: { $gte: from, $lte: to } }).sort({ startsAt: 1 })
            .populate("players", "fullName username picture").lean();
        return { classes, venues: coach.venues || [] };
    })
    .post("/classes", async ({ coach, body, set }) => {
        const mine = new Set(await myPlayerIds(coach._id));
        const read: any = readClass({ minutes: 60, venue: "", notes: "", players: "all", ...body }, mine);
        if (read.error) { set.status = 400; return { message: read.error }; }
        if (!read.fields.title || !read.fields.startsAt) { set.status = 400; return { message: "Add a name, a date and a time." }; }
        if (read.fields.startsAt.getTime() < Date.now() - 36e5) { set.status = 400; return { message: "That time has already passed." }; }
        const weeks = Math.min(12, Math.max(1, Math.round(Number(body.repeatWeeks) || 1)));
        const series = weeks > 1 ? randomUUID() : "";
        const docs = Array.from({ length: weeks }, (_, i) => ({ ...read.fields, coach: coach._id, series, startsAt: new Date(read.fields.startsAt.getTime() + i * 7 * 864e5) }));
        const created = await TrainingClass.insertMany(docs);
        const when = lagosTime(read.fields.startsAt) + (weeks > 1 ? `, then weekly for ${weeks} weeks` : "");
        await tellPlayers(read.fields.players.map(String), `New class: ${read.fields.title}`, `${coach.coachName.trim()} added you to ${read.fields.title}: ${when}${read.fields.venue ? ` at ${read.fields.venue}` : ""}.`);
        set.status = 201;
        return { message: weeks > 1 ? `${weeks} weekly classes added. Your players have been told.` : "Class added. Your players have been told.", classes: created };
    }, { body: t.Object({ title: t.String(), startsAt: t.String(), minutes: t.Optional(t.Numeric()), venue: t.Optional(t.String()), notes: t.Optional(t.String()), players: t.Optional(t.Union([t.Literal("all"), t.Array(t.String())])), repeatWeeks: t.Optional(t.Numeric()) }) })
    .patch("/classes/:id", async ({ coach, params, body, set }) => {
        const cls: any = isId(params.id) ? await TrainingClass.findOne({ _id: params.id, coach: coach._id }) : null;
        if (!cls) { set.status = 404; return { message: "Class not found." }; }
        const mine = new Set(await myPlayerIds(coach._id));
        const read: any = readClass(body, mine);
        if (read.error) { set.status = 400; return { message: read.error }; }
        const before = { startsAt: cls.startsAt?.getTime(), venue: cls.venue, status: cls.status };
        const scope = body.scope === "series" && cls.series ? "series" : "one";
        if (body.status === "cancelled" || body.status === "scheduled") read.fields.status = body.status;
        if (scope === "series") {
            // Same change for this class and the later ones in the series; the time moves by the same amount.
            const shift = read.fields.startsAt ? read.fields.startsAt.getTime() - cls.startsAt.getTime() : 0;
            const later: any[] = await TrainingClass.find({ coach: coach._id, series: cls.series, startsAt: { $gte: cls.startsAt }, status: { $ne: "done" } });
            for (const c of later) { const { startsAt, ...rest } = read.fields; c.set(rest); if (shift) c.startsAt = new Date(c.startsAt.getTime() + shift); await c.save(); }
        } else {
            cls.set(read.fields);
            await cls.save();
        }
        const players = cls.players.map(String);
        const label = scope === "series" ? `${cls.title} (this and later weeks)` : `${cls.title} on ${lagosTime(cls.startsAt)}`;
        if (cls.status === "cancelled" && before.status !== "cancelled") {
            await tellPlayers(players, `Class cancelled: ${cls.title}`, `${label} is cancelled.${body.reason ? ` ${String(body.reason).slice(0, 300)}` : ""}`, { email: true, coachName: coach.coachName.trim() });
        } else if (cls.startsAt.getTime() !== before.startsAt || cls.venue !== before.venue) {
            cls.remindedAt = null; await cls.save();
            await tellPlayers(players, `Class changed: ${cls.title}`, `${cls.title} is now ${lagosTime(cls.startsAt)}${cls.venue ? ` at ${cls.venue}` : ""}${scope === "series" ? ", and the later weeks move the same way" : ""}.`);
        }
        return { message: "Class updated.", trainingClass: cls };
    }, { body: t.Object({ title: t.Optional(t.String()), startsAt: t.Optional(t.String()), minutes: t.Optional(t.Numeric()), venue: t.Optional(t.String()), notes: t.Optional(t.String()), players: t.Optional(t.Union([t.Literal("all"), t.Array(t.String())])), status: t.Optional(t.String()), scope: t.Optional(t.String()), reason: t.Optional(t.String()) }) })
    .post("/classes/:id/attendance", async ({ coach, params, body, set }) => {
        const cls: any = isId(params.id) ? await TrainingClass.findOne({ _id: params.id, coach: coach._id }) : null;
        if (!cls) { set.status = 404; return { message: "Class not found." }; }
        if (cls.startsAt.getTime() > Date.now() + 36e5) { set.status = 400; return { message: "You can take the register once the class has started." }; }
        const onClass = new Set(cls.players.map(String));
        cls.attended = body.attended.filter((id) => onClass.has(id));
        cls.status = "done";
        await cls.save();
        return { message: `Register saved: ${cls.attended.length} of ${cls.players.length} came.`, trainingClass: cls };
    }, { body: t.Object({ attended: t.Array(t.String()) }) })

    // ---------- Reminders and messages ----------
    .get("/messages", async ({ coach }) => ({ messages: await CoachMessage.find({ coach: coach._id }).sort({ createdAt: -1 }).limit(50).lean() }))
    .post("/messages", async ({ coach, body, set }) => {
        const sentToday = await CoachMessage.countDocuments({ coach: coach._id, createdAt: { $gte: new Date(Date.now() - 864e5) } });
        if (sentToday >= MESSAGES_PER_DAY) { set.status = 429; return { message: `You've sent ${MESSAGES_PER_DAY} messages in the last day. Try again later.` }; }
        const mine = new Set(await myPlayerIds(coach._id));
        let players: string[] = [], audience = "", trainingClass = null;
        if (body.to === "class") {
            const cls: any = isId(body.classId) ? await TrainingClass.findOne({ _id: body.classId, coach: coach._id }).lean() : null;
            if (!cls) { set.status = 400; return { message: "Pick one of your classes." }; }
            players = cls.players.map(String); audience = `${cls.title}, ${lagosTime(cls.startsAt)}`; trainingClass = cls._id;
        } else if (body.to === "players") {
            players = (body.players || []).filter((id) => mine.has(id));
            const users: any[] = await mongoose.model("User").find({ _id: { $in: players } }).select("fullName username").lean();
            audience = users.map((u) => u.fullName || u.username).join(", ");
        } else {
            const roster = await rosterFor(coach._id);
            players = roster.filter((p) => p.training.active).map((p) => p._id); audience = "All my current players";
        }
        if (!players.length) { set.status = 400; return { message: "No players to send this to." }; }
        const title = body.title.trim().slice(0, 80), message = body.message.trim().slice(0, 1000);
        if (!title || !message) { set.status = 400; return { message: "Add a subject and a message." }; }
        await tellPlayers(players, title, message, { email: Boolean(body.email), coachName: coach.coachName.trim() });
        const saved = await CoachMessage.create({ coach: coach._id, players, trainingClass, audience, title, message, emailed: Boolean(body.email) });
        set.status = 201;
        return { message: `Sent to ${players.length} player${players.length === 1 ? "" : "s"}${body.email ? " in the app and by email" : " in the app"}.`, sent: saved };
    }, { body: t.Object({ to: t.String(), classId: t.Optional(t.String()), players: t.Optional(t.Array(t.String())), title: t.String(), message: t.String(), email: t.Optional(t.Boolean()) }) })

    // ---------- Reviews ----------
    .get("/reviews", async ({ coach }) => reviewsOf(coach))

    // ---------- Free coaching sessions (Premium perk) ----------
    .get("/free-sessions", async ({ coach }) => ({
        sessions: await FreeSession.find({ coach: coach._id }).sort({ status: 1, createdAt: -1 }).limit(100)
            .populate("user", "fullName username phoneNumber picture").lean(),
        venues: coach.venues || [],
    }))
    .patch("/free-sessions/:id", async ({ coach, params, body, set }) => {
        const session: any = isId(params.id) ? await FreeSession.findOne({ _id: params.id, coach: coach._id }) : null;
        if (!session) { set.status = 404; return { message: "Request not found." }; }
        const { coach: _ignored, ...change } = body as any;   // a coach can't hand the session to someone else
        const problem = await updateFreeSession(session, change);
        if (problem) { set.status = 400; return { message: problem }; }
        return { message: "Saved. The player has been told.", session };
    }, { body: t.Object({ status: t.Optional(t.String()), scheduledAt: t.Optional(t.Nullable(t.String())), venue: t.Optional(t.String()), reply: t.Optional(t.String()) }) });

export default portal;
export { reviewsOf, tellPlayers, myPlayerIds };
