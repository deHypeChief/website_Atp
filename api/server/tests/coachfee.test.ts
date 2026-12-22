import { test, expect, mock } from "bun:test";
import crypto from "crypto";
import mongoose from "mongoose";
import { Elysia } from "elysia";
import { jwt } from "@elysiajs/jwt";

const calls: any[] = [];
let verifyResult: any = { status: "abandoned", amount: 0 };
mock.module("../src/config/paystack.config", () => ({ default: {
  post: async (path: string, cfg: any) => { calls.push({ path, ...cfg }); if (path === "/refund") return { data: { status: true, data: { status: "pending" } } }; return { data: { status: true, data: { authorization_url: `https://pay.test/${cfg.reference}`, reference: cfg.reference } } }; },
  get: async (path: string) => { calls.push({ path }); return { data: { status: true, data: verifyResult } }; },
} }));
const mails: any[] = [];
mock.module("../src/config/nodemail.config", () => ({ default: { sendMail: async (m: any) => { mails.push(m); return {}; } }, transporter: { sendMail: async (m: any) => { mails.push(m); return {}; }, verify: async () => true } }));
process.env.PAYSTACK_SECRET_KEY = "sk_test_x";
process.env.ACTIVE_ORIGIN = "https://atp.test";

test("independent coach fee: apply, pay, approve, reject with refund, renew, lapse", async () => {
  await mongoose.connect(`${process.env.TEST_MONGO_URL || "mongodb://127.0.0.1:27999"}/zz_coachfee`); await mongoose.connection.db!.dropDatabase(); await mongoose.connection.db!.collection("adminsecuritypolicies").insertOne({ key: "primary", requireTwoStep: false }); // admins in these tests sign in without two-step
  (await import("../src/routes/admin/policy.model")).forgetPolicy();
  const { default: coachApply } = await import("../src/routes/coachApply/plugin");
  const { default: coach } = await import("../src/routes/coach/plugin");
  const { default: webhook } = await import("../src/routes/webhook.");
  const { default: admin } = await import("../src/routes/admin/plugin");
  const { checkCoachRegistrations } = await import("../src/routes/coachApply/service");
  const base = `http://localhost:${new Elysia().use(coachApply).use(coach).use(webhook).use(admin).listen(0).server!.port}`;
  const db = mongoose.connection.db!;
  const owner = new mongoose.Types.ObjectId(), staff = new mongoose.Types.ObjectId();
  await db.collection("admins").insertMany([{ _id: owner, adminName: "Ada", adminEmail: "o@atp.test", pin: "x", adminRole: "owner" }, { _id: staff, adminName: "Sam", adminEmail: "s@atp.test", pin: "x", adminRole: "staff" }]);
  const sg = new Elysia().use(jwt({ name: "a", secret: "a" })).use(jwt({ name: "c", secret: "u:coach" }))
    .get("/a/:id", ({ a, params }) => a.sign({ adminId: params.id })).get("/c/:id", ({ c, params }) => c.sign({ coachId: params.id, tv: 0 })).listen(0);
  const tok = async (p: string) => (await fetch(`http://localhost:${sg.server!.port}${p}`)).text();
  const H = (t = "") => ({ ...(t ? { authorization: `Bearer ${t}` } : {}), "content-type": "application/json" });
  const A = H(await tok("/a/" + owner)), S = H(await tok("/a/" + staff)), P = H();
  const j = async (r: Response) => ({ status: r.status, ...(await r.json().catch(() => ({})) as any) });
  const req = (m: string, p: string, h: any, b?: any) => fetch(base + p, { method: m, headers: h, body: b === undefined ? undefined : JSON.stringify(b) }).then(j);
  const hook = async (reference: string, amountKobo: number) => { const raw = JSON.stringify({ event: "charge.success", data: { reference, amount: amountKobo, customer: { email: "x@y.z" } } }); return fetch(`${base}/webhook/paystack`, { method: "POST", headers: { "content-type": "application/json", "x-paystack-signature": crypto.createHmac("sha512", "sk_test_x").update(raw).digest("hex") }, body: raw }); };
  const form = (email: string, extra: any = {}) => ({ coachName: "Tunde Bakare", email, phone: "0803 123 4567", title: "Junior coach", bioInfo: "Ten years coaching juniors and adults in Abuja, ITF level 1.", imageUrl: "https://img.test/tunde.jpg", experienceYears: 10, specialties: ["Juniors"], agree: true, ...extra });

  // Closed until the admin opens it; only Finance or an Owner sets the fee.
  expect((await req("GET", "/coach-apply/info", P)).open).toBe(false);
  expect((await req("POST", "/coach-apply/", P, form("tunde@c.test"))).status).toBe(403);
  expect((await req("PUT", "/coach-apply/admin/settings", S, { amount: 25000, period: "yearly", open: true })).status).toBe(403);
  expect((await req("PUT", "/coach-apply/admin/settings", A, { amount: -5, period: "yearly", open: true })).status).toBe(400);
  expect((await req("PUT", "/coach-apply/admin/settings", A, { amount: 25000, period: "yearly", open: true, note: "Listed on the website for a year" })).message).toContain("saved");
  expect(await req("GET", "/coach-apply/info", P)).toMatchObject({ open: true, amount: 25000, period: "yearly" });

  // Apply: checks, then off to Paystack for ₦25,000.
  expect((await req("POST", "/coach-apply/", P, form("tunde@c.test", { agree: false }))).status).toBe(400);
  expect((await req("POST", "/coach-apply/", P, form("tunde@c.test", { bioInfo: "Hi" }))).status).toBe(400);
  expect((await req("POST", "/coach-apply/", P, form("tunde@c.test", { phone: "123" }))).status).toBe(400);
  const ap = await req("POST", "/coach-apply/", P, form("tunde@c.test"));
  expect(ap.status).toBe(201); expect(ap.paymentUrl).toContain("pay.test");
  const init = calls.find(c => c.path === "/transaction/initialize");
  expect(init.amount).toBe("2500000"); expect(init.callback_url).toBe("https://atp.test/coach/apply/done");
  // Not paid yet: the return page says so.
  expect((await req("GET", `/coach-apply/status/${ap.reference}`, P)).paid).toBe(false);
  // Paid short: nothing happens and the owners are told.
  await hook(ap.reference, 100000);
  expect((await req("GET", `/coach-apply/status/${ap.reference}`, P))).toMatchObject({ paid: false, short: true });
  expect((await db.collection("coachapplications").findOne({ email: "tunde@c.test" }) as any).status).toBe("awaiting_payment");
  expect(mails.some(m => m.subject === "Coach fee paid short")).toBe(true);
  // Apply again and pay in full: the return page confirms it with Paystack even before the webhook.
  const ap2 = await req("POST", "/coach-apply/", P, form("tunde@c.test"));
  expect((await db.collection("coachapplications").countDocuments({ email: "tunde@c.test", status: "expired" }))).toBe(1);
  verifyResult = { status: "success", amount: 2500000 };
  expect((await req("GET", `/coach-apply/status/${ap2.reference}`, P)).paid).toBe(true);
  verifyResult = { status: "abandoned", amount: 0 };
  await hook(ap2.reference, 2500000);   // the webhook arriving later changes nothing
  let app: any = await db.collection("coachapplications").findOne({ email: "tunde@c.test", status: "submitted" });
  expect(app.paidAmount).toBe(25000);
  expect(mails.filter(m => m.to === "tunde@c.test" && m.subject.includes("received your coach application")).length).toBe(1);
  expect(mails.some(m => m.to === "o@atp.test" && m.subject.includes("New coach application"))).toBe(true);
  expect((await req("POST", "/coach-apply/", P, form("tunde@c.test"))).status).toBe(409);
  expect((await req("GET", "/admin/today", A)).attention.coachApplications).toBe(1);

  // Approve: becomes an independent coach, listed, paid for a year, with a portal invite.
  const list = (await req("GET", "/coach-apply/admin/applications", S)).applications;
  expect(list.length).toBe(1);
  expect((await req("POST", `/coach-apply/admin/applications/${app._id}/approve`, S, {})).status).toBe(400);
  const ok = await req("POST", `/coach-apply/admin/applications/${app._id}/approve`, S, { level: "regular" });
  expect(ok.message).toContain("approved");
  const cid = String(ok.coach._id);
  let c: any = await db.collection("coaches").findOne({ _id: new mongoose.Types.ObjectId(cid) });
  expect(c.kind).toBe("independent"); expect(c.active).toBe(true); expect(c.portalAccess).toBe(true);
  expect(Math.abs(new Date(c.registration.paidUntil).getTime() - (Date.now() + 365 * 864e5)) < 2 * 864e5).toBe(true);
  expect(await db.collection("coachcodes").countDocuments({ coach: c._id })).toBe(1);
  expect((await req("POST", `/coach-apply/admin/applications/${app._id}/approve`, S, { level: "regular" })).status).toBe(400);
  // The website never sees the fee details or email.
  const pub = await req("GET", `/coach/getCoach/${cid}`, P);
  expect(JSON.stringify(pub)).not.toContain("registration"); expect(JSON.stringify(pub)).not.toContain("tunde@c.test");

  // A second applicant is turned down: Staff can't (it refunds); an Owner can, and the fee goes back.
  const bp = await req("POST", "/coach-apply/", P, form("bisi@c.test", { coachName: "Bisi Ade" }));
  await hook(bp.reference, 2500000);
  const bapp: any = await db.collection("coachapplications").findOne({ email: "bisi@c.test", status: "submitted" });
  expect((await req("POST", `/coach-apply/admin/applications/${bapp._id}/reject`, A, { reason: "No" })).status).toBe(400);
  expect((await req("POST", `/coach-apply/admin/applications/${bapp._id}/reject`, S, { reason: "We need a coaching certificate." })).status).toBe(403);
  expect((await req("POST", `/coach-apply/admin/applications/${bapp._id}/reject`, A, { reason: "We need a coaching certificate." })).message).toContain("refunded");
  expect(calls.filter(c => c.path === "/refund").at(-1).transaction).toBe(bp.reference);
  expect(mails.some(m => m.to === "bisi@c.test" && m.html.includes("coaching certificate") && m.html.includes("refunded"))).toBe(true);

  // Renewal from the portal: not while it's paid up; allowed once it's close.
  const C = H(await tok("/c/" + cid));
  let reg = (await req("GET", "/coach/portal/registration", C)).registration;
  expect(reg).toMatchObject({ kind: "independent", due: false, amount: 25000 });
  expect((await req("POST", "/coach/portal/registration/pay", C)).status).toBe(400);
  const soon = new Date(Date.now() + 20 * 864e5);
  await db.collection("coaches").updateOne({ _id: c._id }, { $set: { "registration.paidUntil": soon } });
  // Reminder once for that date.
  expect((await checkCoachRegistrations()).reminded).toBe(1);
  expect((await checkCoachRegistrations()).reminded).toBe(0);
  expect(mails.some(m => m.to === "tunde@c.test" && m.subject.includes("registration is due"))).toBe(true);
  expect((await req("GET", "/coach/portal/registration", C)).registration.due).toBe(true);
  const rp = await req("POST", "/coach/portal/registration/pay", C);
  expect(rp.paymentUrl).toContain("pay.test");
  await hook(rp.reference, 2500000);
  c = await db.collection("coaches").findOne({ _id: c._id });
  expect(Math.abs(new Date(c.registration.paidUntil).getTime() - (soon.getTime() + 365 * 864e5)) < 2 * 864e5).toBe(true);

  // A week overdue: off the website, still in the portal. Paying brings them back.
  await db.collection("coaches").updateOne({ _id: c._id }, { $set: { "registration.paidUntil": new Date(Date.now() - 8 * 864e5) } });
  expect((await checkCoachRegistrations()).hidden).toBe(1);
  c = await db.collection("coaches").findOne({ _id: c._id });
  expect(c.active).toBe(false); expect(c.registration.lapsedAt).toBeTruthy();
  expect((await req("GET", `/coach/getCoach/${cid}`, P)).status).not.toBe(200);
  expect(mails.some(m => m.to === "tunde@c.test" && m.subject.includes("profile is hidden"))).toBe(true);
  reg = (await req("GET", "/coach/portal/registration", C)).registration;
  expect(reg.lapsed).toBe(true);
  const rp2 = await req("POST", "/coach/portal/registration/pay", C);
  await hook(rp2.reference, 2500000);
  c = await db.collection("coaches").findOne({ _id: c._id });
  expect(c.active).toBe(true); expect(c.registration.lapsedAt).toBeNull();
  expect(Math.abs(new Date(c.registration.paidUntil).getTime() - (Date.now() + 365 * 864e5)) < 2 * 864e5).toBe(true);

  // ATP's own coaches never owe anything.
  const own = (await db.collection("coaches").insertOne({ coachName: "Coach Ola", email: "ola@atp.test", bioInfo: "ATP head coach for many years.", imageUrl: "x", level: "premium", portalAccess: true, tokenVersion: 0 })).insertedId;
  const O = H(await tok("/c/" + own));
  expect((await req("GET", "/coach/portal/registration", O)).registration).toMatchObject({ kind: "atp", due: false });
  expect((await req("POST", "/coach/portal/registration/pay", O)).status).toBe(400);
  // Switching a coach to independent in the admin gives them 30 days to pay.
  await req("PUT", `/coach/admin/${own}`, A, { kind: "independent" });
  const ola: any = await db.collection("coaches").findOne({ _id: own });
  expect(ola.kind).toBe("independent");
  expect(Math.abs(new Date(ola.registration.paidUntil).getTime() - (Date.now() + 30 * 864e5)) < 864e5).toBe(true);

  // One-off fee: approval gives no end date and nothing is ever due.
  await req("PUT", "/coach-apply/admin/settings", A, { amount: 15000, period: "one_off", open: true });
  const kp = await req("POST", "/coach-apply/", P, form("kemi@c.test", { coachName: "Kemi Ojo" }));
  await hook(kp.reference, 1500000);
  const kapp: any = await db.collection("coachapplications").findOne({ email: "kemi@c.test", status: "submitted" });
  const k = await req("POST", `/coach-apply/admin/applications/${kapp._id}/approve`, A, { level: "kids" });
  expect(k.coach.registration.paidUntil).toBeNull();
  expect((await req("GET", "/coach/portal/registration", H(await tok("/c/" + k.coach._id)))).registration.due).toBe(false);
  expect(await checkCoachRegistrations()).toEqual({ reminded: 0, hidden: 0 });
  await mongoose.disconnect();
}, 60000);
