import Elysia from "elysia";
import validator from "validator";
import { jwtUser } from "../../../middleware/jwt";
import { userSchemas } from "../setup";
import User, { PRIVATE_USER_FIELDS } from "../model";
import ResetToken, { RESET_CODE_MINUTES } from "../resetToken.model";
import { findUserByEmail } from "../findByEmail";
import { createHash, randomInt } from "crypto";
import { atpEmail, esc, sendAtpMail, shopEmail } from "../../../middleware/sendMail";
import NewsletterSubscriber from "../../newsletterSubscriber.model";
import { isUser_Authenticated } from "../../../middleware/isUserAuth";
import { checkConfirmCode, isUnconfirmed, sendConfirmCode, sendWelcome } from "../emailConfirm";
import { hit } from "../../../lib/rateLimit";
import { shopOriginSetting } from "../../../lib/env";

const MAX_TRIES = 5;
const MAX_LOGIN_FAILS = 8;
const MIN_PASSWORD = 8;
const CODES_PER_DAY = 10;
/** Codes are stored hashed, tied to the account, so a stolen database copy doesn't reveal live codes. */
const hashCode = (code: string, userId: unknown) => createHash("sha256").update(`${String(userId)}:${code}`).digest("hex");
const site = () => process.env.ACTIVE_ORIGIN || "https://atpinternational.org";

/** A signed-in session for the browser: the token carries the account's token version. */
async function sessionFor(userId: unknown, userJwt: any) {
    const record: any = await User.findById(userId).select("+tokenVersion email");
    const token = await userJwt.sign({ userId: String(record._id), email: record.email, v: record.tokenVersion || 0 });
    const user = await User.findById(userId).select(PRIVATE_USER_FIELDS);
    return { user, auth: { message: "Auth token generated", token } };
}

