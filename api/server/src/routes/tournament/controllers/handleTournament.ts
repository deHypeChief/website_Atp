import Elysia from "elysia";
import mongoose from "mongoose";
import { isAdmin_Authenticated } from "../../../middleware/isAdminAuth";
import Tournament from "../model";
import Match from "../../match/model";
import MatchCentre from "../../matchCentre/model";

const handleTour = new Elysia({
    prefix: "/admin"
})
    .get("/getTournaments", async ({ set }) => {
        const tours = await Tournament.find();

        set.status = 200;
        return {
            message: "Tournament found",
            tours
        };
    })
    .use(isAdmin_Authenticated)
    // Deletes a tournament. One that already has matches is only deleted with
    // ?force=true, which also removes its matches and its match centre draw.
    .post("/delTournament/:id", async ({ set, params: { id }, query }) => {
        if (!mongoose.isValidObjectId(id)) {
            set.status = 400;
            return { message: "Invalid tournament ID" };
        }

        const tour = await Tournament.findById(id);
        if (!tour) {
            set.status = 404;
            return { message: "Tournament not found" };
        }

        const force = query?.force === "true";
        const matchCount = await Match.countDocuments({ tournament: id });

        if (matchCount > 0 && !force) {
            set.status = 409;
            return {
                code: "TOURNAMENT_IN_USE",
                matchCount,
                message: `This tournament has ${matchCount} match${matchCount === 1 ? "" : "es"} linked to it. Delete it together with its matches, or remove the matches first.`
            };
        }

        try {
            if (matchCount > 0) {
                await Match.deleteMany({ tournament: id });
            }
            await MatchCentre.deleteOne({ tournament: id });
            await Tournament.findByIdAndDelete(id);
        } catch (err) {
            console.error(`Deleting tournament ${id} failed:`, err);
            set.status = 500;
            return { message: "The tournament could not be deleted. Please try again." };
        }

        set.status = 200;
        return {
            message: matchCount > 0
                ? `The tournament and its ${matchCount} match${matchCount === 1 ? "" : "es"} have been deleted`
                : "The tournament has been deleted successfully"
        };
    })

export default handleTour
