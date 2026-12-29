// Coach tutorials: coaches post free weekly videos from the coach portal, the ATP team reviews
// them in the admin, and approved ones appear in the picture vault at /vault/tutorials.
import Elysia, { t } from "elysia";
import mongoose from "mongoose";
import { isCoach_Authenticated } from "../coachPortal/auth";
import { isAdmin_Authenticated } from "../../middleware/isAdminAuth";
import { buildObjectKey, deleteFromR2, headObject, isR2Configured, presignUpload, r2PublicUrl, uploadToR2 } from "../../config/r2.config";
import { sniffImageType } from "../uploads/plugin";
import { atpEmail, esc, sendAtpMail } from "../../middleware/sendMail";
import Admin from "../admin/model";
import Coach from "../coach/model";
import Tutorial, { MAX_VIDEO_BYTES, MAX_VIDEO_SECONDS, TUTORIAL_LEVELS, TUTORIAL_TOPICS, VIDEO_TYPES } from "./model";

const SITE = () => process.env.ACTIVE_ORIGIN || "https://atpinternational.org";
const ADMIN_SITE = () => process.env.ADMIN_ORIGIN || "https://admin.atpinternational.org";
const isId = (v: unknown): v is string => typeof v === "string" && mongoose.isValidObjectId(v);
// An upload that never finished (closed tab, lost signal) is cleared after this long.
const STALE_UPLOAD_MS = 6 * 60 * 60 * 1000;
// A coach can have this many tutorials waiting for review at once.
const MAX_WAITING = 5;
const MAX_POSTER_BYTES = 2 * 1024 * 1024;

/** Monday 00:00 in Lagos, as a Date, for "this week" on the coach's page. */
export function weekStart(now = new Date()) {
    const lagos = new Date(now.getTime() + 60 * 60 * 1000); // Lagos is UTC+1 all year
    const day = (lagos.getUTCDay() + 6) % 7; // 0 = Monday
    const monday = Date.UTC(lagos.getUTCFullYear(), lagos.getUTCMonth(), lagos.getUTCDate() - day);
    return new Date(monday - 60 * 60 * 1000);
}

const coachCard = (c: any) => c ? { id: String(c._id), name: String(c.coachName || "").trim(), title: c.title || "", photo: c.imageUrl || "" } : null;

/** What the website and the coach see. Storage keys never leave the server. */
const view = (t: any, extra: Record<string, unknown> = {}) => ({
    id: String(t._id), title: t.title, description: t.description || "", topic: t.topic, level: t.level,
    status: t.status, videoUrl: t.videoUrl, posterUrl: t.posterUrl || "", durationSec: t.durationSec || 0,
    sizeBytes: t.sizeBytes || 0, reviewNote: t.reviewNote || "", submittedAt: t.submittedAt, publishedAt: t.publishedAt,
    createdAt: t.createdAt, views: t.views || 0,
    coach: t.coach && typeof t.coach === "object" && "coachName" in t.coach ? coachCard(t.coach) : undefined,
    ...extra,
});

const publicView = (t: any) => {
    const { status, reviewNote, sizeBytes, submittedAt, createdAt, ...rest } = view(t);
    return rest;
};

function removeFiles(t: any) {
    if (!isR2Configured) return;
    if (t.videoKey) deleteFromR2(t.videoKey).catch(() => {});
    if (t.posterKey) deleteFromR2(t.posterKey).catch(() => {});
}

async function clearStaleUploads(coachId: unknown) {
    const stale: any[] = await Tutorial.find({ coach: coachId, status: "uploading", createdAt: { $lt: new Date(Date.now() - STALE_UPLOAD_MS) } }).lean();
    for (const t of stale) { removeFiles(t); await Tutorial.deleteOne({ _id: t._id }); }
}

async function tellAdmins(tutorial: any, coach: any) {
    const admins: any[] = await Admin.find({ adminRole: { $in: ["owner", "admin", null, "staff"] } }).select("adminEmail").lean();
    const name = String(coach.coachName || "A coach").trim();
    await Promise.all(admins.filter(a => a.adminEmail).map(a => sendAtpMail(a.adminEmail, `New coach tutorial to review: ${tutorial.title}`, atpEmail({
        title: "A tutorial is waiting for review",
        content: `<p>${esc(name)} posted a new tutorial, <strong>${esc(tutorial.title)}</strong> (${esc(tutorial.topic)}, ${esc(tutorial.level)}).</p><p>It goes on the website once someone approves it.</p><p><a href="${ADMIN_SITE()}/coaching/tutorials">Review it in the admin</a></p>`,
    })).catch(() => false)));
}

