import { randomBytes } from "crypto";
import Admin from "../admin/model";
import Coach from "../coach/model";
import { atpEmail, sendAtpMail } from "../../middleware/sendMail";
import { CoachApplication, CoachFeePayment, feeSettings } from "./model";

export const COACH_REF = "ATP-COACH-";
export const isCoachReference = (reference: unknown) => String(reference || "").startsWith(COACH_REF);
export const newCoachReference = (kind: "A" | "R") => `${COACH_REF}${kind}-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString("hex").toUpperCase()}`;
export const site = () => process.env.ACTIVE_ORIGIN || "https://atpinternational.org";
export const naira = (n: number) => `₦${Math.round(n).toLocaleString("en-NG")}`;
export const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
const DAY = 864e5;
/** A coach whose yearly fee is unpaid stays listed for this long after it falls due. */
export const GRACE_DAYS = 7;
const REMIND_DAYS = 30;
const dateText = (d: Date) => d.toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric" });
export const addYear = (from: Date) => { const d = new Date(from); d.setFullYear(d.getFullYear() + 1); return d; };

async function mailOwners(subject: string, html: string) {
  try {
    const owners: any[] = await Admin.find({ $or: [{ adminRole: { $in: ["owner", "admin"] } }, { adminRole: { $exists: false } }] }).select("adminEmail").lean();
    for (const to of owners.map(o => o.adminEmail).filter(Boolean)) await sendAtpMail(to, subject, atpEmail({ title: subject, content: html }));
  } catch (error) { console.error("Coach fee email to owners failed", error); }
}
export const mailCoach = (to: string, subject: string, html: string) =>
  sendAtpMail(to, subject, atpEmail({ title: subject, content: html })).catch((e: unknown) => { console.error("Coach email failed", e); return false; });

/** Where a coach stands with the fee. ATP's own coaches never owe anything. */
export async function registrationFor(coach: any) {
  const s = await feeSettings();
  const independent = coach.kind === "independent";
  const paidUntil = coach.registration?.paidUntil ? new Date(coach.registration.paidUntil) : null;
  const yearly = s.period === "yearly" && s.amount > 0;
  const due = independent && yearly && (!paidUntil || paidUntil.getTime() - Date.now() < REMIND_DAYS * DAY);
  return {
    kind: independent ? "independent" : "atp",
    period: s.period, amount: s.amount,
    paidUntil: independent && yearly ? paidUntil : null,
    due, lapsed: Boolean(independent && coach.registration?.lapsedAt),
    hideOn: independent && yearly && paidUntil ? new Date(paidUntil.getTime() + GRACE_DAYS * DAY) : null,
  };
}

/**
 * A coach fee charge succeeded (webhook or the return page checking with Paystack).
 * Safe to call more than once for the same reference.
 */
export async function confirmCoachPayment(reference: string, amountKobo: number) {
  const pay: any = await CoachFeePayment.findOne({ reference });
  if (!pay) return { ok: false, reason: "unknown reference" };
  if (pay.status === "paid") return { ok: true, already: true, pay };
  if (amountKobo < Math.round(pay.amount * 100)) {
    pay.status = "short"; await pay.save();
    await mailOwners("Coach fee paid short", `<p>Paystack reference ${esc(reference)} paid ${naira(amountKobo / 100)} instead of ${naira(pay.amount)}. Nothing was approved or renewed. Check it in Paystack.</p>`);
    return { ok: false, reason: "amount" };
  }
  pay.status = "paid"; pay.paidAt = new Date(); await pay.save();
  if (pay.kind === "application") {
    const app: any = await CoachApplication.findById(pay.application);
    if (app && app.status === "awaiting_payment") {
      app.status = "submitted"; app.paidAt = pay.paidAt; app.paidAmount = pay.amount; await app.save();
      await mailCoach(app.email, "We've received your coach application", `<p>Hi ${esc(app.coachName.split(" ")[0])},</p><p>Thanks for applying to coach with ATP. We've received your payment of ${naira(pay.amount)} (reference ${esc(reference)}).</p><p>We'll review your application and reply by email, usually within 5 working days. If we can't approve it, we refund the fee in full.</p>`);
      await mailOwners(`New coach application: ${app.coachName}`, `<p>${esc(app.coachName)} has applied to coach with ATP and paid ${naira(pay.amount)}.</p><p>Review it in the admin under Coaching → Coaches → Applications.</p>`);
    }
  } else {
    const coach: any = await Coach.findById(pay.coach);
    if (coach) {
      const current = coach.registration?.paidUntil ? new Date(coach.registration.paidUntil) : null;
      const from = current && current > new Date() ? current : new Date();
      const wasLapsed = Boolean(coach.registration?.lapsedAt);
      coach.set({ "registration.paidUntil": addYear(from), "registration.lastPaidAt": pay.paidAt, "registration.lastAmount": pay.amount, "registration.lapsedAt": null, "registration.remindedFor": null });
      if (wasLapsed) coach.active = true;
      await coach.save();
      await mailCoach(coach.email, "Your ATP coach registration is renewed", `<p>Hi ${esc(coach.coachName.trim().split(" ")[0])},</p><p>Thanks: we've received ${naira(pay.amount)}. Your registration now runs until <strong>${dateText(coach.registration.paidUntil)}</strong>.${wasLapsed ? " Your profile is back on the ATP website." : ""}</p>`);
    }
  }
  return { ok: true, pay };
}

/**
 * Daily: reminds independent coaches before their yearly fee is due, and takes a coach off the
 * website once it is more than a week overdue. They keep their portal so they can renew.
 */
export async function checkCoachRegistrations() {
  const s = await feeSettings();
  const out = { reminded: 0, hidden: 0 };
  if (s.period !== "yearly" || !(s.amount > 0)) return out;
  const now = Date.now();
  const coaches: any[] = await Coach.find({ kind: "independent", "registration.paidUntil": { $ne: null } });
  for (const coach of coaches) {
    const until = new Date(coach.registration.paidUntil);
    const left = until.getTime() - now;
    if (left < -GRACE_DAYS * DAY) {
      if (coach.registration.lapsedAt) continue;
      coach.set("registration.lapsedAt", new Date());
      coach.active = false;
      await coach.save(); out.hidden++;
      await mailCoach(coach.email, "Your ATP coach profile is hidden", `<p>Hi ${esc(coach.coachName.trim().split(" ")[0])},</p><p>Your yearly registration ended on ${dateText(until)}, so your profile is no longer shown on the ATP website. Your current players and your portal aren't affected.</p><p>Pay the ${naira(s.amount)} renewal in your <a href="${site()}/coach">coach portal</a> and your profile comes straight back.</p>`);
    } else if (left < REMIND_DAYS * DAY && String(coach.registration.remindedFor || "") !== String(until.getTime())) {
      coach.set("registration.remindedFor", String(until.getTime()));
      await coach.save(); out.reminded++;
      await mailCoach(coach.email, "Your ATP coach registration is due", `<p>Hi ${esc(coach.coachName.trim().split(" ")[0])},</p><p>Your yearly registration ${left > 0 ? `ends on <strong>${dateText(until)}</strong>` : `ended on <strong>${dateText(until)}</strong>`}. To stay listed on the ATP website, pay the ${naira(s.amount)} renewal in your <a href="${site()}/coach">coach portal</a>${left > 0 ? "" : ` within ${GRACE_DAYS} days`}.</p>`);
    }
  }
  return out;
}
