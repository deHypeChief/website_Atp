import { esc } from "../../../middleware/sendMail";
import Elysia from "elysia";
import { jwtUser } from "../../../middleware/jwt";
import { userSchemas } from "../setup";
import User from "../model";
import ResetToken, { RESET_CODE_MINUTES } from "../resetToken.model";
import { findUserByEmail } from "../findByEmail";
import { createHash, randomInt } from "crypto";
import { atpEmail, sendAtpMail } from "../../../middleware/sendMail";
import { sendMail } from "../../../middleware/sendMail";
import NewsletterSubscriber from "../../newsletterSubscriber.model";

const MAX_TRIES = 5;
const MAX_LOGIN_FAILS = 8;
/** Codes are stored hashed, tied to the account, so a stolen database copy doesn't reveal live codes. */
const hashCode = (code: string, userId: unknown) => createHash("sha256").update(`${String(userId)}:${code}`).digest("hex");

const signUser = new Elysia()
    .use(sendMail)
    .use(userSchemas)
    .use(jwtUser)
    .post("/signUser", async ({ body, set, userJwt, mailConfig, generateAtpEmail }) => {
        const { email, password } = body;

        try {
            // Fetch user data from database
            const userData = await findUserByEmail(email);

            // Too many wrong passwords lock the account for 15 minutes, so a password can't be guessed.
            const lockedUntil = (userData as any)?.lockedUntil;
            if (lockedUntil && new Date(lockedUntil) > new Date()) {
                set.status = 429;
                return { message: 'Too many wrong passwords. Try again in 15 minutes, or reset your password.' };
            }

            // An account without a password (made before sign-in by password was required) sets one by resetting it.
            if (userData && !(userData as any).password) {
                set.status = 400;
                return { message: 'This account has no password yet. Use "Forgot password" to set one.' };
            }

            // Check for user existence and password match
            if (!userData || !(await userData.comparePassword(password))) {
                if (userData) {
                    const fails = ((userData as any).loginFails || 0) + 1;
                    await User.updateOne({ _id: userData._id }, fails >= MAX_LOGIN_FAILS
                        ? { $set: { loginFails: 0, lockedUntil: new Date(Date.now() + 15 * 60_000) } }
                        : { $set: { loginFails: fails } });
                }
                set.status = 400;
                return { message: 'Invalid credentials' };
            }
            if ((userData as any).loginFails || (userData as any).lockedUntil) await User.updateOne({ _id: userData._id }, { $set: { loginFails: 0, lockedUntil: null } });

            // Sign the JWT token
            const token = await userJwt.sign({
                userId: (userData._id as { toString: () => string }).toString(),
                email: userData.email,
            });

            // Fetch user details without the password
            const user = await User.findById(userData._id).select("-password");

            // Send email notification
            mailConfig(
                (user?.email ?? ""), // Send to user's email, fallback to empty string if undefined
                "Login Alert for Your Account", // Subject of the email
                generateAtpEmail({
                    title: "Account Login Notification",
                    content: `
                        <p>Hi ${esc(user?.fullName)},</p>
                        <p>We wanted to inform you that your account was just accessed on <strong>${new Date().toLocaleString()}</strong>.</p>
                        <p>If this was you, great! There's no need to worry.</p>
                        <br/>
                        <p>Best regards,</p>
                        <p>Your Security Team</p>
                    `
                })
            );

            return {
                message: 'Login successful',
                data: {
                    user,
                    auth: {
                        message: 'Auth token generated',
                        token: token,
                    },
                },
            };
        } catch (err) {
            console.error(err);
            set.status = 500;
            return {
                message: "Error while validating",
                error: err instanceof Error ? err.message : String(err), // Optional: include error message for debugging
            };
        }
    }, {
        body: "loginSchema" // Specify body schema for validation
    })
    .post('/verify', async ({ set, body, userJwt }) => {
        const { token } = body;

        if (!token) {
            set.status = 400; // Bad Request
            return { message: "Token is required" };
        }

        try {
            // Verify the token using the secret key
            const decoded = await userJwt.verify(token);

            if (!decoded) {
                set.status = 401; // Unauthorized

                return {
                    isValid: false,
                    message: "Invalid or expired token",
                };
            }

            const isUser = await User.findById(decoded.userId)

            if (!isUser) {
                set.status = 401; // Unauthorized

                return {
                    isValid: false,
                    message: "Invalid or expired token",
                };
            }

            set.status = 200;
            return {
                isValid: true,
                user: decoded, // Optionally return decoded user data
            };
        } catch (error) {
            set.status = 401; // Unauthorized
            return {
                isValid: false,
                message: "Invalid or expired token",
            };
        }
    })
    // Step 1: email a 6-digit code. The answer is the same whether or not the email has an account,
    // so this can't be used to find out who is a member.
    .post('/forgot-password', async ({ body, set }) => {
        const email = String((body as any)?.email || "").trim();
        if (!email) { set.status = 400; return { message: "Enter your email address." }; }
        const sent = { message: `If ${email} has an ATP account, a 6-digit code is on its way. It works for ${RESET_CODE_MINUTES} minutes. Check your spam folder if it doesn't arrive.` };
        try {
            const user: any = await findUserByEmail(email);
            if (!user) return sent;
            // Once a minute at most, so the form can't be used to flood an inbox.
            const recent = await ResetToken.findOne({ userId: user._id, createdAt: { $gt: new Date(Date.now() - 60_000) } }).lean();
            if (recent) return sent;
            const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
            await ResetToken.deleteMany({ userId: user._id });          // only the newest code works
            await ResetToken.create({ userId: user._id, token: hashCode(code, user._id) });
            const link = `${process.env.ACTIVE_ORIGIN || "https://atpinternational.org"}/reset-password?email=${encodeURIComponent(user.email)}`;
            const ok = await sendAtpMail(user.email, "Your ATP password reset code", atpEmail({
                title: "Reset your password",
                content: `
                    <p>Hi ${esc(user.fullName || "there")},</p>
                    <p>Use this code to choose a new password for your ATP account:</p>
                    <h2 style="letter-spacing:6px;font-size:32px">${code}</h2>
                    <p>It works for ${RESET_CODE_MINUTES} minutes, once. Enter it on the <a href="${link}">reset page</a>.</p>
                    <p>If you didn't ask for this, ignore this email: your password stays the same.</p>`,
            }));
            if (!ok) {
                await ResetToken.deleteMany({ userId: user._id });
                set.status = 503;
                return { message: "We couldn't send the email just now. Please try again in a few minutes." };
            }
            return sent;
        } catch (error) {
            console.error(error);
            set.status = 500;
            return { message: "Something went wrong. Please try again." };
        }
    })
    // Step 2: the email, the code and the new password.
    .post('/reset-password', async ({ body, set }) => {
        const { email, resetCode, newPassword } = (body || {}) as { email?: string, resetCode?: string, newPassword?: string };
        const code = String(resetCode || "").replace(/\s+/g, "");
        if (!email || !code || !newPassword) { set.status = 400; return { message: "Enter your email, the 6-digit code and a new password." }; }
        if (String(newPassword).length < 6) { set.status = 400; return { message: "Use at least 6 characters for your new password." }; }
        const wrong = (left?: number) => ({ message: left !== undefined && left > 0 ? `That code isn't right. ${left} ${left === 1 ? "try" : "tries"} left.` : "That code isn't right. Check the latest email, or send a new code." });
        try {
            const user: any = await findUserByEmail(email);
            if (!user) { set.status = 400; return wrong(); }
            const record: any = await ResetToken.findOne({ userId: user._id }).sort({ createdAt: -1 });
            if (!record || record.expiresAt < new Date()) {
                set.status = 400;
                return { message: "This code has expired or was already used. Send a new one and use it within " + RESET_CODE_MINUTES + " minutes." };
            }
            if (record.token !== hashCode(code, user._id)) {
                record.attempts = (record.attempts || 0) + 1;
                set.status = 400;
                if (record.attempts >= MAX_TRIES) {
                    await ResetToken.deleteMany({ userId: user._id });
                    return { message: "Too many wrong tries. Send a new code to try again." };
                }
                await record.save();
                return wrong(MAX_TRIES - record.attempts);
            }
            user.password = newPassword;
            await user.save();
            await ResetToken.deleteMany({ userId: user._id });
            // Tell the owner, in case it wasn't them.
            sendAtpMail(user.email, "Your ATP password was changed", atpEmail({
                title: "Password changed",
                content: `<p>Hi ${esc(user.fullName || "there")},</p><p>The password for your ATP account was changed on ${new Date().toLocaleString("en-GB", { timeZone: "Africa/Lagos" })}.</p><p>If this wasn't you, reset your password straight away and contact the ATP team.</p>`,
            }));
            return { success: true, message: "Your password has been changed. Sign in with your new password." };
        } catch (error) {
            console.error(error);
            set.status = 500;
            return { message: "Something went wrong. Please try again." };
        }
    })
    .post('/subscribe-newsletter', async ({ body, set, mailConfig, generateAtpEmail }) => {
        const { email } = body;

        if (!email) {
            set.status = 400; // Bad Request
            return { message: "Email is required" };
        }

        try {
            const existingSubscriber = await NewsletterSubscriber.findOne({ email });

            if (existingSubscriber) {
                set.status = 409; // Conflict
                return { message: "Email is already subscribed" };
            }

            const newSubscriber = new NewsletterSubscriber({ email });
            await newSubscriber.save();

            // Send success email
            mailConfig(
                email,
                "Welcome to Our Newsletter!",
                generateAtpEmail({
                    title: "Subscription Successful",
                    content: `
                        <p>Hi,</p>
                        <p>Thank you for subscribing to our newsletter! We're excited to keep you updated on our latest news, events, and exclusive offers.</p>
                        <br/>
                        <p>Best regards,</p>
                        <p>The ATP Team</p>
                    `
                })
            );

            set.status = 200; // OK
            return { message: "Successfully subscribed to the newsletter" };
        } catch (error) {
            set.status = 500; // Internal Server Error
            return { message: "An error occurred while subscribing" };
        }
    });

export default signUser;
