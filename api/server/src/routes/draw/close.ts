// Closing a tournament once the final is played: it leaves the match centre and the score strip,
// joins the past tournaments (its draw stays public), and its champion and finalist go into the
// championship archive, ready for the admin to add their photos.
import Elysia from "elysia";
import mongoose from "mongoose";
import { isAdmin_Authenticated } from "../../middleware/isAdminAuth";
import Tournament from "../tournament/model";
import TournamentDraw from "./model";
import MatchCentre from "../matchCentre/model";
import Honour from "../honours/model";
import { finalOf } from "./results";
import { startOfTomorrowLagos } from "../../lib/tournamentDay";

const division = (category?: string) => {
    const c = (category || "").trim();
    return c ? c.charAt(0).toUpperCase() + c.slice(1) : "Open";
};

export const drawClose = new Elysia({ prefix: "/draws/admin" })
    .use(isAdmin_Authenticated)
    .post("/:tournamentId/close", async ({ params, set }) => {
        if (!mongoose.isValidObjectId(params.tournamentId)) { set.status = 400; return { message: "Invalid tournament" }; }
        const tour: any = await Tournament.findById(params.tournamentId);
        if (!tour) { set.status = 404; return { message: "Tournament not found" }; }
        const draw: any = await TournamentDraw.findOne({ tournament: tour._id }).select("released").lean();
        if (!draw?.released) { set.status = 400; return { message: "Release the draw before closing the tournament." }; }
        const final = await finalOf(params.tournamentId);
        if (!final) { set.status = 400; return { message: "Record the final's result first: the champion and finalist come from it." }; }

        tour.closedAt = tour.closedAt || new Date();
        await tour.save();
        await MatchCentre.updateOne({ tournament: tour._id }, { $set: { published: false, status: "completed" } });

        // The archive card. Names come from the final; photos the admin adds later are kept on a re-close.
        const honour: any = (await Honour.findOne({ tournament: tour._id })) || new Honour({
            tournament: tour._id,
            year: String(new Date(tour.date).getFullYear()),
            edition: tour.name,
            division: division(tour.category),
        });
        for (const role of ["champion", "finalist"] as const) {
            const who = final[role];
            const keepPhoto = String(honour[role]?.user || "") === who.id ? honour[role]?.photo : null;
            honour[role] = { user: who.id, name: who.name, photo: keepPhoto || null };
        }
        await honour.save();
        return {
            message: `${tour.name} is closed. Champion: ${final.champion.name}. Finalist: ${final.finalist.name}. Add their photos in Champions to show the card on the website.`,
            closedAt: tour.closedAt, honourId: String(honour._id),
        };
    })
    .post("/:tournamentId/reopen", async ({ params, set }) => {
        if (!mongoose.isValidObjectId(params.tournamentId)) { set.status = 400; return { message: "Invalid tournament" }; }
        const tour: any = await Tournament.findById(params.tournamentId);
        if (!tour) { set.status = 404; return { message: "Tournament not found" }; }
        tour.closedAt = null;
        await tour.save();
        return { message: `${tour.name} is open again. Its champion card stays in Champions.` };
    });

/**
 * Past tournaments for the public Tournaments page, each with a draw anyone can open: closed ones,
 * and ones whose day has come but that aren't closed yet (results still coming in), so a tournament
 * never drops off the page between its day and its closing.
 */
export const drawPast = new Elysia({ prefix: "/draws" })
    .get("/past", async () => {
        const tours: any[] = await Tournament.find({ $or: [{ closedAt: { $ne: null } }, { date: { $lt: startOfTomorrowLagos() } }] })
            .select("name category location date closedAt").sort({ date: -1 }).lean();
        if (!tours.length) return { tournaments: [] };
        const released = new Set((await TournamentDraw.find({ tournament: { $in: tours.map(t => t._id) }, released: true }).select("tournament").lean()).map((d: any) => String(d.tournament)));
        const honours = new Map((await Honour.find({ tournament: { $in: tours.map(t => t._id) } }).select("tournament champion.name finalist.name").lean()).map((h: any) => [String(h.tournament), h]));
        return {
            tournaments: tours.filter(t => released.has(String(t._id))).map(t => ({
                id: String(t._id), name: t.name, category: t.category, location: t.location, date: t.date,
                closed: Boolean(t.closedAt),
                champion: honours.get(String(t._id))?.champion?.name || null,
                finalist: honours.get(String(t._id))?.finalist?.name || null,
            })),
        };
    });
