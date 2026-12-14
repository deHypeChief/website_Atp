import Elysia from "elysia";
import { isUser_Authenticated } from "../../middleware/isUserAuth";
import CoachAssignment from "../coachAssigments/model";
import { Assessment, CoachMessage, SKILLS, TrainingClass } from "./models";
import { membershipOf } from "../../lib/memberPerks";
import Coach from "../coach/model";

/**
 * A player's training: their class times (set by their coach), their register, and the coach's
 * progress reports. Every player sees their latest report; the full history and trend are a
 * Premium perk.
 */
const playerTraining = new Elysia({ prefix: "/training" })
    .use(isUser_Authenticated)
    .get("/me", async ({ user }) => {
        const assignment: any = await CoachAssignment.findOne({ playerId: user._id }).sort({ updatedAt: -1 }).select("status coachId").lean();
        const { premium } = await membershipOf(user._id);
        const now = Date.now();
        const [upcoming, recent, assessments, done, attended, coach, messages] = await Promise.all([
            TrainingClass.find({ players: user._id, startsAt: { $gte: new Date(now - 3 * 36e5) }, status: { $ne: "done" } }).sort({ startsAt: 1 }).limit(12)
                .select("title startsAt minutes venue notes status coach").populate("coach", "coachName").lean(),
            TrainingClass.find({ players: user._id, status: "done" }).sort({ startsAt: -1 }).limit(12).select("title startsAt venue attended").lean(),
            Assessment.find({ player: user._id }).sort({ date: -1 }).populate("coach", "coachName imageUrl").lean(),
            TrainingClass.countDocuments({ players: user._id, status: "done" }),
            TrainingClass.countDocuments({ players: user._id, status: "done", attended: user._id }),
            assignment?.coachId ? Coach.findById(assignment.coachId).select("comment").lean() : null,
            CoachMessage.find({ players: user._id }).sort({ createdAt: -1 }).limit(6).select("title message createdAt coach").populate("coach", "coachName imageUrl").lean(),
        ]);
        const me = String(user._id);
        const mine: any = (coach as any)?.comment?.find((c: any) => String(c.userID) === me);
        const myReview = mine ? { rating: mine.rating, comment: mine.comment } : null;
        return {
            assignment: assignment ? { status: assignment.status, coachId: assignment.coachId } : null,
            premium,
            skills: SKILLS,
            upcoming,
            recent: recent.map((c: any) => ({ _id: c._id, title: c.title, startsAt: c.startsAt, venue: c.venue, attended: c.attended.some((a: any) => String(a) === me) })),
            attendance: { done, attended },
            assessments: premium ? assessments : assessments.slice(0, 1),
            totalAssessments: assessments.length,
            historyLocked: !premium && assessments.length > 1,
            myReview,
            messages,
        };
    });

export default playerTraining;
