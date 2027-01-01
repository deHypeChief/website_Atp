import Elysia from "elysia";
import { isUser_Authenticated } from "../../../middleware/isUserAuth";
import Coach from "../model";
import CoachAssignment from "../../coachAssigments/model";

const commentCoach = new Elysia()
    .use(isUser_Authenticated)
    .post("/user/comment", async ({ set, body, user }) => {
        const { comment, rating, coachId } = body as { comment?: string; rating?: number; coachId?: string };

        try {
            const targetCoachId = coachId;
            const rate = Math.round(Number(rating));
            const text = String(comment || "").trim().slice(0, 1000);
            if (!targetCoachId || !(rate >= 1 && rate <= 5) || !text) {
                set.status = 400;
                return { message: "Pick a rating from 1 to 5 and write a few words." };
            }

            const coach = await Coach.findById(targetCoachId);
            if (!coach) {
                set.status = 404;
                return { message: "Coach not found" };
            }

            // Only the coach's own players can review them, once each: a new review replaces the old one.
            const isMyCoach = await CoachAssignment.exists({ playerId: user._id, coachId: coach._id, status: "Assigned" });
            if (!isMyCoach) {
                set.status = 403;
                return { message: "You can review your own coach once you're training with them." };
            }
            const existing = coach.comment.find((c: any) => String(c.userID) === String(user._id));
            if (existing) { existing.comment = text; existing.rating = rate; }
            else coach.comment.push({ userID: user._id, comment: text, rating: rate } as any);

            // Calculate the new average rating
            const totalRatings = coach.comment.length;
            const sumRatings = coach.comment.reduce((acc, curr) => acc + curr.rating, 0);
            coach.avgRate = sumRatings / totalRatings;

            // Save the updated coach document
            await coach.save();

            set.status = 201;
            return {
                message: "Thanks. Your review is posted."
            };

        } catch (err) {
            set.status = 500;
            console.log(err);
            return {
                message: "Error adding comment"
            };
        }
    });

export default commentCoach;
