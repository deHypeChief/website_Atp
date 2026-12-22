import Elysia from "elysia";
import { isUser_Authenticated } from "../../../middleware/isUserAuth";
import User, { PRIVATE_USER_FIELDS } from "../model";
import { deleteAccount } from "../deleteAccount";
import { isOwnImageUrl } from "../../../config/r2.config";
import { atpEmail, esc, sendAtpMail } from "../../../middleware/sendMail";

const getUser = new Elysia()
    .use(isUser_Authenticated)
    .get("/me", async ({ set, user }) => {
        try {
            // The player's own record, without passwords, codes or sign-in counters.
            const userData = await User.findById(user._id).select(PRIVATE_USER_FIELDS);

            set.status = 200; // Status 200 on success
            return {
                message: "User found",
                userData
            };
        } catch (err) {
            console.error("Loading profile failed:", err);
            set.status = 500;
            return { message: "Error getting user" };
        }
    })
    .post("/uploadProfile", async ({set, user, body}: {set: any, user: any, body: any})=>{
        const profileImage = String(body?.profileImage || "");
        // Only a picture stored by ATP (or none), never an outside address.
        if (profileImage && !isOwnImageUrl(profileImage)) {
            set.status = 400;
            return { message: "Upload the picture through the website." };
        }
        const {_id} = user
        try{
            const userData = await User.findByIdAndUpdate(
                {_id},
                {
                    picture: profileImage
                },
                {new: true}
            )
            set.status = 200; // Status 200 on success
            return {
                message: "User updated",
                userData
            };
        }catch(err){
            console.error("Profile picture update failed:", err);
            set.status = 500;
            return { message: "Error updating user profile" };
        }
    })
    // Deletes the account after the player confirms with their password.
    .delete("/delUserData", async ({ set, user, body }: { set: any, user: any, body: any }) => {
        try {
            const record: any = await User.findById(user._id);
            const password = String(body?.password || "");
            if (!record?.password || !password || !(await record.comparePassword(password))) {
                set.status = 400;
                return { message: "That password isn't right. Enter your current password to delete your account." };
            }
            const result = await deleteAccount(user._id);
            if (!result.ok) { set.status = 404; return { message: "Account not found" }; }
            const sent = await sendAtpMail(result.email, "Your ATP account was deleted", atpEmail({
                title: "Account deleted",
                content: `<p>Dear ${esc(result.fullName || "player")},</p>
                    <p>Your ATP account was deleted on ${new Date().toLocaleString("en-GB", { timeZone: "Africa/Lagos" })}, as you asked.</p>
                    <p>We removed your profile, memberships, tournament entries, coach assignments and progress notes, community posts and comments, and notifications.</p>
                    <p>We keep payment records (transactions and store orders) for accounting and tax, with your name, phone number and address removed.</p>
                    <p>Thank you for being part of the ATP community.</p>`,
            }));
            return { message: "Your account has been deleted.", emailSent: sent, userEmail: result.email };
        } catch (error) {
            console.error("Account deletion failed:", error);
            set.status = 500;
            return { message: "Your account could not be deleted. Your data hasn't changed." };
        }
    })

export default getUser;