async function tellCoach(tutorial: any, approved: boolean) {
    const coach: any = await Coach.findById(tutorial.coach).select("coachName email").lean();
    if (!coach?.email) return;
    const first = String(coach.coachName || "Coach").replace(/^coach\s+/i, "").trim().split(" ")[0];
    const html = approved
        ? atpEmail({ title: "Your tutorial is live", content: `<p>Hi ${esc(first)},</p><p>Your tutorial <strong>${esc(tutorial.title)}</strong> was approved and is now on the ATP website.</p><p><a href="${SITE()}/vault/tutorials/${tutorial._id}">Watch it on the website</a></p><p>Thank you for sharing your knowledge with the club.</p>` })
        : atpEmail({ title: "Your tutorial needs a change", content: `<p>Hi ${esc(first)},</p><p>The ATP team reviewed <strong>${esc(tutorial.title)}</strong> and asked for a change before it goes on the website:</p><blockquote>${esc(tutorial.reviewNote || "")}</blockquote><p><a href="${SITE()}/coach/tutorials">Open your tutorials</a> to update it and send it back.</p>` });
    await sendAtpMail(coach.email, approved ? "Your ATP tutorial is live" : "Your ATP tutorial needs a change", html).catch(() => false);
}

const topicT = t.Union(TUTORIAL_TOPICS.map(x => t.Literal(x)));
const levelT = t.Union(TUTORIAL_LEVELS.map(x => t.Literal(x)));

