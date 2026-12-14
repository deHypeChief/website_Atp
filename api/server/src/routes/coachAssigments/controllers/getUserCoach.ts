import Elysia from "elysia";
import { isUser_Authenticated } from "../../../middleware/isUserAuth";
import CoachAssignment from "../model";
import { PLAYER_VIEW_FIELDS } from "../../coach/fields";

const getUserCoach = new Elysia()
    .use(isUser_Authenticated)
    .get("/assigncoach/getUserCoach", async ({ set, user }) => {
        try {
            const coachInfo = await CoachAssignment.findOne({
                playerId: user._id
            }).sort({ updatedAt: -1 }).populate({
                path: "coachId",
                select: PLAYER_VIEW_FIELDS,
                populate: {
                    path: "comment.userID",
                    select: "fullName"
                }
            })

            // No coach yet is a normal state, not an error: the page shows how to get one.
            if (!coachInfo) {
                return { message: "No coach yet", coachInfo: null };
            }

            set.status = 200;
            return {
                message: "User Coach fetched successfully",
                coachInfo
            };
        } catch (err) {
            set.status = 500;
            console.log(err)
            return { message: "Error while fetching user coach", error: err };
        }
    })

export default getUserCoach