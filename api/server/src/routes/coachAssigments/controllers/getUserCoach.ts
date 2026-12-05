import Elysia from "elysia";
import { isUser_Authenticated } from "../../../middleware/isUserAuth";
import CoachAssignment from "../model";

const getUserCoach = new Elysia()
    .use(isUser_Authenticated)
    .get("/assigncoach/getUserCoach", async ({ set, user }) => {
        try {
            // The newest assignment wins: renewals and coach changes update or add records.
            const coachInfo = await CoachAssignment.findOne({
                playerId: user._id
            }).sort({ updatedAt: -1, _id: -1 }).populate({
                path: "coachId",
                populate: {
                    path: "comment.userID",
                    select: "fullName email"
                }
            })

            if (!coachInfo) {
                set.status = 200;
                return {
                    message: "No coach assigned yet",
                    coachInfo: null
                };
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