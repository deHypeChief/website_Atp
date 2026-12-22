import mongoose from "mongoose";
import Admin from "../routes/admin/model";
import { atpEmail, esc, sendAtpMail } from "../middleware/sendMail";

/**
 * Something that stopped working and needs a person: shown on Today and emailed to the owners
 * (at most once every 6 hours per problem). Cleared when it fixes itself or an admin dismisses it.
 */
const schema = new mongoose.Schema({
  kind: { type: String, unique: true, required: true },
  title: String,
  message: String,
  firstAt: Date,
  lastAt: Date,
  count: { type: Number, default: 0 },
  emailedAt: Date,
  resolvedAt: Date,
}, { timestamps: true });
export const SystemAlert = mongoose.model("SystemAlert", schema);

const EMAIL_EVERY = 6 * 3600_000;

/** Records the problem; emails owners if they haven't been told in the last 6 hours. */
export async function raiseAlert(kind: string, title: string, message: string) {
  try {
    const now = new Date();
    const existing: any = await SystemAlert.findOne({ kind });
    const open = existing && !existing.resolvedAt;
    const alert: any = await SystemAlert.findOneAndUpdate(
      { kind },
      open
        ? { $set: { title, message, lastAt: now }, $inc: { count: 1 } }
        : { $set: { title, message, lastAt: now, resolvedAt: null, firstAt: now, count: 1, emailedAt: null } },
      { upsert: true, new: true },
    );
    if (alert.emailedAt && now.getTime() - new Date(alert.emailedAt).getTime() < EMAIL_EVERY) return;
    const owners: any[] = await Admin.find({ $or: [{ adminRole: { $in: ["owner", "admin"] } }, { adminRole: { $exists: false } }] }).select("adminEmail").lean();
    const to = owners.map(o => o.adminEmail).filter(Boolean);
    for (const email of to) await sendAtpMail(email, `ATP website: ${title}`, atpEmail({ title, content: `<p>${esc(message)}</p><p>This shows on the admin's Today page until it's fixed or dismissed.</p>` })).catch(() => false);
    await SystemAlert.updateOne({ kind }, { $set: { emailedAt: now } });
  } catch (error) {
    console.error("Could not raise alert", kind, error);
  }
}

/** The problem has gone away (for example, a notification from Paystack arrived again). */
export async function resolveAlert(kind: string) {
  await SystemAlert.updateOne({ kind, resolvedAt: null }, { $set: { resolvedAt: new Date() } }).catch(() => {});
}

/** Open alerts from the last 2 days, newest first. */
export const openAlerts = () => SystemAlert.find({ resolvedAt: null, lastAt: { $gt: new Date(Date.now() - 48 * 3600_000) } }).sort({ lastAt: -1 }).lean();

// Bad Paystack signatures are only worth an alert when they keep coming (a wrong key, not a stray request).
const badSignatures: number[] = [];
export async function noteBadSignature() {
  const now = Date.now();
  badSignatures.push(now);
  while (badSignatures.length && now - badSignatures[0] > 3600_000) badSignatures.shift();
  if (badSignatures.length >= 3) await raiseAlert("webhook_bad_signature", "Paystack notifications are being rejected",
    "Several payment notifications from Paystack failed the signature check in the last hour. Check that the Paystack secret key on the server matches the one in the Paystack dashboard. Until then, payments are only confirmed by the 5-minute background check.");
}
