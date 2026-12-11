import Elysia, { t } from "elysia";
import mongoose from "mongoose";
import { isAdmin_Authenticated } from "../../middleware/isAdminAuth";
import { isUser_Authenticated } from "../../middleware/isUserAuth";
import TournamentDraw, { firstRoundName } from "./model";
import Tournament from "../tournament/model";
import Match from "../match/model";
import User from "../user/model";
import Notify from "../notifications/model";
import { CustomMatch } from "../customMatch/model";
import { buildObjectKey, deleteFromR2, isR2Configured, uploadToR2 } from "../../config/r2.config";

// The official draw document: a PDF, or a picture of the draw.
const FILE_TYPES: Record<string, string> = { "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
const MAX_FILE_BYTES = 15 * 1024 * 1024;
const looksLike = (buf: Buffer, type: string) =>
    type === "application/pdf" ? buf.subarray(0, 5).toString() === "%PDF-"
    : type === "image/png" ? buf[0] === 0x89 && buf[1] === 0x50
    : type === "image/jpeg" ? buf[0] === 0xff && buf[1] === 0xd8
    : type === "image/webp" ? buf.subarray(8, 12).toString() === "WEBP" : false;
const publicFile = (f: any) => (f?.url ? { type: f.type, name: f.name } : null);

const name = (u: any) => (u?.fullName || "").trim() || u?.username || "ATP player";
const ids = (slots: Array<unknown>) => slots.map(s => (s ? String(s) : null));

/** Players with a paid entry for this tournament: the only people who can be placed in its draw. */
async function entrants(tournamentId: mongoose.Types.ObjectId | string) {
    const userIds = await Match.distinct("user", { tournament: tournamentId });
    const users = await User.find({ _id: { $in: userIds } }).select("fullName username level").lean();
    return users.map(u => ({ _id: String(u._id), name: name(u), level: (u as any).level || "" })).sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Keeps the first-round matches in Draw & Results in step with the draw, so results are recorded
 * there as usual. Created silently: players find out who they play by revealing the draw.
 * A match that already has a result is never changed.
 */
async function syncFirstRound(draw: any) {
    const round = firstRoundName(draw.size);
    const slots = ids(draw.slots);
    const out: Array<mongoose.Types.ObjectId | null> = [];
    for (let i = 0; i < draw.size / 2; i++) {
        const a = slots[2 * i], b = slots[2 * i + 1];
        const existingId = draw.firstRoundMatches?.[i];
        const existing: any = existingId ? await CustomMatch.findById(existingId) : null;
        if (existing?.status === "completed") { out.push(existing._id); continue; }
        if (a && b) {
            const participants = [{ userId: a, winner: false }, { userId: b, winner: false }];
            if (existing) {
                existing.set({ participants, tournament: draw.tournament, round, matchType: "1v1" });
                await existing.save();
                out.push(existing._id);
            } else {
                const created = await CustomMatch.create({ status: "active", matchType: "1v1", participants, tournament: draw.tournament, round });
                out.push(created._id as mongoose.Types.ObjectId);
            }
        } else {
            if (existing) await existing.deleteOne();
            out.push(null);
        }
    }
    draw.firstRoundMatches = out;
}

/* ---------------- Admin: set the draw, release it ---------------- */
const drawAdmin = new Elysia({ prefix: "/draws/admin" })
    .use(isAdmin_Authenticated)
    .get("/:tournamentId", async ({ params, set }) => {
        if (!mongoose.isValidObjectId(params.tournamentId)) { set.status = 400; return { message: "Invalid tournament" }; }
        const tour: any = await Tournament.findById(params.tournamentId).select("name date location").lean();
        if (!tour) { set.status = 404; return { message: "Tournament not found" }; }
        const draw: any = await TournamentDraw.findOne({ tournament: tour._id }).lean();
        return {
            tournament: { id: String(tour._id), name: tour.name, date: tour.date, location: tour.location },
            entrants: await entrants(tour._id),
            draw: draw ? { size: draw.size, slots: ids(draw.slots), released: draw.released, releasedAt: draw.releasedAt, file: publicFile(draw.file), revealed: (draw.revealedBy || []).length } : null,
        };
    })
    .put("/:tournamentId", async ({ params, body, set }) => {
        if (!mongoose.isValidObjectId(params.tournamentId)) { set.status = 400; return { message: "Invalid tournament" }; }
        const tour: any = await Tournament.findById(params.tournamentId).select("_id").lean();
        if (!tour) { set.status = 404; return { message: "Tournament not found" }; }
        const { size, slots } = body;
        if (![8, 16, 32].includes(size) || slots.length !== size) { set.status = 400; return { message: `A ${size}-line draw needs exactly ${size} lines.` }; }
        const allowed = new Set((await entrants(tour._id)).map(e => e._id));
        const seen = new Set<string>();
        for (const [i, s] of slots.entries()) {
            if (!s) continue;
            if (!allowed.has(s)) { set.status = 400; return { message: `Line ${i + 1}: that player isn't registered for this tournament.` }; }
            if (seen.has(s)) { set.status = 400; return { message: `Line ${i + 1}: that player is already on another line.` }; }
            seen.add(s);
        }
        const draw: any = (await TournamentDraw.findOne({ tournament: tour._id })) || new TournamentDraw({ tournament: tour._id });
        draw.size = size;
        draw.slots = slots.map(s => (s ? new mongoose.Types.ObjectId(s) : null));
        if (draw.released) await syncFirstRound(draw);
        await draw.save();
        return { message: draw.released ? "Draw saved. Players see the change straight away." : "Draw saved. Players can't see it until you release it.", draw: { size: draw.size, slots: ids(draw.slots), released: draw.released } };
    }, { body: t.Object({ size: t.Number(), slots: t.Array(t.Union([t.String(), t.Null()])) }) })
    .post("/:tournamentId/release", async ({ params, body, set }) => {
        if (!mongoose.isValidObjectId(params.tournamentId)) { set.status = 400; return { message: "Invalid tournament" }; }
        const draw: any = await TournamentDraw.findOne({ tournament: params.tournamentId });
        if (!draw) { set.status = 404; return { message: "Save the draw first." }; }
        const filled = ids(draw.slots).filter(Boolean).length;
        if (body.released && filled < 2) { set.status = 400; return { message: "Put at least two players in the draw before releasing it." }; }
        const firstRelease = body.released && !draw.released;
        draw.released = body.released;
        draw.releasedAt = body.released ? (draw.releasedAt || new Date()) : null;
        if (body.released) await syncFirstRound(draw);
        await draw.save();
        if (firstRelease) {
            const tour: any = await Tournament.findById(draw.tournament).select("name").lean();
            // No names here: players find out who they face by revealing the draw.
            await Notify.insertMany(ids(draw.slots).filter(Boolean).map(userID => ({
                userID, title: "The draw is out 🎾", type: "info", category: "tournament",
                message: `The draw for ${tour?.name || "the tournament"} has been made. Open Tournaments to reveal your opponent.`,
            })));
        }
        return { message: body.released ? "Draw released. Registered players can now reveal their opponent." : "Draw hidden from players again." };
    }, { body: t.Object({ released: t.Boolean() }) })
    .post("/:tournamentId/file", async ({ params, body, set }) => {
        if (!mongoose.isValidObjectId(params.tournamentId)) { set.status = 400; return { message: "Invalid tournament" }; }
        const file = (body as { file?: File })?.file;
        if (!(file instanceof File)) { set.status = 400; return { message: "Choose the draw file to upload." }; }
        const ext = FILE_TYPES[file.type];
        if (!ext) { set.status = 415; return { message: "Upload the draw as a PDF (or a PNG/JPG picture)." }; }
        if (file.size > MAX_FILE_BYTES) { set.status = 413; return { message: "The file must be 15 MB or smaller." }; }
        const buf = Buffer.from(await file.arrayBuffer());
        if (!looksLike(buf, file.type)) { set.status = 415; return { message: "That file doesn't look like a real PDF or image." }; }
        if (!isR2Configured) { set.status = 503; return { message: "File storage isn't configured on the server." }; }
        const tour: any = await Tournament.findById(params.tournamentId).select("_id").lean();
        if (!tour) { set.status = 404; return { message: "Tournament not found" }; }
        const draw: any = (await TournamentDraw.findOne({ tournament: tour._id })) || new TournamentDraw({ tournament: tour._id, slots: Array(16).fill(null) });
        const key = buildObjectKey(ext, "draws");
        try {
            const url = await uploadToR2(key, buf, file.type);
            const old = draw.file?.key;
            draw.file = { url, key, type: file.type, name: file.name.slice(0, 120) };
            await draw.save();
            if (old) deleteFromR2(old).catch(err => console.error("Old draw file not removed:", err));
            return { message: "Draw file uploaded.", file: publicFile(draw.file) };
        } catch (err) {
            console.error("Draw file upload failed:", err);
            set.status = 502;
            return { message: "Upload failed. Try again." };
        }
    })
    .delete("/:tournamentId/file", async ({ params, set }) => {
        const draw: any = mongoose.isValidObjectId(params.tournamentId) ? await TournamentDraw.findOne({ tournament: params.tournamentId }) : null;
        if (!draw?.file?.key) { set.status = 404; return { message: "There's no draw file to remove." }; }
        const key = draw.file.key;
        draw.file = null;
        await draw.save();
        deleteFromR2(key).catch(err => console.error("Draw file not removed from storage:", err));
        return { message: "Draw file removed." };
    });

/* ---------------- Public: the full draw, for the shareable link ---------------- */
const drawPublic = new Elysia({ prefix: "/draws" })
    .get("/:tournamentId/file", async ({ params, set }) => {
        const draw: any = mongoose.isValidObjectId(params.tournamentId) ? await TournamentDraw.findOne({ tournament: params.tournamentId, released: true }).lean() : null;
        if (!draw?.file?.url) { set.status = 404; return { message: "No draw file" }; }
        const res = await fetch(draw.file.url);
        if (!res.ok) { set.status = 502; return { message: "Couldn't load the draw file" }; }
        return new Response(await res.arrayBuffer(), { headers: {
            "content-type": draw.file.type,
            "content-disposition": `inline; filename="${String(draw.file.name || "draw").replace(/[^\w. -]/g, "")}"`,
            "cache-control": "public, max-age=300",
        } });
    })
    .get("/released", async () => {
        const draws = await TournamentDraw.find({ released: true }).select("tournament").lean();
        return { tournaments: draws.map(d => String(d.tournament)) };
    })
    .get("/:tournamentId", async ({ params, set }) => {
        if (!mongoose.isValidObjectId(params.tournamentId)) { set.status = 400; return { message: "Invalid tournament" }; }
        const draw: any = await TournamentDraw.findOne({ tournament: params.tournamentId, released: true }).lean();
        if (!draw) { set.status = 404; return { message: "The draw for this tournament hasn't been released yet." }; }
        const tour: any = await Tournament.findById(draw.tournament).select("name date location category tournamentImgURL").lean();
        const slotIds = ids(draw.slots);
        const users = await User.find({ _id: { $in: slotIds.filter(Boolean) } }).select("fullName username level").lean();
        const byId = new Map(users.map(u => [String(u._id), u]));
        // Every recorded match in this tournament, so the bracket can carry results forward.
        const played = await CustomMatch.find({ tournament: draw.tournament }).select("status round participants scheduledAt venue").lean();
        return {
            tournament: { id: String(tour?._id || draw.tournament), name: tour?.name || "ATP tournament", date: tour?.date, location: tour?.location || "", category: tour?.category || "" },
            size: draw.size,
            firstRound: firstRoundName(draw.size),
            file: publicFile(draw.file),
            slots: slotIds.map(id => (id && byId.has(id) ? { id, name: name(byId.get(id)), level: (byId.get(id) as any)?.level || "" } : null)),
            matches: played.map((m: any) => ({
                status: m.status, round: m.round || "", scheduledAt: m.scheduledAt || null, venue: m.venue || "",
                players: (m.participants || []).map((p: any) => ({ id: String(p.userId), winner: !!p.winner, score: p.score ?? null })),
            })),
        };
    });

/* ---------------- Player: who am I drawn against ---------------- */
const drawMe = new Elysia({ prefix: "/draws" })
    .use(isUser_Authenticated)
    // Released draws I'm in, and whether I've already revealed my opponent (then I go straight to the full draw).
    .get("/mine", async ({ user }) => {
        const draws: any[] = await TournamentDraw.find({ released: true, slots: user._id }).select("tournament revealedBy").lean();
        return { draws: draws.map(d => ({ tournament: String(d.tournament), revealed: (d.revealedBy || []).some((id: any) => String(id) === String(user._id)) })) };
    })
    .post("/:tournamentId/me/revealed", async ({ params, user, set }) => {
        if (!mongoose.isValidObjectId(params.tournamentId)) { set.status = 400; return { message: "Invalid tournament" }; }
        await TournamentDraw.updateOne({ tournament: params.tournamentId, released: true, slots: user._id }, { $addToSet: { revealedBy: user._id } });
        return { revealed: true };
    })
    .get("/:tournamentId/me", async ({ params, user, set }) => {
        if (!mongoose.isValidObjectId(params.tournamentId)) { set.status = 400; return { message: "Invalid tournament" }; }
        const registered = !!(await Match.exists({ tournament: params.tournamentId, user: user._id }));
        const draw: any = await TournamentDraw.findOne({ tournament: params.tournamentId, released: true }).lean();
        if (!draw) return { released: false, registered };
        const slotIds = ids(draw.slots);
        const line = slotIds.indexOf(String(user._id));
        if (line < 0) return { released: true, registered, inDraw: false };
        const pair = Math.floor(line / 2);
        const opponentId = slotIds[line % 2 === 0 ? line + 1 : line - 1];
        const opponent: any = opponentId ? await User.findById(opponentId).select("fullName username level").lean() : null;
        const fixture: any = draw.firstRoundMatches?.[pair] ? await CustomMatch.findById(draw.firstRoundMatches[pair]).select("scheduledAt venue").lean() : null;
        return {
            released: true, registered, inDraw: true,
            revealed: (draw.revealedBy || []).some((id: any) => String(id) === String(user._id)),
            line: line + 1, match: pair + 1, round: firstRoundName(draw.size),
            opponent: opponent ? { name: name(opponent), level: opponent.level || "" } : null, // null = a bye
            scheduledAt: fixture?.scheduledAt || null, venue: fixture?.venue || "",
        };
    });

const drawPlugin = new Elysia().use(drawAdmin).use(drawPublic).use(drawMe);
export default drawPlugin;
