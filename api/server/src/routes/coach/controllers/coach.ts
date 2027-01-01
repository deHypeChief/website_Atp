import Elysia from "elysia";
import mongoose from "mongoose";
import { isAdmin_Authenticated } from "../../../middleware/isAdminAuth";
import Coach from "../model";
import User from "../../user/model";
import { readCoachBody } from "../fields";

type CoachBody = { coachName?: string; email?: string; bioInfo?: string; imageUrl?: string; level?: string };

const createCoach = new Elysia()
    .use(isAdmin_Authenticated)
    .get("removeCoach/:id", async ({ set, params: { id } }) => {
        try {
            const coachId = id
            const usersWithCoach = await User.find({ assignedCoach: coachId });

            if (usersWithCoach.length > 0) {
                await User.updateMany({ assignedCoach: coachId }, { assignedCoach: "" });
            }

            await Coach.findByIdAndDelete(coachId);

            set.status = 200;
            return {
                message: "Coach and associated assignments have been removed"
            };

        } catch (err) {
            set.status = 500;
            console.log(err);
            return {
                message: "Error deleting coach"
            };
        }
    })
    .post("/updateCoach/:id", async ({ set, body, params: { id } }) => {
        try {
            const { coachName, email, bioInfo, imageUrl, level } = body as CoachBody;

            // Check if the coach exists
            const coach = await Coach.findById(id);
            if (!coach) {
                set.status = 404;
                return {
                    message: "Coach not found"
                };
            }

            // Update the coach's details
            coach.coachName = coachName || coach.coachName;
            coach.email = email || coach.email;
            coach.bioInfo = bioInfo || coach.bioInfo;
            coach.imageUrl = imageUrl || coach.imageUrl;
            coach.level = level || coach.level;

            await coach.save();

            set.status = 200;
            return {
                message: "Coach data updated successfully",
                data: coach
            };

        } catch (err) {
            set.status = 500;
            console.log(err);
            return {
                message: "Error while updating coach data"
            };
        }
    })
    .post("/createCoach", async ({ set, body }) => {
        const {
            coachName,
            email,
            bioInfo,
            imageUrl,
            level
        } = body as CoachBody;

        try {
            const findCoachEmail = await Coach.findOne({ email });

            if (findCoachEmail) {
                set.status = 400;
                return {
                    message: "This email is already linked to a coach"
                };
            }

            // Create a new coach
            const coach = new Coach({
                coachName,
                email,
                bioInfo,
                imageUrl,
                level
            });
            await coach.save();

            set.status = 201;
            return {
                message: "Coach has been created",
                data: coach
            };

        } catch (err) {
            set.status = 500;
            console.log(err);
            return {
                message: "Error creating coach"
            };
        }
    })
    // The admin's coach list: every coach, hidden ones included, with their private contact details.
    .get("/admin/all", async () => ({ coaches: await Coach.find().sort({ order: 1, coachName: 1 }).lean() }))
    .post("/admin", async ({ set, body }) => {
        const read = readCoachBody(body);
        if ("error" in read) { set.status = 400; return { message: read.error }; }
        if (await Coach.exists({ email: read.fields.email })) { set.status = 409; return { message: "Another coach already uses this email." }; }
        // An independent coach added by hand gets 30 days to pay the fee from their portal.
        if (read.fields.kind === "independent") read.fields["registration.paidUntil"] = new Date(Date.now() + 30 * 864e5);
        const coach = await Coach.create(read.fields);
        set.status = 201;
        return { message: `${coach.coachName} has been added.`, coach };
    })
    .put("/admin/:id", async ({ set, body, params: { id } }) => {
        if (!mongoose.isValidObjectId(id)) { set.status = 400; return { message: "Invalid coach" }; }
        const read = readCoachBody(body, { partial: true });
        if ("error" in read) { set.status = 400; return { message: read.error }; }
        if (read.fields.email && await Coach.exists({ email: read.fields.email, _id: { $ne: id } })) {
            set.status = 409; return { message: "Another coach already uses this email." };
        }
        if (read.fields.kind === "independent" && await Coach.exists({ _id: id, kind: { $ne: "independent" } })) {
            const was: any = await Coach.findById(id).select("registration").lean();
            if (!was?.registration?.paidUntil) read.fields["registration.paidUntil"] = new Date(Date.now() + 30 * 864e5);
        }
        const coach = await Coach.findByIdAndUpdate(id, { $set: read.fields }, { new: true, runValidators: true });
        if (!coach) { set.status = 404; return { message: "Coach not found" }; }
        return { message: `${coach.coachName}'s profile is saved.`, coach };
    })
    .get("/assignCoach", async ({ set }) => {
        try {

        } catch (err) {
            set.status = 500;
            console.log(err);
            return {
                message: "Error assigning coach"
            };
        }
    })

export default createCoach;