// ─── Coach portal ────────────────────────────────────────────────────────────
const coachTutorials = new Elysia({ prefix: "/coach/portal/tutorials" })
    .use(isCoach_Authenticated)
    .get("/", async ({ coach }) => {
        await clearStaleUploads(coach._id);
        const list: any[] = await Tutorial.find({ coach: coach._id, status: { $ne: "uploading" } }).sort({ createdAt: -1 }).lean();
        const since = weekStart();
        return {
            tutorials: list.map(x => view(x)),
            thisWeek: list.some(x => x.submittedAt && new Date(x.submittedAt) >= since),
            topics: TUTORIAL_TOPICS, levels: TUTORIAL_LEVELS, maxBytes: MAX_VIDEO_BYTES, maxSeconds: MAX_VIDEO_SECONDS,
        };
    })
    // Step 1: describe the video and get an address to upload it to.
    .post("/", async ({ coach, body, set }) => {
        if (!isR2Configured) { set.status = 503; return { message: "Video storage isn't set up yet. Tell the ATP team." }; }
        const ext = VIDEO_TYPES[body.contentType];
        if (!ext) { set.status = 415; return { message: "Upload an MP4, MOV or WebM video" }; }
        if (body.sizeBytes > MAX_VIDEO_BYTES) { set.status = 413; return { message: `Videos can be up to ${Math.round(MAX_VIDEO_BYTES / 1024 / 1024)} MB. Export it at 1080p or lower.` }; }
        await clearStaleUploads(coach._id);
        const waiting = await Tutorial.countDocuments({ coach: coach._id, status: { $in: ["uploading", "pending"] } });
        if (waiting >= MAX_WAITING) { set.status = 429; return { message: `You have ${MAX_WAITING} tutorials waiting for review. Wait for the team to review them first.` }; }
        const key = buildObjectKey(ext, "tutorials");
        const tutorial = await Tutorial.create({
            coach: coach._id, title: body.title, description: body.description || "", topic: body.topic, level: body.level,
            status: "uploading", videoKey: key, videoUrl: r2PublicUrl(key), videoType: body.contentType, sizeBytes: body.sizeBytes,
        });
        const uploadUrl = await presignUpload(key, body.contentType);
        return { tutorial: view(tutorial), uploadUrl, uploadHeaders: { "Content-Type": body.contentType } };
    }, { body: t.Object({
        title: t.String({ minLength: 4, maxLength: 100 }), description: t.Optional(t.String({ maxLength: 1000 })),
        topic: topicT, level: levelT, contentType: t.String({ maxLength: 40 }), sizeBytes: t.Number({ minimum: 1 }),
    }) })
    // Step 2 (optional): a still from the video, made in the browser, to show before it plays.
    .post("/:id/poster", async ({ coach, params, body, set }) => {
        if (!isId(params.id)) { set.status = 400; return { message: "Invalid tutorial" }; }
        const tut: any = await Tutorial.findOne({ _id: params.id, coach: coach._id });
        if (!tut) { set.status = 404; return { message: "Tutorial not found" }; }
        if (tut.status === "approved") { set.status = 409; return { message: "This tutorial is already on the website" }; }
        const file = (body as { image?: File })?.image;
        if (!(file instanceof File) || file.size > MAX_POSTER_BYTES) { set.status = 400; return { message: "Choose an image up to 2 MB" }; }
        const bytes = Buffer.from(await file.arrayBuffer());
        const type = sniffImageType(bytes);
        if (type !== "image/jpeg" && type !== "image/png" && type !== "image/webp") { set.status = 415; return { message: "The cover must be a JPG, PNG or WebP image" }; }
        const key = buildObjectKey(type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg", "tutorials/posters");
        const url = await uploadToR2(key, bytes, type);
        const old = tut.posterKey;
        tut.posterKey = key; tut.posterUrl = url;
        await tut.save();
        if (old) deleteFromR2(old).catch(() => {});
        return { message: "Cover saved", tutorial: view(tut) };
    })
    // Step 3: the browser finished the upload. Check the file really arrived, then queue it for review.
    .post("/:id/submit", async ({ coach, params, body, set }) => {
        if (!isId(params.id)) { set.status = 400; return { message: "Invalid tutorial" }; }
        const tut: any = await Tutorial.findOne({ _id: params.id, coach: coach._id });
        if (!tut) { set.status = 404; return { message: "Tutorial not found" }; }
        if (tut.status !== "uploading") { set.status = 409; return { message: "This tutorial was already sent for review" }; }
        const stored = await headObject(tut.videoKey);
        if (!stored || !stored.size) { set.status = 400; return { message: "The video didn't finish uploading. Try again." }; }
        if (stored.size > MAX_VIDEO_BYTES || !VIDEO_TYPES[stored.type.split(";")[0]]) {
            removeFiles(tut); await Tutorial.deleteOne({ _id: tut._id });
            set.status = 400; return { message: "That file isn't a video we can use. Upload an MP4, MOV or WebM up to 500 MB." };
        }
        if (body.durationSec > MAX_VIDEO_SECONDS) {
            removeFiles(tut); await Tutorial.deleteOne({ _id: tut._id });
            set.status = 400; return { message: `Tutorials can be up to ${MAX_VIDEO_SECONDS / 60} minutes long.` };
        }
        tut.sizeBytes = stored.size;
        tut.durationSec = Math.round(body.durationSec);
        tut.status = "pending";
        tut.submittedAt = new Date();
        await tut.save();
        tellAdmins(tut, coach).catch(() => {});
        return { message: "Sent for review. You'll get an email when it's approved.", tutorial: view(tut) };
    }, { body: t.Object({ durationSec: t.Number({ minimum: 0 }) }) })
    // Edit the words, and send a tutorial that was sent back for review again.
    .patch("/:id", async ({ coach, params, body, set }) => {
        if (!isId(params.id)) { set.status = 400; return { message: "Invalid tutorial" }; }
        const tut: any = await Tutorial.findOne({ _id: params.id, coach: coach._id });
        if (!tut) { set.status = 404; return { message: "Tutorial not found" }; }
        if (tut.status === "approved" || tut.status === "uploading") { set.status = 409; return { message: tut.status === "approved" ? "This tutorial is on the website. Ask the ATP team to take it down before changing it." : "Finish the upload first" }; }
        for (const k of ["title", "description", "topic", "level"] as const) if (body[k] !== undefined) tut[k] = body[k];
        let resubmitted = false;
        if (tut.status === "changes" && body.resubmit) { tut.status = "pending"; tut.submittedAt = new Date(); resubmitted = true; }
        await tut.save();
        if (resubmitted) tellAdmins(tut, coach).catch(() => {});
        return { message: resubmitted ? "Sent back for review" : "Saved", tutorial: view(tut) };
    }, { body: t.Object({
        title: t.Optional(t.String({ minLength: 4, maxLength: 100 })), description: t.Optional(t.String({ maxLength: 1000 })),
        topic: t.Optional(topicT), level: t.Optional(levelT), resubmit: t.Optional(t.Boolean()),
    }) })
    .delete("/:id", async ({ coach, params, set }) => {
        if (!isId(params.id)) { set.status = 400; return { message: "Invalid tutorial" }; }
        const tut: any = await Tutorial.findOneAndDelete({ _id: params.id, coach: coach._id }).lean();
        if (!tut) { set.status = 404; return { message: "Tutorial not found" }; }
        removeFiles(tut);
        return { message: "Tutorial deleted" };
    });

// ─── Admin review ────────────────────────────────────────────────────────────
const adminTutorials = new Elysia({ prefix: "/tutorials/admin" })
    .use(isAdmin_Authenticated)
    .get("/", async () => {
        const list: any[] = await Tutorial.find({ status: { $ne: "uploading" } }).populate("coach", "coachName title imageUrl").sort({ submittedAt: -1 }).lean();
        const since = weekStart();
        const coaches: any[] = await Coach.find({ portalAccess: true }).select("coachName").lean();
        const postedThisWeek = new Set(list.filter(x => x.submittedAt && new Date(x.submittedAt) >= since).map(x => String(x.coach?._id)));
        return {
            tutorials: list.map(x => view(x)),
            week: coaches.map(c => ({ id: String(c._id), name: String(c.coachName || "").trim(), posted: postedThisWeek.has(String(c._id)) })),
        };
    })
    .post("/:id/approve", async ({ params, set, admin }) => {
        if (!isId(params.id)) { set.status = 400; return { message: "Invalid tutorial" }; }
        const tut: any = await Tutorial.findOneAndUpdate(
            { _id: params.id, status: { $in: ["pending", "changes"] } },
            { $set: { status: "approved", reviewNote: "", reviewedBy: (admin as any)?._id || null, reviewedAt: new Date(), publishedAt: new Date() } },
            { new: true },
        ).populate("coach", "coachName title imageUrl").lean();
        if (!tut) { set.status = 409; return { message: "Only tutorials waiting for review can be approved" }; }
        tellCoach(tut, true).catch(() => {});
        return { message: "Approved. It's on the website now.", tutorial: view(tut) };
    })
    // Send back with a note, or take down one that's already on the website.
    .post("/:id/send-back", async ({ params, body, set, admin }) => {
        if (!isId(params.id)) { set.status = 400; return { message: "Invalid tutorial" }; }
        const tut: any = await Tutorial.findOneAndUpdate(
            { _id: params.id, status: { $in: ["pending", "approved"] } },
            { $set: { status: "changes", reviewNote: body.note.trim(), reviewedBy: (admin as any)?._id || null, reviewedAt: new Date(), publishedAt: null } },
            { new: true },
        ).populate("coach", "coachName title imageUrl").lean();
        if (!tut) { set.status = 409; return { message: "This tutorial can't be sent back now" }; }
        tellCoach(tut, false).catch(() => {});
        return { message: "Sent back to the coach", tutorial: view(tut) };
    }, { body: t.Object({ note: t.String({ minLength: 4, maxLength: 600 }) }) })
    .delete("/:id", async ({ params, set }) => {
        if (!isId(params.id)) { set.status = 400; return { message: "Invalid tutorial" }; }
        const tut: any = await Tutorial.findByIdAndDelete(params.id).lean();
        if (!tut) { set.status = 404; return { message: "Tutorial not found" }; }
        removeFiles(tut);
        return { message: "Tutorial deleted" };
    });

// ─── Website ─────────────────────────────────────────────────────────────────
const publicTutorials = new Elysia({ prefix: "/tutorials" })
    .get("/", async () => {
        const list: any[] = await Tutorial.find({ status: "approved" }).populate("coach", "coachName title imageUrl").sort({ publishedAt: -1 }).limit(300).lean();
        return { tutorials: list.filter(x => x.coach).map(publicView), topics: TUTORIAL_TOPICS, levels: TUTORIAL_LEVELS };
    })
    .get("/:id", async ({ params, set }) => {
        if (!isId(params.id)) { set.status = 404; return { message: "Tutorial not found" }; }
        const tut: any = await Tutorial.findOne({ _id: params.id, status: "approved" }).populate("coach", "coachName title imageUrl").lean();
        if (!tut || !tut.coach) { set.status = 404; return { message: "Tutorial not found" }; }
        const more: any[] = await Tutorial.find({ status: "approved", _id: { $ne: tut._id }, $or: [{ coach: tut.coach._id }, { topic: tut.topic }] })
            .populate("coach", "coachName title imageUrl").sort({ publishedAt: -1 }).limit(6).lean();
        return { tutorial: publicView(tut), more: more.filter(x => x.coach).map(publicView) };
    })
    // Counted once per browser tab by the page; not exact, just a sense of what people watch.
    .post("/:id/view", async ({ params }) => {
        if (isId(params.id)) await Tutorial.updateOne({ _id: params.id, status: "approved" }, { $inc: { views: 1 } });
        return { ok: true };
    });

const tutorialsPlugin = new Elysia().use(coachTutorials).use(adminTutorials).use(publicTutorials);
export default tutorialsPlugin;
