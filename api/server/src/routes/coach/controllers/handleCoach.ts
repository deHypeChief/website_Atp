import Elysia from "elysia";
import Coach from "../model";
import { PRIVATE_FIELDS } from "../fields";

const handleCoach = new Elysia()
    .get("/getCoach/:id", async ({ set, params: { id } }) => {
        try {
            // Public profile: no email or phone, and a hidden coach isn't shown.
            const coach = /^[a-f0-9]{24}$/i.test(id) ? await Coach.findOne({ _id: id, active: { $ne: false } }).select(PRIVATE_FIELDS).lean() : null;
            if (!coach) { set.status = 404; return { message: "Coach not found" }; }

            set.status = 200
            return {
                message: "Coach found",
                coach
            }

        } catch (err) {
            set.status = 500;
            console.log(err);
            return {
                message: "Error getting coach data"
            };
        }
    })
    .get("/getCoaches/:level", async ({ set, params: { level } }) => {
        try {
            // Fetch coaches based on the level; if level is "all", skip the level filter
            // Public list: visible coaches only, in the admin's order, without email or phone.
            const filter: Record<string, unknown> = { active: { $ne: false } };
            if (level !== "all") filter.level = level;
            const coaches = await Coach.find(filter).select(PRIVATE_FIELDS).sort({ order: 1, coachName: 1 }).lean();
    
            set.status = 200;
            return {
                message: `Coaches found${level !== "all" ? ` with ${level} level` : ""}`,
                coaches
            };
        } catch (error) {
            set.status = 500;
            console.error("Error fetching coaches:", error);
            return {
                message: "Error retrieving coaches"
            };
        }
    })

export default handleCoach