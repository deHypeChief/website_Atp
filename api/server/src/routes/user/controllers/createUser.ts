import Elysia from "elysia";
import StoreOrder from "../../store/order.model";
import User from "../model";
import { userSchemas } from "../setup";
import Notify from "../../notifications/model";
import { Subscription } from "../../subscriptions/model";
import { findUserByEmail } from "../findByEmail";
import { isUnconfirmed, sendConfirmCode } from "../emailConfirm";
import { atpEmail, sendAtpMail } from "../../../middleware/sendMail";
import { hit } from "../../../lib/rateLimit";

/** An unconfirmed account older than this can be taken over by whoever confirms the address. */
const UNCONFIRMED_HOLD_MS = 60 * 60_000;

const sentCode = (email: string) => ({
    message: `We've sent a 6-digit code to ${email}. Enter it to finish creating your account.`,
    verify: true,
    email,
});

const createUser = new Elysia()
    .use(userSchemas)
    .post("/createUser", async ({ set, body }) => {
        const { fullName, username, password, phoneNumber, dob, level } = body;
        const email = String(body.email || "").trim().toLowerCase();
        const cleanUsername = String(username || "").trim().toLowerCase();

        try {
            if (!/^[a-z0-9._]{3,40}$/.test(cleanUsername)) {
                set.status = 400;
                return { message: "Use 3 to 40 letters, numbers, dots or underscores for your username." };
            }

            const existing: any = await findUserByEmail(email);
            if (existing) {
                // Never one with store orders: those stay with the account they were bought under.
            const stale = isUnconfirmed(existing) && Date.now() - new Date(existing.createdAt || 0).getTime() > UNCONFIRMED_HOLD_MS && !(await StoreOrder.exists({ user: existing._id }));
                if (stale) {
                    // Never confirmed: whoever really owns the address can start again.
                    await Promise.all([User.deleteOne({ _id: existing._id }), Subscription.deleteMany({ user: existing._id }), Notify.deleteMany({ userID: existing._id })]);
                } else {
                    // Same answer as a new sign-up, so the form can't be used to find out who has an
                    // account. The owner hears about it instead (at most once an hour).
                    if (!isUnconfirmed(existing) && hit(`signup-notice:${existing._id}`, 1, 60 * 60_000).ok) {
                        const site = process.env.ACTIVE_ORIGIN || "https://atpinternational.org";
                        sendAtpMail(existing.email, "You already have an ATP account", atpEmail({
                            title: "You already have an account",
                            content: `<p>Someone tried to create an ATP account with this email address. You already have one.</p><p><a href="${site}/login">Sign in</a>, or <a href="${site}/forgot-password">reset your password</a> if you've forgotten it.</p><p>If this wasn't you, you can ignore this email.</p>`,
                        }));
                    } else if (isUnconfirmed(existing)) {
                        await sendConfirmCode(existing);
                    }
                    set.status = 201;
                    return sentCode(email);
                }
            }

            if (await User.exists({ username: cleanUsername })) {
                set.status = 400;
                return { message: "That username is taken" };
            }

            const user = await User.create({ fullName: String(fullName).trim(), username: cleanUsername, email, password, phoneNumber, dob, level, emailVerified: false });
            await Subscription.create({
                user: user._id,
                membership: { status: "Not Paid", plan: "none", autoRenew: false },
                training: { status: "Not Paid", plan: "none" },
                paymentHistory: [],
            });
            await Notify.create({ userID: user._id, title: "New account created", message: `Welcome to ATP, ${user.fullName}`, type: "info" });
            await sendConfirmCode(user);

            set.status = 201;
            return sentCode(email);
        } catch (err) {
            console.error("Sign-up failed:", err);
            set.status = 500;
            return { message: "Your account could not be created. Please try again." };
        }
    }, {
        body: "signUpSchema"
    });

export default createUser;
