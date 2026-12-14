import Elysia, { t } from "elysia";
import mongoose from "mongoose";
import { isAdmin_Authenticated } from "../../middleware/isAdminAuth";
import Coach from "../coach/model";
import { CoachCode, TrainingClass, Assessment } from "./models";
import { sendCoachCode } from "./auth";

/** Admin controls for coach logins: invite (or re-send), and switch access off. */
const coachPortalAdmin = new Elysia({ prefix: "/coach/admin" })
    .use(isAdmin_Authenticated)
    .post("/:id/invite", async ({ params, set }) => {
        const coach: any = mongoose.isValidObjectId(params.id) ? await Coach.findById(params.id) : null;
        if (!coach) { set.status = 404; return { message: "Coach not found" }; }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(coach.email || "")) { set.status = 400; return { message: "Add a valid email for this coach first." }; }
        coach.portalAccess = true;
        await coach.save();
        if (!(await sendCoachCode(coach, "invite"))) { set.status = 503; return { message: "Access is on, but the invite email couldn't be sent. Try again in a few minutes." }; }
        return { message: `Invite sent to ${coach.email}. The code works for 7 days.` };
    })
    .post("/:id/portal", async ({ params, body, set }) => {
        const coach: any = mongoose.isValidObjectId(params.id) ? await Coach.findById(params.id) : null;
        if (!coach) { set.status = 404; return { message: "Coach not found" }; }
        coach.portalAccess = body.access;
        if (!body.access) { coach.tokenVersion = (coach.tokenVersion || 0) + 1; await CoachCode.deleteMany({ coach: coach._id }); }
        await coach.save();
        return { message: body.access ? "Portal access is on." : `${coach.coachName.trim()} is signed out and can't sign in until you turn access back on.` };
    }, { body: t.Object({ access: t.Boolean() }) })
    // What each coach has been doing, for the coaches table.
    .get("/portal-activity", async () => {
        const since = new Date(Date.now() - 30 * 864e5);
        const [classes, assessments] = await Promise.all([
            TrainingClass.aggregate([{ $match: { startsAt: { $gte: since } } }, { $group: { _id: "$coach", total: { $sum: 1 }, done: { $sum: { $cond: [{ $eq: ["$status", "done"] }, 1, 0] } } } }]),
            Assessment.aggregate([{ $match: { date: { $gte: since } } }, { $group: { _id: "$coach", total: { $sum: 1 } } }]),
        ]);
        const out: Record<string, { classes: number, classesDone: number, assessments: number }> = {};
        for (const c of classes) out[String(c._id)] = { classes: c.total, classesDone: c.done, assessments: 0 };
        for (const a of assessments) (out[String(a._id)] ||= { classes: 0, classesDone: 0, assessments: 0 }).assessments = a.total;
        return { activity: out };
    });

export default coachPortalAdmin;