const signUser = new Elysia()
    .use(userSchemas)
    .use(jwtUser)
    .post("/signUser", async ({ body, set, userJwt }) => {
        const { email, password } = body;
        const refused = { message: "That email and password don't match." };
        try {
            const userData: any = await findUserByEmail(email);
            // Too many wrong passwords lock the account for 15 minutes, so a password can't be guessed.
            if (userData?.lockedUntil && new Date(userData.lockedUntil) > new Date()) {
                set.status = 429;
                return { message: "Too many wrong passwords. Try again in 15 minutes, or reset your password." };
            }
            // An account without a password (made before passwords were required) is sent a link to
            // set one. The answer stays the same as a wrong password, so it reveals nothing.
            if (userData && !userData.password) {
                if (userData.shopper && hit(`set-password-link:${userData._id}`, 1, 60 * 60_000).ok) {
                    sendAtpMail(userData.email, "Choose a password for your ATP ROYALE account", shopEmail({
                        title: "Choose your password",
                        content: `<p>Hi ${esc(userData.fullName || "there")},</p><p>Someone tried to sign in to your ATP ROYALE account, which doesn't have a password yet. <a href="${shopOriginSetting()}/account/reset?email=${encodeURIComponent(userData.email)}">Choose a password</a> to sign in.</p><p>If this wasn't you, you can ignore this email.</p>`,
                    }), "ATP ROYALE");
                } else if (hit(`set-password-link:${userData._id}`, 1, 60 * 60_000).ok) {
                    sendAtpMail(userData.email, "Set a password for your ATP account", atpEmail({
                        title: "Set your password",
                        content: `<p>Hi ${esc(userData.fullName || "there")},</p><p>Someone tried to sign in to your ATP account, which doesn't have a password yet. <a href="${site()}/forgot-password">Choose a password</a> to sign in.</p><p>If this wasn't you, ignore this email.</p>`,
                    }));
                }
                set.status = 400;
                return refused;
            }
            if (!userData || !(await userData.comparePassword(password))) {
                if (userData) {
                    const fails = (userData.loginFails || 0) + 1;
                    await User.updateOne({ _id: userData._id }, fails >= MAX_LOGIN_FAILS
                        ? { $set: { loginFails: 0, lockedUntil: new Date(Date.now() + 15 * 60_000) } }
                        : { $set: { loginFails: fails } });
                }
                set.status = 400;
                return refused;
            }
            if (userData.loginFails || userData.lockedUntil) await User.updateOne({ _id: userData._id }, { $set: { loginFails: 0, lockedUntil: null } });

            // The right password, but the email was never confirmed: send a code and ask for it.
            if (isUnconfirmed(userData)) {
                await sendConfirmCode(userData);
                set.status = 403;
                return { code: "VERIFY_EMAIL", email: userData.email, message: "Confirm your email to finish signing in. We've sent you a 6-digit code." };
            }

            const session = await sessionFor(userData._id, userJwt);
            const when = new Date().toLocaleString("en-GB", { timeZone: "Africa/Lagos" });
            // Shoppers made their account in the shop, so the notice looks like the shop and points there.
            if (userData.shopper) sendAtpMail(userData.email, "New sign-in to your ATP ROYALE account", shopEmail({
                title: "New sign-in",
                content: `<p>Hi ${esc(userData.fullName)},</p><p>Your shopper account was signed in to on <strong>${when}</strong>.</p><p>If this wasn't you, <a href="${shopOriginSetting()}/account/reset">reset your password</a> straight away. That signs out every other device.</p>`,
            }), "ATP ROYALE");
            else sendAtpMail(userData.email, "New sign-in to your ATP account", atpEmail({
                title: "New sign-in",
                content: `<p>Hi ${esc(userData.fullName)},</p><p>Your ATP account was signed in to on <strong>${when}</strong>.</p><p>If this wasn't you, <a href="${site()}/forgot-password">reset your password</a> straight away. That signs out every other device.</p>`,
            }));
            return { message: "Login successful", data: session };
        } catch (err) {
            console.error("Sign-in failed:", err);
            set.status = 500;
            return { message: "We couldn't sign you in just now. Please try again." };
        }
    }, {
        body: "loginSchema"
    })
    // Step 2 of sign-up: the code from the confirmation email. Signs the player in.
    .post("/verify-email", async ({ body, set, userJwt }) => {
        const email = String((body as any)?.email || "").trim();
        const code = String((body as any)?.code || "");
        const user: any = email ? await findUserByEmail(email) : null;
        if (!user || !isUnconfirmed(user)) {
            set.status = 400;
            return { message: user ? "This email is already confirmed. Sign in instead." : "That code isn't right." };
        }
        const result = await checkConfirmCode(user._id, code);
        if (!result.ok) { set.status = 400; return { message: result.message }; }
        sendWelcome(user);
        return { message: "Email confirmed", data: await sessionFor(user._id, userJwt) };
    })
    .post("/verify-email/resend", async ({ body }) => {
        const email = String((body as any)?.email || "").trim();
        const user: any = email ? await findUserByEmail(email) : null;
        if (user && isUnconfirmed(user)) await sendConfirmCode(user);
        return { message: `If ${email} is waiting to be confirmed, a new code is on its way.` };
    })
    .post("/verify", async ({ set, body, userJwt }) => {
        const token = String((body as any)?.token || "");
        const invalid = { isValid: false, message: "Invalid or expired token" };
        if (!token) { set.status = 400; return { message: "Token is required" }; }
        try {
            const decoded: any = await userJwt.verify(token);
            const record: any = decoded?.userId ? await User.findById(decoded.userId).select("+tokenVersion").lean() : null;
            if (!record || (record.tokenVersion || 0) !== (Number(decoded.v) || 0)) { set.status = 401; return invalid; }
            return { isValid: true, user: { userId: decoded.userId, email: decoded.email } };
        } catch {
            set.status = 401;
            return invalid;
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
            // Once a minute at most, and a few times a day, so the form can't flood an inbox or be used to guess codes.
            const recent = await ResetToken.findOne({ userId: user._id, createdAt: { $gt: new Date(Date.now() - 60_000) } }).lean();
            if (recent || !hit(`reset-codes:${user._id}`, CODES_PER_DAY, 24 * 60 * 60_000).ok) return sent;
            const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
            await ResetToken.deleteMany({ userId: user._id });          // only the newest code works
            await ResetToken.create({ userId: user._id, token: hashCode(code, user._id) });
            const link = `${site()}/reset-password?email=${encodeURIComponent(user.email)}`;
            // Asked for in the shop: the code goes out looking like the shop, and says to enter it there.
            const fromShop = (body as any)?.from === "shop";
            const ok = fromShop ? await sendAtpMail(user.email, "Your ATP ROYALE password reset code", shopEmail({
                title: "Reset your password",
                content: `
                    <p>Hi ${esc(user.fullName || "there")},</p>
                    <p>Enter this code in the ATP ROYALE shop to choose a new password:</p>
                    <h2>${code}</h2>
                    <p>It works for ${RESET_CODE_MINUTES} minutes, once. Your ATP account and your shop account are the same, so the new password works on both.</p>
                    <p>If you didn't ask for this, ignore this email: your password stays the same.</p>`,
            }), "ATP ROYALE") : await sendAtpMail(user.email, "Your ATP password reset code", atpEmail({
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
    // Step 2: the email, the code and the new password. Signs out every other device.
    .post('/reset-password', async ({ body, set }) => {
        const { email, resetCode, newPassword } = (body || {}) as { email?: string, resetCode?: string, newPassword?: string };
        const code = String(resetCode || "").replace(/\s+/g, "");
        if (!email || !code || !newPassword) { set.status = 400; return { message: "Enter your email, the 6-digit code and a new password." }; }
        if (String(newPassword).length < MIN_PASSWORD) { set.status = 400; return { message: `Use at least ${MIN_PASSWORD} characters for your new password.` }; }
        if (String(newPassword).length > 200) { set.status = 400; return { message: "Use a shorter password." }; }
        const wrong = (left?: number) => ({ message: left !== undefined && left > 0 ? `That code isn't right. ${left} ${left === 1 ? "try" : "tries"} left.` : "That code isn't right. Check the latest email, or send a new code." });
        try {
            const user: any = await findUserByEmail(String(email));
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
            // The code proves the mailbox is theirs, so the address counts as confirmed too.
            if (isUnconfirmed(user)) user.emailVerified = true;
            await user.save();
            await User.updateOne({ _id: user._id }, { $inc: { tokenVersion: 1 }, $set: { loginFails: 0, lockedUntil: null } });
            await ResetToken.deleteMany({ userId: user._id });
            // Tell the owner, in case it wasn't them.
            sendAtpMail(user.email, "Your ATP password was changed", atpEmail({
                title: "Password changed",
                content: `<p>Hi ${esc(user.fullName || "there")},</p><p>The password for your ATP account was changed on ${new Date().toLocaleString("en-GB", { timeZone: "Africa/Lagos" })}, and every device was signed out.</p><p>If this wasn't you, reset your password again straight away and contact ATP.</p>`,
            }));
            return { success: true, message: "Your password has been changed. Sign in with your new password." };
        } catch (error) {
            console.error(error);
            set.status = 500;
            return { message: "Something went wrong. Please try again." };
        }
    })
    .post('/subscribe-newsletter', async ({ body, set }) => {
        const email = String((body as any)?.email || "").trim().toLowerCase();
        if (!email || !validator.isEmail(email)) { set.status = 400; return { message: "Enter a valid email address." }; }
        const done = { message: "You're on the list. Thanks for subscribing." };
        try {
            if (await NewsletterSubscriber.exists({ email })) return done;
            await NewsletterSubscriber.create({ email });
            sendAtpMail(email, "You're subscribed to ATP news", atpEmail({
                title: "Subscription confirmed",
                content: `<p>Hi,</p><p>Thanks for subscribing to ATP news. We'll keep you posted on tournaments, training and club events.</p><p>If you didn't sign up, ignore this email.</p>`,
            }));
            return done;
        } catch (error) {
            console.error(error);
            set.status = 500;
            return { message: "We couldn't subscribe you just now. Please try again." };
        }
    })
    // Signed in: end every session on every device, this one included.
    .use(isUser_Authenticated)
    .post("/signout-everywhere", async ({ user }: any) => {
        await User.updateOne({ _id: user._id }, { $inc: { tokenVersion: 1 } });
        return { message: "Signed out on every device." };
    });

export default signUser;
