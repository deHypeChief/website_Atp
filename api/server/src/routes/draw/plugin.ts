import Elysia, { t } from "elysia";
import mongoose from "mongoose";
import { isAdmin_Authenticated } from "../../middleware/isAdminAuth";
import { isUser_Authenticated } from "../../middleware/isUserAuth";
import TournamentDraw, { drawPostedNotice, firstRoundName } from "./model";
import Tournament from "../tournament/model";
import Match from "../match/model";
import User from "../user/model";
import Notify from "../notifications/model";
import { CustomMatch } from "../customMatch/model";
import drawResults, { finalOf } from "./results";
import { drawClose, drawPast } from "./close";

const name = (u: any) => (u?.fullName || "").trim() || u?.username || "ATP player";
const ids = (slots: Array<unknown>) => slots.map(s => (s ? String(s) : null));

/** Each placed player's first-round opponent ("" for a bye). */
function opponents(slots: Array<string | null>) {
    const m = new Map<string, string>();
    slots.forEach((id, i) => { if (id) m.set(id, slots[i % 2 === 0 ? i + 1 : i - 1] || ""); });
    return m;
}

/** Players with a paid entry for this tournament: the only people who can be placed in its draw. */
async function entrants(tournamentId: mongoose.Types.ObjectId | string) {
    const userIds = await Match.distinct("user", { tournament: tournamentId });
    const users = await User.find({ _id: { $in: userIds } }).select("fullName username level").lean();
    return users.map(u => ({ _id: String(u._id), name: name(u), username: (u as any).username || "", level: (u as any).level || "" })).sort((a, b) => a.name.localeCompare(b.name));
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
        const tour: any = await Tournament.findById(params.tournamentId).select("name date location closedAt").lean();
        if (!tour) { set.status = 404; return { message: "Tournament not found" }; }
        const draw: any = await TournamentDraw.findOne({ tournament: tour._id }).lean();
        return {
            tournament: { id: String(tour._id), name: tour.name, date: tour.date, location: tour.location, closedAt: tour.closedAt || null },
            final: draw?.released ? await finalOf(String(tour._id)) : null,
            entrants: await entrants(tour._id),
            draw: draw ? { size: draw.size, slots: ids(draw.slots), released: draw.released, releasedAt: draw.releasedAt, revealed: (draw.revealedBy || []).length } : null,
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
        const before = opponents(ids(draw.slots || []));
        draw.size = size;
        draw.slots = slots.map(s => (s ? new mongoose.Types.ObjectId(s) : null));
        // Editing a draw players can already see: anyone whose first-round opponent changed (or who
        // was moved off the draw) is told, and can reveal their new opponent.
        let changed: string[] = [], removed: string[] = [];
        if (draw.released) {
            const after = opponents(ids(draw.slots));
            changed = [...after.keys()].filter(id => !before.has(id) || before.get(id) !== after.get(id));
            removed = [...before.keys()].filter(id => !after.has(id));
            const reset = new Set([...changed, ...removed]);
            draw.revealedBy = (draw.revealedBy || []).filter((id: any) => !reset.has(String(id)));
            await syncFirstRound(draw);
        }
        await draw.save();
        if (changed.length || removed.length) {
            const t2: any = await Tournament.findById(tour._id).select("name").lean();
            const tn = t2?.name || "the tournament";
            await Notify.insertMany([
                ...changed.map(userID => ({ userID, type: "info", category: "tournament", title: "Your draw has changed 🎾", message: `The draw for ${tn} has been updated and your first-round match has changed. Go to Tournaments to reveal your opponent.` })),
                ...removed.map(userID => ({ userID, type: "alert", category: "tournament", title: "Draw updated", message: `The draw for ${tn} has been updated and you're not on it at the moment. Contact the ATP team if you think this is a mistake.` })),
            ]);
        }
        const told = changed.length + removed.length;
        return {
            message: !draw.released ? "Draw saved. Players can't see it until you release it."
                : told ? `Draw saved. ${told} player${told === 1 ? " whose match changed was" : "s whose matches changed were"} notified.`
                : "Draw saved. No one's first-round match changed.",
            draw: { size: draw.size, slots: ids(draw.slots), released: draw.released },
        };
    }, { body: t.Object({ size: t.Number(), slots: t.Array(t.Union([t.String(), t.Null()])) }) })
    .post("/:tournamentId/release", async ({ params, body, set }) => {
        if (!mongoose.isValidObjectId(params.tournamentId)) { set.status = 400; return { message: "Invalid tournament" }; }
        const draw: any = await TournamentDraw.findOne({ tournament: params.tournamentId });
        if (!draw) { set.status = 404; return { message: "Save the draw first." }; }
        const filled = ids(draw.slots).filter(Boolean).length;
        if (body.released && filled < 2) { set.status = 400; return { message: "Put at least two players in the draw before releasing it." }; }
        draw.released = body.released;
        draw.releasedAt = body.released ? (draw.releasedAt || new Date()) : null;
        if (body.released) await syncFirstRound(draw);
        // Every registered player for the tournament is told once, the first time it's posted
        // (not again if it's hidden and released again). Players who register later are told
        // when their ticket is issued.
        const notify = body.released && !draw.notifiedAt;
        if (notify) draw.notifiedAt = new Date();
        await draw.save();
        let told = 0;
        if (notify) {
            const tour: any = await Tournament.findById(draw.tournament).select("name").lean();
            const registered = (await Match.distinct("user", { tournament: draw.tournament })).map(String);
            const everyone = [...new Set([...registered, ...(ids(draw.slots).filter(Boolean) as string[])])];
            if (everyone.length) await Notify.insertMany(everyone.map(id => drawPostedNotice(id, tour?.name)));
            told = everyone.length;
        }
        return { message: !body.released ? "Draw hidden from players again." : notify ? `Draw released. ${told} registered player${told === 1 ? " was" : "s were"} notified and can now reveal their opponent.` : "Draw released again. Players were already notified, so no new notification was sent." };
    }, { body: t.Object({ released: t.Boolean() }) });

