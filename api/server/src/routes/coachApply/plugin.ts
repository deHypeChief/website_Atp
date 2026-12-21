import Elysia from "elysia";
import mongoose from "mongoose";
import Coach from "../coach/model";
import { readCoachBody, PLAN_TIERS } from "../coach/fields";
import { isAdmin_Authenticated } from "../../middleware/isAdminAuth";
import { isCoach_Authenticated, sendCoachCode } from "../coachPortal/auth";
import { handleImageUpload } from "../uploads/plugin";
import { hasRole } from "../../lib/adminRoles";
import PAYSTACK from "../../config/paystack.config";
import { refundTransaction, verifyTransaction } from "../../lib/paystackApi";
import { CoachApplication, CoachFeePayment, CoachFeeSettings, feeSettings } from "./model";
import { addYear, confirmCoachPayment, esc, mailCoach, naira, newCoachReference, registrationFor, site } from "./service";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const adminName = (admin: any) => admin?.adminName || admin?.adminEmail || "admin";

// A simple per-address limit for the public form and photo upload (the server sits behind one proxy).
const hits = new Map<string, number[]>();
function tooMany(request: Request, bucket: string, max: number) {
  const ip = (request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "local").split(",")[0].trim();
  const key = `${bucket}:${ip}`, now = Date.now();
  const recent = (hits.get(key) || []).filter(t => now - t < 3600_000);
  recent.push(now); hits.set(key, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > max;
}

async function startPayment(email: string, amount: number, kind: "A" | "R", link: Record<string, unknown>) {
  if (!process.env.PAYSTACK_SECRET_KEY?.startsWith("sk_")) throw new Error("Payments aren't set up yet. Please try again later.");
  const reference = newCoachReference(kind);
  await CoachFeePayment.create({ kind: kind === "A" ? "application" : "renewal", reference, amount, ...link });
  const r = await PAYSTACK.post("/transaction/initialize", { amount: String(Math.round(amount * 100)), email, reference, callback_url: `${site()}/coach/apply/done`, metadata: { purpose: kind === "A" ? "coach_application" : "coach_renewal" } });
  return { reference, url: r.data?.data?.authorization_url as string };
}

const publicView = (a: any) => ({ _id: a._id, coachName: a.coachName, status: a.status, paidAt: a.paidAt, reason: a.status === "rejected" ? a.reason : undefined });

/** Independent coaches: apply and pay online, ATP approves, yearly renewal from the portal. */
const coachApply = new Elysia({ prefix: "/coach-apply" })
  .get("/info", async () => { const s = await feeSettings(); return { open: Boolean(s.open), amount: s.amount, period: s.period, note: s.note || "" }; })
  .post("/photo", async ({ body, set, request }) => {
    if (tooMany(request, "photo", 10)) { set.status = 429; return { message: "Too many uploads. Try again in an hour." }; }
    return handleImageUpload(body, set);
  })
  .post("/", async ({ body, set, request }) => {
    const s = await feeSettings();
    if (!s.open) { set.status = 403; return { message: "ATP isn't taking coach applications at the moment." }; }
    const b: any = body || {};
    const read = readCoachBody({ ...b, level: "regular" });
    if ("error" in read) { set.status = 400; return { message: read.error.replace("the coach's", "your").replace("for the coach", "").replace("the coach", "you") }; }
    const f: any = read.fields;
    if (!b.agree) { set.status = 400; return { message: "Please accept the coach terms." }; }
    if (String(b.phone || "").replace(/\D/g, "").length < 10) { set.status = 400; return { message: "Add a phone number ATP can reach you on." }; }
    // Counted only once the form is complete, so fixing mistakes doesn't use up tries.
    if (tooMany(request, "apply", 10)) { set.status = 429; return { message: "Too many applications from here. Try again in an hour." }; }
    if (await Coach.exists({ email: f.email })) { set.status = 409; return { message: "There's already an ATP coach with this email. Sign in to the coach portal instead." }; }
    if (await CoachApplication.exists({ email: f.email, status: "submitted" })) { set.status = 409; return { message: "You've already applied and paid. We'll reply by email." }; }
    await CoachApplication.updateMany({ email: f.email, status: "awaiting_payment" }, { $set: { status: "expired" } });
    const app: any = await CoachApplication.create({
      coachName: f.coachName, email: f.email, phone: f.phone || "", title: f.title || "", bioInfo: f.bioInfo, imageUrl: f.imageUrl,
      experienceYears: f.experienceYears || 0, specialties: f.specialties || [], certifications: f.certifications || [], venues: f.venues || [], availability: f.availability || "",
      fee: { amount: s.amount, period: s.period },
      status: s.amount > 0 ? "awaiting_payment" : "submitted",
    });
    if (!(s.amount > 0)) { set.status = 201; return { message: "Application sent. We'll reply by email.", application: publicView(app) }; }
    try {
      const pay = await startPayment(app.email, s.amount, "A", { application: app._id });
      app.paymentReference = pay.reference; await app.save();
      set.status = 201;
      return { message: "Continue to payment", application: publicView(app), paymentUrl: pay.url, reference: pay.reference };
    } catch (error: any) {
      app.status = "expired"; await app.save();
      set.status = 502; return { message: error?.message?.includes("Payments") ? error.message : "We couldn't start the payment. Please try again." };
    }
  })
  // The page Paystack returns to: checks the payment and says where things stand.
  .get("/status/:reference", async ({ params: { reference }, set }) => {
    const pay: any = await CoachFeePayment.findOne({ reference });
    if (!pay) { set.status = 404; return { message: "Payment not found" }; }
    if (pay.status === "pending") {
      try { const v = await verifyTransaction(reference); if (v?.status === "success") await confirmCoachPayment(reference, Number(v.amount)); } catch { /* the webhook will confirm it */ }
    }
    const fresh: any = await CoachFeePayment.findById(pay._id).lean();
    return { kind: fresh.kind, paid: fresh.status === "paid", short: fresh.status === "short", amount: fresh.amount };
  });

/** The coach's own fee: shown in the portal, paid from there each year. */
const coachFeePortal = new Elysia({ prefix: "/coach/portal" })
  .use(isCoach_Authenticated)
  .get("/registration", async ({ coach }: any) => ({ registration: await registrationFor(coach) }))
  .post("/registration/pay", async ({ coach, set }: any) => {
    const r = await registrationFor(coach);
    if (r.kind !== "independent" || r.period !== "yearly" || !(r.amount > 0)) { set.status = 400; return { message: "You don't have a fee to pay." }; }
    if (r.paidUntil && r.paidUntil.getTime() - Date.now() > 60 * 864e5) { set.status = 400; return { message: "Your registration is paid up. You can renew within 60 days of it ending." }; }
    try { const pay = await startPayment(coach.email, r.amount, "R", { coach: coach._id }); return { paymentUrl: pay.url, reference: pay.reference }; }
    catch (error: any) { set.status = 502; return { message: error?.message?.includes("Payments") ? error.message : "We couldn't start the payment. Please try again." }; }
  });

const coachFeeAdmin = new Elysia({ prefix: "/coach-apply/admin" })
  .use(isAdmin_Authenticated)
  .get("/settings", async () => ({ settings: await feeSettings() }))
  .put("/settings", async ({ body, set, admin }: any) => {
    const b: any = body || {};
    const amount = Math.round(Number(b.amount));
    if (!Number.isFinite(amount) || amount < 0 || amount > 10_000_000) { set.status = 400; return { message: "Enter the fee in naira (0 for free)." }; }
    if (!["one_off", "yearly"].includes(b.period)) { set.status = 400; return { message: "Choose one-off or yearly." }; }
    const settings = await CoachFeeSettings.findOneAndUpdate({ key: "primary" }, { $set: { amount, period: b.period, open: Boolean(b.open), note: String(b.note || "").trim().slice(0, 600), updatedBy: adminName(admin) } }, { upsert: true, new: true });
    return { message: "Coach fee saved", settings };
  })
  .get("/applications", async () => ({ applications: await CoachApplication.find({ status: { $ne: "expired" } }).sort({ status: 1, createdAt: -1 }).limit(300).lean() }))
  .post("/applications/:id/approve", async ({ params: { id }, body, set, admin }: any) => {
    const app: any = mongoose.isValidObjectId(id) ? await CoachApplication.findById(id) : null;
    if (!app) { set.status = 404; return { message: "Application not found" }; }
    if (app.status !== "submitted") { set.status = 400; return { message: app.status === "awaiting_payment" ? "They haven't paid yet." : "This application has already been dealt with." }; }
    const level = String(body?.level || "").toLowerCase();
    if (!PLAN_TIERS.includes(level)) { set.status = 400; return { message: "Choose which training plans can offer this coach." }; }
    if (await Coach.exists({ email: app.email })) { set.status = 409; return { message: "A coach with this email already exists." }; }
    const yearly = app.fee?.period === "yearly" && app.fee?.amount > 0;
    if (!app.imageUrl || !app.bioInfo) { set.status = 400; return { message: "This application is missing a photo or bio. Add the coach by hand with Add coach instead." }; }
    const coach: any = await Coach.create({
      coachName: app.coachName, email: app.email, phone: app.phone, title: app.title, bioInfo: app.bioInfo, imageUrl: app.imageUrl, level,
      experienceYears: app.experienceYears, specialties: app.specialties, certifications: app.certifications, venues: app.venues, availability: app.availability,
      kind: "independent", portalAccess: true, active: true,
      registration: { paidUntil: yearly ? addYear(new Date()) : null, lastPaidAt: app.paidAt || null, lastAmount: app.paidAmount || 0 },
    });
    app.status = "approved"; app.coach = coach._id; app.reviewedBy = adminName(admin); app.reviewedAt = new Date(); await app.save();
    const sent = await sendCoachCode(coach, "invite");
    await mailCoach(app.email, "You're approved to coach with ATP", `<p>Hi ${esc(app.coachName.split(" ")[0])},</p><p>Welcome to ATP. Your coach profile is now on the ATP website${yearly ? `, and your registration runs for a year` : ""}.</p><p>We've sent a separate email with a code to set your coach portal password.</p>`);
    return { message: sent ? `${app.coachName} is approved and listed. Their portal invite is on its way.` : `${app.coachName} is approved and listed, but the invite email failed. Send it from their coach editor.`, coach };
  })
  .post("/applications/:id/reject", async ({ params: { id }, body, set, admin, adminRole }: any) => {
    const reason = String(body?.reason || "").trim();
    if (reason.length < 5) { set.status = 400; return { message: "Give a reason; the applicant sees it." }; }
    const app: any = mongoose.isValidObjectId(id) ? await CoachApplication.findById(id) : null;
    if (!app) { set.status = 404; return { message: "Application not found" }; }
    if (!["submitted", "awaiting_payment"].includes(app.status)) { set.status = 400; return { message: "This application has already been dealt with." }; }
    const paid = app.status === "submitted" && app.paidAmount > 0;
    if (paid && !hasRole(adminRole, "finance")) { set.status = 403; return { message: "Turning down a paid application refunds the fee, which needs Finance or an Owner." }; }
    if (paid) {
      try { const r = await refundTransaction(app.paymentReference, undefined, `Coach application not approved: ${reason}`.slice(0, 200)); app.refund = { status: r?.status || "pending", amount: app.paidAmount, at: new Date() }; }
      catch (error: any) { set.status = 502; return { message: `Paystack didn't accept the refund: ${error.message}. Nothing was changed.` }; }
    }
    app.status = "rejected"; app.reason = reason; app.reviewedBy = adminName(admin); app.reviewedAt = new Date(); await app.save();
    await mailCoach(app.email, "Your ATP coach application", `<p>Hi ${esc(app.coachName.split(" ")[0])},</p><p>Thanks for applying to coach with ATP. We're not able to approve your application at the moment.</p><p>${esc(reason)}</p>${paid ? `<p>We've refunded your ${naira(app.paidAmount)} to the card or account you paid with. Banks usually take a few working days.</p>` : ""}`);
    return { message: paid ? `Turned down and ${naira(app.paidAmount)} refunded.` : "Turned down.", application: app };
  });

export default new Elysia().use(coachApply).use(coachFeePortal).use(coachFeeAdmin);
