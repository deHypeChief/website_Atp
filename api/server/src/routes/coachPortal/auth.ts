import { esc } from "../../middleware/sendMail";
import { hit } from "../../lib/rateLimit";
import Elysia, { t } from "elysia";
import { jwt } from "@elysiajs/jwt";
import { createHash, randomInt } from "crypto";
import Coach from "../coach/model";
import { CoachCode } from "./models";
import { atpEmail, sendAtpMail } from "../../middleware/sendMail";

/**
 * Coach logins. A coach can sign in only after the admin has invited them and they have set a
 * password from the emailed code. Coach tokens carry { coachId, tv } and are signed separately
 * from player tokens, so neither works in the other's place. Raising the coach's tokenVersion
 * (removing access, changing the password) signs them out everywhere.
 */
export const jwtCoach = new Elysia({ name: "coachJwt" }).use(
    jwt({ name: "coachJwt", secret: (Bun.env.COACH_JWT || `${Bun.env.USER_JWT}:coach`) as string, exp: "14d" })
);

const SITE = () => process.env.ACTIVE_ORIGIN || "https://atpinternational.org";
const INVITE_DAYS = 7;
const RESET_MINUTES = 30;
const MAX_TRIES = 5;
const LOCK_AFTER = 8;
const LOCK_MINUTES = 15;

const hashCode = (code: string, coachId: unknown) => createHash("sha256").update(`coach:${String(coachId)}:${code}`).digest("hex");
const findCoach = (email: string, withPassword = false) => {
    const q = Coach.findOne({ email: new RegExp(`^${email.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") });
    return withPassword ? q.select("+password") : q;
};

/** What the portal shows about the signed-in coach. */
export const coachSummary = (c: any) => ({
    _id: c._id, coachName: c.coachName?.trim(), email: c.email, imageUrl: c.imageUrl, title: c.title, level: c.level, kind: c.kind || "atp",
});

/** Emails a coach a code to set their password. Used by the admin invite and by "Forgot password". */
export async function sendCoachCode(coach: any, purpose: "invite" | "reset") {
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const ms = purpose === "invite" ? INVITE_DAYS * 864e5 : RESET_MINUTES * 6e4;
    await CoachCode.deleteMany({ coach: coach._id });
    await CoachCode.create({ coach: coach._id, token: hashCode(code, coach._id), purpose, expiresAt: new Date(Date.now() + ms) });
    const link = `${SITE()}/coach/setup?email=${encodeURIComponent(coach.email)}`;
    const name = coach.coachName?.trim().split(" ")[0] || "Coach";
    const ok = await sendAtpMail(coach.email, purpose === "invite" ? "Your ATP coach portal is ready" : "Your ATP coach portal code", atpEmail({
        title: purpose === "invite" ? "Welcome to the coach portal" : "Reset your coach password",
        content: purpose === "invite"
            ? `<p>Hi ${esc(name)},</p><p>ATP has set up your coach portal. In it you can see your players and their training plans, set your class times, send reminders, record progress and read your reviews.</p><p>Use this code to choose your password:</p><h2 style="letter-spacing:6px;font-size:32px">${code}</h2><p>It works for ${INVITE_DAYS} days. <a href="${link}">Set your password</a>, then sign in at ${SITE()}/coach.</p>`
            : `<p>Hi ${esc(name)},</p><p>Use this code to choose a new password for the coach portal:</p><h2 style="letter-spacing:6px;font-size:32px">${code}</h2><p>It works for ${RESET_MINUTES} minutes. <a href="${link}">Enter it here</a>.</p><p>If you didn't ask for this, ignore this email.</p>`,
    }));
    if (!ok) await CoachCode.deleteMany({ coach: coach._id });
    return ok;
}

/** Guard for portal routes: gives the handler the signed-in coach. */
export const isCoach_Authenticated = (app: Elysia) =>
    app.use(jwtCoach).derive(async ({ coachJwt, set, request: { headers } }) => {
        const token = headers.get("authorization")?.split(" ")[1];
        const payload: any = token ? await coachJwt.verify(token) : null;
        if (!payload?.coachId) { set.status = 401; throw new Error("Please sign in to the coach portal."); }
        const coach: any = await Coach.findById(payload.coachId);
        if (!coach || !coach.portalAccess || (coach.tokenVersion || 0) !== (payload.tv || 0)) {
            set.status = 401; throw new Error("Your session has ended. Please sign in again.");
        }
        return { coach };
    });

