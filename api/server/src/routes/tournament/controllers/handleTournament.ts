import Elysia from "elysia";
import mongoose from "mongoose";
import { isAdmin_Authenticated } from "../../../middleware/isAdminAuth";
import Tournament from "../model";
import Match from "../../match/model";
import MatchCentre from "../../matchCentre/model";

/** A tournament counts as finished once the day after its date has started. */
function hasTakenPlace(date: Date | undefined): boolean {
    if (!date) return false;
    const day = new Date(date);
    day.setHours(0, 0, 0, 0);
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    return day < startOfToday;
}

/**
 * Removes the tournament, its player registrations and its match centre draw.
 * Uses a transaction where the database supports one (MongoDB Atlas and other
 * replica sets), so a failure halfway leaves everything as it was.
 */
async function deleteTournamentWithEntries(id: string) {
    const removeAll = async (session?: mongoose.ClientSession) => {
        await Match.deleteMany({ tournament: id }, { session });
        await MatchCentre.deleteOne({ tournament: id }, { session });
        await Tournament.findByIdAndDelete(id, { session });
    };

    const session = await mongoose.startSession();
    try {
        await session.withTransaction(() => removeAll(session));
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        // A standalone MongoDB server cannot run transactions.
        if (/replica set|Transaction numbers|transactions are not supported/i.test(message)) {
            await removeAll();
        } else {
            throw err;
        }
    } finally {
        await session.endSession();
    }
}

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
    // Members-first registration: open it to everyone now, or set when it opens (null = open).
    .patch("/tournaments/:id/registration", async ({ set, params: { id }, body }) => {
        const b = (body || {}) as { openNow?: boolean, publicRegistrationAt?: string | null };
        const when = b.openNow || !b.publicRegistrationAt ? null : new Date(b.publicRegistrationAt);
        if (when && isNaN(when.getTime())) { set.status = 400; return { message: "That date could not be read." }; }
        const tour = await Tournament.findByIdAndUpdate(id, { $set: { publicRegistrationAt: when } }, { new: true }).catch(() => null);
        if (!tour) { set.status = 404; return { message: "Tournament not found" }; }
        return { message: when ? "Members-only registration updated." : "Registration is now open to everyone.", tour };
    })
    // Deletes a tournament. In this app every paid entry is stored as a Match,
    // so a tournament with entries holds players' tickets and results:
    // - without entries it is deleted straight away;
    // - with entries, ?force=true deletes it together with them, but only once
    //   the tournament date has passed, so paid tickets for an upcoming event
    //   can never be wiped.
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
        const registrations = await Match.countDocuments({ tournament: id });
        const finished = hasTakenPlace(tour.date);
        const plural = registrations === 1 ? "" : "s";

        if (registrations > 0 && !finished) {
            set.status = 409;
            return {
                code: "TOURNAMENT_UPCOMING_WITH_ENTRIES",
                registrations,
                canForce: false,
                message: `"${tour.name}" hasn't taken place yet and ${registrations} player${plural} have paid to enter, so it can't be deleted. Refund and remove those entries first, or wait until after the tournament date.`
            };
        }

        if (registrations > 0 && !force) {
            set.status = 409;
            return {
                code: "TOURNAMENT_HAS_ENTRIES",
                registrations,
                canForce: true,
                message: `"${tour.name}" has ${registrations} player registration${plural} (their tickets and results). Deleting it removes them permanently.`
            };
        }

        try {
            await deleteTournamentWithEntries(id);
        } catch (err) {
            console.error(`Deleting tournament ${id} failed:`, err);
            set.status = 500;
            return { message: "The tournament could not be deleted. Nothing was removed. Please try again." };
        }

        set.status = 200;
        return {
            message: registrations > 0
                ? `The tournament and its ${registrations} player registration${plural} have been deleted`
                : "The tournament has been deleted successfully"
        };
    })

export default handleTour
