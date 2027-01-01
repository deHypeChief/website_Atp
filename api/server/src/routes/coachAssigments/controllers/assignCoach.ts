import Elysia from "elysia";
import CoachAssignment from "../model";
import User from "../../user/model";
import Coach from "../../coach/model";
import { isAdmin_Authenticated } from "../../../middleware/isAdminAuth";
import Notify from "../../notifications/model";
import { atpEmail, esc, sendAtpMail } from "../../../middleware/sendMail";

/** Tells a player who their coach is, in the app and by email. */
async function tellPlayerTheirCoach(player: any, coach: any, changed: boolean) {
    const name = coach.coachName.trim();
    const message = changed
        ? `Your coach is now ${name}. Open My coach to see their profile, your class times and your progress.`
        : `${name} is your coach. Open My coach to see their profile, your class times and your progress.`;
    await Notify.create({ userID: player._id, title: changed ? "Your coach has changed" : "Your coach is assigned", message, type: "success", category: "training", link: "/u/coach" }).catch(() => {});
    if (player.email) {
        sendAtpMail(player.email, changed ? "Your ATP coach has changed" : "Your ATP coach is assigned", atpEmail({
            title: changed ? "Meet your new coach" : "Meet your coach",
            content: `<p>Hi ${esc(String(player.fullName || player.username || "there").split(" ")[0])},</p><p>${esc(message)}</p><p><a href="${process.env.ACTIVE_ORIGIN || "https://atpinternational.org"}/u/coach">Open My coach</a></p>`,
        })).catch(() => {});
    }
}

const assignCaoch = new Elysia()
    .use(isAdmin_Authenticated)
    .get("/assigncoach/listAssignments", async ({ set }) => {
        try {
            // Fetching all assignments from the database
            const assignments = await CoachAssignment.find({})
                .populate({
                    path: "coachId",
                    select: "coachName level imageUrl",
                })
                .populate({
                    path: "playerId",
                    select: "fullName username email phoneNumber picture level"
                });

            // Returning the assignments to the client
            set.status = 200;
            return {
                message: "Assignments fetched successfully",
                assignments
            };
        } catch (err) {
            set.status = 500;
            console.log(err)
            return { message: "Error while fetching assignments" };
        }
    })
    .get("/assigncoach/:playerId/:coachId", async ({ set, params: { coachId, playerId } }) => {
        try {
            const player = await User.findById(playerId)
            if (!player) {
                set.status = 400;
                return { message: "Invalid Player" };
            }

            const coach = await Coach.findById(coachId)
            if (!coach) {
                set.status = 400;
                return { message: "Invalid Coach" };
            }


            // The player's assignment record: the pending one made at checkout, an existing one,
            // or a new one for a player in training who never got a record.
            const existingAssignment: any = await CoachAssignment.findOne({ playerId }).sort({ status: -1, updatedAt: -1 })
                || new CoachAssignment({ playerId, status: "Pending" });
            const changed = existingAssignment.status === "Assigned" && String(existingAssignment.coachId) !== String(coach._id);
            existingAssignment.coachId = coachId as unknown as typeof existingAssignment.coachId;
            existingAssignment.status = "Assigned";
            await existingAssignment.save();
            await tellPlayerTheirCoach(player, coach, changed);

            // Returning the updated assignment to the client
            set.status = 200;
            return {
                message: "Coach assigned to player successfully",
                assignment: existingAssignment
            };
        } catch (err) {
            set.status = 500;
            console.error(err)
            return { message: "Error while linking coach to player" };
        }
    })
    .get("/assigncoach/update/:playerId/:coachId", async ({ set, params: { coachId, playerId } }) => {
        try {
            // look for existing assignment for registered player
            const existingAssignment = await CoachAssignment.findOne({ playerId, status: "Assigned" });

            if (!existingAssignment) {
                set.status = 400;
                return { message: "No assigned coach found for this player" };
            }

            const coach = await Coach.findById(coachId);
            if (!coach) {
                set.status = 400;
                return { message: "Invalid Coach" };
            }
            const changed = String(existingAssignment.coachId) !== String(coach._id);
            existingAssignment.coachId = coachId as unknown as typeof existingAssignment.coachId;
            await existingAssignment.save();
            const player = await User.findById(playerId).select("fullName username email");
            if (player && changed) await tellPlayerTheirCoach(player, coach, true);

            // Returning the updated assignment to the client
            set.status = 200;
            return {
                message: "Coach updated successfully",
                assignment: existingAssignment
            };
        } catch (err) {
            set.status = 500;
            console.log(err)
            return { message: "Error while updating coach" };
        }
    })


export default assignCaoch