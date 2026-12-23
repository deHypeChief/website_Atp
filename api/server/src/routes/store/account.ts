import Elysia from "elysia";
import validator from "validator";
import { randomInt } from "crypto";
import StoreOrder from "./order.model";
import User from "../user/model";
import Notify from "../notifications/model";
import { Subscription } from "../subscriptions/model";
import { findUserByEmail } from "../user/findByEmail";
import { isUnconfirmed, sendConfirmCode } from "../user/emailConfirm";
import { esc, sendAtpMail, shopEmail } from "../../middleware/sendMail";
import { shopOriginSetting } from "../../lib/env";
import { hit } from "../../lib/rateLimit";

/**
 * Shopper accounts: people who only want to buy from ATP ROYALE make an account in the shop,
 * without the player sign-up on the main site. It is an ordinary ATP account marked `shopper`,
 * so the same email and password work on atpinternational.org, and ATP members sign in to the
 * shop with the account they already have.
 *
 * Step 1 (here) makes the account and emails a 6-digit code; step 2 is the shared /verify-email,
 * which confirms the address and signs the shopper in.
 */

/** An unconfirmed account older than this can be taken over by whoever confirms the address. */
const UNCONFIRMED_HOLD_MS = 60 * 60_000;

const sentCode = (email: string) => ({
  message: `We've sent a 6-digit code to ${email}. Enter it to finish creating your account.`,
  verify: true,
  email,
});

/** A username nobody has, made from the email, since shoppers never see or use one. */
export async function freeUsername(email: string) {
  const base = (email.split("@")[0] || "shopper").toLowerCase().replace(/[^a-z0-9._]/g, "").slice(0, 24) || "shopper";
  for (let i = 0; i < 6; i++) {
    const name = `${base.length >= 3 ? base : `${base}shop`}.${randomInt(1000, 10_000)}`;
    if (!(await User.exists({ username: name }))) return name;
  }
  return `shopper.${Date.now().toString(36)}${randomInt(100, 1000)}`;
}

export default new Elysia({ prefix: "/store/account" })
  .post("/join", async ({ body, set }) => {
    const data: any = body || {};
    const fullName = String(data.fullName || "").trim().replace(/\s+/g, " ").slice(0, 120);
    const email = String(data.email || "").trim().toLowerCase();
    const phoneNumber = String(data.phoneNumber || "").trim().slice(0, 30);
    const password = String(data.password || "");
    if (fullName.length < 2) { set.status = 400; return { message: "Enter your full name." }; }
    if (!validator.isEmail(email) || email.length > 200) { set.status = 400; return { message: "Enter a valid email address." }; }
    if (phoneNumber.replace(/\D/g, "").length < 7) { set.status = 400; return { message: "Enter a phone number we can call about deliveries." }; }
    if (password.length < 8) { set.status = 400; return { message: "Use a password of at least 8 characters." }; }
    if (password.length > 200) { set.status = 400; return { message: "Use a shorter password." }; }
    if (data.agree !== true) { set.status = 400; return { message: "Agree to the terms to create your account." }; }

    try {
      const existing: any = await findUserByEmail(email);
      if (existing) {
        // Never one with store orders: those stay with the account they were bought under.
            const stale = isUnconfirmed(existing) && Date.now() - new Date(existing.createdAt || 0).getTime() > UNCONFIRMED_HOLD_MS && !(await StoreOrder.exists({ user: existing._id }));
        if (stale) {
          // Never confirmed: whoever really owns the address can start again.
          await Promise.all([User.deleteOne({ _id: existing._id }), Subscription.deleteMany({ user: existing._id }), Notify.deleteMany({ userID: existing._id })]);
        } else {
          // Same answer as a new account, so the form can't be used to find out who has one.
          // The owner hears about it instead (at most once an hour).
          if (!isUnconfirmed(existing) && existing.guest && !existing.password && hit(`shop-join-notice:${existing._id}`, 1, 60 * 60_000).ok) {
            // Bought as a guest: the account exists without a password. Choosing one claims it, orders and all.
            const shop = shopOriginSetting();
            sendAtpMail(existing.email, "Finish your ATP ROYALE account", shopEmail({
              title: "Choose a password",
              content: `<p>Hi ${esc(existing.fullName || "there")},</p><p>You've already bought from ATP ROYALE with this email, so your account is waiting. Choose a password to finish it, and your orders will be there when you sign in.</p><p><a href="${shop}/account/reset?email=${encodeURIComponent(existing.email)}">Choose a password</a></p><p>If this wasn't you, you can ignore this email.</p>`,
            }), "ATP ROYALE");
          } else if (!isUnconfirmed(existing) && hit(`shop-join-notice:${existing._id}`, 1, 60 * 60_000).ok) {
            const shop = shopOriginSetting();
            sendAtpMail(existing.email, "You already have an account", shopEmail({
              title: "You already have an account",
              content: `<p>Hi ${esc(existing.fullName || "there")},</p><p>Someone tried to create an ATP ROYALE shopper account with this email address. You already have an ATP account, and it works in the shop too.</p><p><a href="${shop}/account">Sign in to the shop</a>, or <a href="${shop}/account/reset">reset your password</a> if you've forgotten it.</p><p>If this wasn't you, you can ignore this email.</p>`,
            }), "ATP ROYALE");
          } else if (isUnconfirmed(existing)) {
            await sendConfirmCode(existing);
          }
          set.status = 201;
          return sentCode(email);
        }
      }

      const user = await User.create({ fullName, username: await freeUsername(email), email, password, phoneNumber, emailVerified: false, shopper: true });
      // Every account has a membership record, so the rest of ATP treats a shopper like anyone without a plan.
      await Subscription.create({ user: user._id, membership: { status: "Not Paid", plan: "none", autoRenew: false }, training: { status: "Not Paid", plan: "none" }, paymentHistory: [] });
      await Notify.create({ userID: user._id, title: "Shopper account created", message: `Welcome to ATP ROYALE, ${user.fullName}`, type: "info" });
      await sendConfirmCode(user);
      set.status = 201;
      return sentCode(email);
    } catch (err) {
      console.error("Shop sign-up failed:", err);
      set.status = 500;
      return { message: "Your account could not be created. Please try again." };
    }
  });
