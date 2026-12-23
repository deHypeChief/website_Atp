import { test, expect, mock } from "bun:test";
import crypto from "crypto";
import mongoose from "mongoose";
import { Elysia } from "elysia";
import { jwt } from "@elysiajs/jwt";

// Paystack and mail are stand-ins: no network.
const started: any[] = [];
mock.module("../src/config/paystack.config", () => ({ default: {
  post: async (path: string, cfg: any) => { started.push({ path, ...cfg }); return { data: { status: true, data: { authorization_url: "https://checkout.test/x", reference: cfg.reference } } }; },
  get: async () => ({ data: { status: true, data: {} } }),
} }));
const mails: any[] = [];
mock.module("../src/config/nodemail.config", () => ({ default: { sendMail: async (m: any) => { mails.push(m); return {}; } }, transporter: { sendMail: async (m: any) => { mails.push(m); return {}; }, verify: async () => true } }));
process.env.PAYSTACK_SECRET_KEY = "sk_test_x";
process.env.ACTIVE_ORIGIN = "https://site.test";

const sign = (raw: string) => crypto.createHmac("sha512", "sk_test_x").update(raw).digest("hex");

test("payments are granted only for what ATP started, once; admin roles can't be dodged", async () => {
  await mongoose.connect(`${process.env.TEST_MONGO_URL || "mongodb://127.0.0.1:27999"}/zz_security`); await mongoose.connection.db!.dropDatabase(); await mongoose.connection.db!.collection("adminsecuritypolicies").insertOne({ key: "primary", requireTwoStep: false }); // admins in these tests sign in without two-step
  (await import("../src/routes/admin/policy.model")).forgetPolicy();
  const { default: webhook } = await import("../src/routes/webhook.");
  const { default: billing } = await import("../src/routes/subscriptions/plugin");
  const { default: admin } = await import("../src/routes/admin/plugin");
  const { default: store } = await import("../src/routes/store/plugin");
  const { Subscription } = await import("../src/routes/subscriptions/model");
  const { default: PlanPayment } = await import("../src/routes/subscriptions/planPayment.model");
  const { default: Admin } = await import("../src/routes/admin/model");
  const base = `http://localhost:${new Elysia().use(webhook).use(billing).use(admin).use(store).listen(0).server!.port}`;
  const db = mongoose.connection.db!;

  const uid = (await db.collection("users").insertOne({ fullName: "<b>Amaka</b> Obi", username: "amaka", email: "amaka@p.test", tokenVersion: 0 })).insertedId;
  await Subscription.create({ user: uid, membership: { status: "Not Paid", plan: "none" }, training: { status: "Not Paid", plan: "none" }, paymentHistory: [] });
  const staff = await Admin.create({ adminName: "Sade", adminEmail: "sade@a.test", pin: "123456", adminRole: "staff" });
  const sg = new Elysia().use(jwt({ name: "u", secret: "u" })).use(jwt({ name: "a", secret: "a" }))
    .get("/u", ({ u }) => u.sign({ userId: String(uid), v: 0 })).get("/a", ({ a }) => a.sign({ adminId: String(staff._id) })).listen(0);
  const U = { authorization: `Bearer ${await (await fetch(`http://localhost:${sg.server!.port}/u`)).text()}`, "content-type": "application/json" };
  const S = { authorization: `Bearer ${await (await fetch(`http://localhost:${sg.server!.port}/a`)).text()}`, "content-type": "application/json" };

  const hook = async (data: any) => {
    const raw = JSON.stringify({ event: "charge.success", data: { status: "success", currency: "NGN", customer: { email: "amaka@p.test" }, ...data } });
    return (await fetch(`${base}/webhook/paystack`, { method: "POST", headers: { "content-type": "application/json", "x-paystack-signature": sign(raw) }, body: raw })).status;
  };
  const membership = async () => (await Subscription.findOne({ user: uid }).lean() as any).membership;

  // 1. A reference ATP never made grants nothing, whatever it says.
  expect(await hook({ reference: "amaka-membership-yearly-1", amount: 10000 })).toBe(200);
  expect((await membership()).status).toBe("Not Paid");

  // 2. A real checkout records the payment first.
  const r = await fetch(`${base}/billing/pay/membership/yearly/false`, { method: "POST", headers: U });
  expect(r.status).toBe(200);
  const pay: any = await PlanPayment.findOne({ user: uid, kind: "membership" }).lean();
  expect(pay.amountKobo).toBeGreaterThan(0);
  expect(started.at(-1).amount).toBe(String(pay.amountKobo));

  // 3. Paying less than the price grants nothing.
  expect(await hook({ reference: pay.reference, amount: 100 })).toBe(200);
  expect((await membership()).status).toBe("Not Paid");
  expect((await PlanPayment.findById(pay._id).lean() as any).status).toBe("short");

  // 4. The right amount grants it, once, even if Paystack sends the event twice.
  await PlanPayment.updateOne({ _id: pay._id }, { status: "pending" });
  expect(await hook({ reference: pay.reference, amount: pay.amountKobo })).toBe(200);
  const first = await membership();
  expect(first.status).toBe("Paid"); expect(first.plan).toBe("yearly");
  expect(await hook({ reference: pay.reference, amount: pay.amountKobo })).toBe(200);
  expect(String((await membership()).endDate)).toBe(String(first.endDate));
  const sub: any = await Subscription.findOne({ user: uid }).lean();
  expect(sub.paymentHistory.filter((p: any) => p.transactionRef === pay.reference).length).toBe(1);

  // 5. Wrong currency is refused.
  const r2 = await fetch(`${base}/billing/pay/membership/monthly/false`, { method: "POST", headers: U });
  expect(r2.status).toBe(200);
  const pay2: any = await PlanPayment.findOne({ user: uid, plan: "monthly" }).lean();
  expect(await hook({ reference: pay2.reference, amount: pay2.amountKobo, currency: "USD" })).toBe(200);
  expect((await PlanPayment.findById(pay2._id).lean() as any).status).toBe("short");

  // 6. Names typed by players are escaped in emails.
  expect(mails.some(m => String(m.html).includes("&lt;b&gt;Amaka&lt;/b&gt;"))).toBe(true);
  expect(mails.some(m => String(m.html).includes("<b>Amaka</b>"))).toBe(false);

  // 7. A trailing slash, double slash or capital letters don't get Staff past a role rule.
  for (const path of ["/admin/security/policy", "/admin/security/policy/", "//admin/security/policy", "/admin/security/POLICY"]) {
    const res = await fetch(base + path, { method: "PUT", headers: S, body: JSON.stringify({ requireTwoStep: false }) });
    expect([403, 404]).toContain(res.status);
  }
  const oid = new mongoose.Types.ObjectId();
  for (const path of [`/store/admin/orders/${oid}/refund`, `/store/admin/orders/${oid}/refund/`]) {
    const res = await fetch(base + path, { method: "POST", headers: S, body: JSON.stringify({ reason: "x" }) });
    expect([403, 404]).toContain(res.status);
  }
});
