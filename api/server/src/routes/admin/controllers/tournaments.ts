import Elysia from "elysia";
import mongoose from "mongoose";
import { isAdmin_Authenticated } from "../../../middleware/isAdminAuth";
import Tournament from "../../tournament/model";
import Match from "../../match/model";
import { CustomMatch } from "../../customMatch/model";
import Draw from "../../draw/model";
import MatchCentreDraw from "../../matchCentre/model";

/**
 * Tournaments section: every tournament with where it stands, for the list and the
 * workspace header. Stage: upcoming → underway (draw released or date reached) → closed.
 * Mounted under /admin.
 */
async function summaries(filter: Record<string, unknown> = {}) {
    const tours: any[] = await Tournament.find(filter).sort({ date: -1 }).lean();
    const ids = tours.map(t => t._id);
    const [regs, checked, results, draws, live] = await Promise.all([
        Match.aggregate([{ $match: { tournament: { $in: ids } } }, { $group: { _id: "$tournament", n: { $sum: 1 } } }]),
        Match.aggregate([{ $match: { tournament: { $in: ids }, tourCheck: true } }, { $group: { _id: "$tournament", n: { $sum: 1 } } }]),
        CustomMatch.aggregate([{ $match: { tournament: { $in: ids } } }, { $group: { _id: "$tournament", total: { $sum: 1 }, done: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } } } }]),
        Draw.find({ tournament: { $in: ids } }, { tournament: 1, released: 1, size: 1 }).lean(),
        MatchCentreDraw.find({ tournament: { $in: ids } }, { tournament: 1, published: 1, status: 1 }).lean(),
    ]);
    const by = (rows: any[], key = "_id") => new Map(rows.map(r => [String(r[key]), r]));
    const R = by(regs), C = by(checked), M = by(results), D = by(draws, "tournament"), L = by(live, "tournament");
    const now = Date.now();
    return tours.map(t => {
        const id = String(t._id), draw: any = D.get(id), desk: any = L.get(id);
        const stage = t.closedAt ? "closed" : (draw?.released || new Date(t.date).getTime() <= now) ? "underway" : "upcoming";
        return {
            _id: id, name: t.name, category: t.category, location: t.location, date: t.date, time: t.time,
            price: t.price, image: t.tournamentImgURL, closedAt: t.closedAt || null,
            membersOnlyUntil: t.publicRegistrationAt && new Date(t.publicRegistrationAt).getTime() > now ? t.publicRegistrationAt : null,
            stage,
            registered: R.get(id)?.n || 0,
            checkedIn: C.get(id)?.n || 0,
            matches: M.get(id)?.total || 0,
            results: M.get(id)?.done || 0,
            draw: draw ? { size: draw.size, released: !!draw.released } : null,
            liveScores: desk ? { published: !!desk.published, status: desk.status } : null,
        };
    });
}

const tournaments = new Elysia()
    .use(isAdmin_Authenticated)
    .get("/tournaments", async () => ({ tournaments: await summaries() }))
    .get("/tournaments/:id", async ({ params, set }) => {
        if (!mongoose.isValidObjectId(params.id)) { set.status = 400; return { message: "Invalid tournament" }; }
        const [t] = await summaries({ _id: new mongoose.Types.ObjectId(params.id) });
        if (!t) { set.status = 404; return { message: "Tournament not found" }; }
        return { tournament: t };
    });

export default tournaments;