/* ---------------- Public: the full draw, for the shareable link ---------------- */
const drawPublic = new Elysia({ prefix: "/draws" })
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
        const users = await User.find({ _id: { $in: slotIds.filter(Boolean) } }).select("fullName username").lean();
        const byId = new Map(users.map(u => [String(u._id), u]));
        // Every recorded match in this tournament, so the bracket can carry results forward.
        const played = await CustomMatch.find({ tournament: draw.tournament }).select("status round walkover participants scheduledAt venue").lean();
        return {
            tournament: { id: String(tour?._id || draw.tournament), name: tour?.name || "ATP tournament", date: tour?.date, location: tour?.location || "", category: tour?.category || "" },
            size: draw.size,
            firstRound: firstRoundName(draw.size),
            slots: slotIds.map(id => (id && byId.has(id) ? { id, name: name(byId.get(id)) } : null)),
            matches: played.map((m: any) => ({
                status: m.status, round: m.round || "", walkover: !!m.walkover, scheduledAt: m.scheduledAt || null, venue: m.venue || "",
                players: (m.participants || []).map((p: any) => ({ id: String(p.userId), winner: !!p.winner, score: p.score ?? null, sets: p.sets?.length ? p.sets : null })),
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
        const opponent: any = opponentId ? await User.findById(opponentId).select("fullName username").lean() : null;
        const fixture: any = draw.firstRoundMatches?.[pair] ? await CustomMatch.findById(draw.firstRoundMatches[pair]).select("scheduledAt venue").lean() : null;
        return {
            released: true, registered, inDraw: true,
            revealed: (draw.revealedBy || []).some((id: any) => String(id) === String(user._id)),
            line: line + 1, match: pair + 1, round: firstRoundName(draw.size),
            opponent: opponent ? { name: name(opponent) } : null, // just the name; null = a bye
            scheduledAt: fixture?.scheduledAt || null, venue: fixture?.venue || "",
        };
    });

const drawPlugin = new Elysia().use(drawAdmin).use(drawResults).use(drawClose).use(drawPast).use(drawPublic).use(drawMe);
export default drawPlugin;
