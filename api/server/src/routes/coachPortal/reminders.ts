import { TrainingClass } from "./models";
import Notify from "../notifications/model";
import { lagosTime } from "./portal";

/** Tells the players on each class starting in the next 24 hours. Each class is reminded once. */
export async function sendClassReminders(now = new Date()) {
    const due: any[] = await TrainingClass.find({
        status: "scheduled", remindedAt: null,
        startsAt: { $gt: now, $lte: new Date(now.getTime() + 24 * 36e5) },
    }).populate("coach", "coachName").lean();
    for (const c of due) {
        const players = (c.players || []).map(String);
        if (players.length) {
            await Notify.insertMany(players.map((id: string) => ({
                userID: id, title: `Class reminder: ${c.title}`,
                message: `${c.title} with ${c.coach?.coachName?.trim() || "your coach"} is ${lagosTime(c.startsAt)}${c.venue ? ` at ${c.venue}` : ""}. See you on court!`,
                type: "info", category: "training", link: "/u/coach",
            }))).catch(() => {});
        }
        await TrainingClass.updateOne({ _id: c._id }, { $set: { remindedAt: now } });
    }
    return due.length;
}
