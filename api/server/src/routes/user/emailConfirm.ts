import { createHash, randomInt } from "crypto";
import User from "./model";
import { atpEmail, esc, sendAtpMail } from "../../middleware/sendMail";

/**
 * Email confirmation for new player accounts.
 *
 * A new account gets a 6-digit code by email and can't sign in until it's entered, so nobody can
 * open an account in someone else's name or use sign-up to send ATP email to a stranger.
 * Accounts made before this existed have no `emailVerified` value and count as confirmed.
 */
export const CONFIRM_MINUTES = 30;
export const CONFIRM_TRIES = 5;
const RESEND_SECONDS = 60;

export const hashConfirmCode = (code: string, userId: unknown) => createHash("sha256").update(`confirm:${String(userId)}:${code}`).digest("hex");
export const isUnconfirmed = (user: any) => user?.emailVerified === false;

/** Makes a fresh code, stores its hash and emails it. False when a code went out less than a minute ago. */
export async function sendConfirmCode(user: any): Promise<boolean> {
    const record: any = await User.findById(user._id).select("+emailCodeExpires email fullName");
    if (!record) return false;
    const sentAt = record.emailCodeExpires ? new Date(record.emailCodeExpires).getTime() - CONFIRM_MINUTES * 60_000 : 0;
    if (Date.now() - sentAt < RESEND_SECONDS * 1000) return false;
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    await User.updateOne({ _id: record._id }, { $set: { emailCode: hashConfirmCode(code, record._id), emailCodeExpires: new Date(Date.now() + CONFIRM_MINUTES * 60_000), emailCodeTries: 0 } });
    await sendAtpMail(record.email, "Your ATP confirmation code", atpEmail({
        title: "Confirm your email",
        content: `<p>Hi ${esc(record.fullName || "there")},</p>
            <p>Enter this code on the ATP website to confirm your email and finish setting up your account:</p>
            <h2 style="letter-spacing:6px;font-size:32px">${code}</h2>
            <p>It works for ${CONFIRM_MINUTES} minutes. If you didn't create an ATP account, ignore this email and nothing will happen.</p>`,
    }));
    return true;
}

/** Checks a code. On success the account is confirmed and the code is cleared. */
export async function checkConfirmCode(userId: unknown, code: string): Promise<{ ok: true } | { ok: false, message: string }> {
    const record: any = await User.findById(userId).select("+emailCode +emailCodeExpires +emailCodeTries");
    if (!record) return { ok: false, message: "That code isn't right." };
    if (!isUnconfirmed(record)) return { ok: true };
    if (!record.emailCode || !record.emailCodeExpires || new Date(record.emailCodeExpires) < new Date()) {
        return { ok: false, message: "This code has expired. Send a new one." };
    }
    if (record.emailCode !== hashConfirmCode(String(code || "").replace(/\s+/g, ""), record._id)) {
        const tries = (record.emailCodeTries || 0) + 1;
        if (tries >= CONFIRM_TRIES) {
            await User.updateOne({ _id: record._id }, { $unset: { emailCode: 1, emailCodeExpires: 1 }, $set: { emailCodeTries: 0 } });
            return { ok: false, message: "Too many wrong tries. Send a new code." };
        }
        await User.updateOne({ _id: record._id }, { $set: { emailCodeTries: tries } });
        return { ok: false, message: `That code isn't right. ${CONFIRM_TRIES - tries} ${CONFIRM_TRIES - tries === 1 ? "try" : "tries"} left.` };
    }
    await User.updateOne({ _id: record._id }, { $set: { emailVerified: true, emailCodeTries: 0 }, $unset: { emailCode: 1, emailCodeExpires: 1 } });
    return { ok: true };
}

/** The welcome email, sent once the address is confirmed. */
export function sendWelcome(user: any) {
    const site = process.env.ACTIVE_ORIGIN || "https://atpinternational.org";
    return sendAtpMail(user.email, "Welcome to ATP", atpEmail({
        title: "Welcome to ATP",
        content: `<p>Hi ${esc(user.fullName || "there")},</p>
            <p>Your ATP account is ready. Book training, enter tournaments and join the clubhouse from your dashboard.</p>
            <p><a href="${site}/u">Open your dashboard</a></p>`,
    }));
}