const coachAuth = new Elysia({ prefix: "/coach/portal" })
    .use(jwtCoach)
    .post("/login", async ({ body, set, coachJwt }) => {
        const wrong = { message: "That email and password don't match. Check them, or reset your password." };
        const coach: any = await findCoach(body.email, true);
        if (!coach || !coach.password) { set.status = 400; return wrong; }
        if (!coach.portalAccess) { set.status = 403; return { message: "Your coach portal access is switched off. Ask the ATP team to turn it back on." }; }
        if (coach.lockedUntil && coach.lockedUntil > new Date()) {
            set.status = 429; return { message: `Too many wrong tries. Try again after ${coach.lockedUntil.toLocaleTimeString("en-GB", { timeZone: "Africa/Lagos", hour: "numeric", minute: "2-digit", hour12: true })}, or reset your password.` };
        }
        if (!(await coach.comparePassword(body.password))) {
            coach.loginFails = (coach.loginFails || 0) + 1;
            if (coach.loginFails >= LOCK_AFTER) { coach.lockedUntil = new Date(Date.now() + LOCK_MINUTES * 6e4); coach.loginFails = 0; }
            await coach.save();
            set.status = 400; return wrong;
        }
        coach.loginFails = 0; coach.lockedUntil = null; coach.lastLoginAt = new Date();
        await coach.save();
        const token = await coachJwt.sign({ coachId: String(coach._id), tv: coach.tokenVersion || 0 });
        return { token, coach: coachSummary(coach) };
    }, { body: t.Object({ email: t.String({ minLength: 3 }), password: t.String({ minLength: 1 }) }) })

    // Sends a reset code. Says the same thing whether or not the email belongs to a coach.
    .post("/forgot", async ({ body, set }) => {
        const sent = { message: `If ${body.email} belongs to an ATP coach with portal access, a 6-digit code is on its way. Check spam if it doesn't arrive.` };
        const coach: any = await findCoach(body.email);
        if (!coach || !coach.portalAccess) return sent;
        const recent = await CoachCode.findOne({ coach: coach._id, createdAt: { $gt: new Date(Date.now() - 60_000) } }).lean();
        if (recent || !hit(`coach-reset-codes:${coach._id}`, 10, 24 * 60 * 60_000).ok) return sent;
        if (!(await sendCoachCode(coach, "reset"))) { set.status = 503; return { message: "We couldn't send the email just now. Please try again in a few minutes." }; }
        return sent;
    }, { body: t.Object({ email: t.String({ minLength: 3 }) }) })

    // First-time setup (from the invite) and resets both end here.
    .post("/set-password", async ({ body, set, coachJwt }) => {
        const code = body.code.replace(/\s+/g, "");
        if (body.password.length < 8) { set.status = 400; return { message: "Use at least 8 characters for your password." }; }
        const coach: any = await findCoach(body.email, true);
        const record: any = coach ? await CoachCode.findOne({ coach: coach._id }).sort({ createdAt: -1 }) : null;
        if (!coach || !record || record.expiresAt < new Date()) {
            set.status = 400; return { message: "This code has expired or was already used. Ask for a new one." };
        }
        if (!coach.portalAccess) { set.status = 403; return { message: "Your coach portal access is switched off. Ask the ATP team to turn it back on." }; }
        if (record.token !== hashCode(code, coach._id)) {
            record.attempts = (record.attempts || 0) + 1;
            set.status = 400;
            if (record.attempts >= MAX_TRIES) { await CoachCode.deleteMany({ coach: coach._id }); return { message: "Too many wrong tries. Ask for a new code." }; }
            await record.save();
            const left = MAX_TRIES - record.attempts;
            return { message: `That code isn't right. ${left} ${left === 1 ? "try" : "tries"} left.` };
        }
        coach.password = body.password;
        coach.tokenVersion = (coach.tokenVersion || 0) + 1;     // older sessions end
        coach.loginFails = 0; coach.lockedUntil = null; coach.lastLoginAt = new Date();
        await coach.save();
        await CoachCode.deleteMany({ coach: coach._id });
        const token = await coachJwt.sign({ coachId: String(coach._id), tv: coach.tokenVersion });
        return { message: "Your password is set.", token, coach: coachSummary(coach) };
    }, { body: t.Object({ email: t.String({ minLength: 3 }), code: t.String({ minLength: 4 }), password: t.String() }) });

export default coachAuth;
