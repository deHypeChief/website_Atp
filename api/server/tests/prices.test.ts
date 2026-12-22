import { test, expect, mock } from "bun:test";
import mongoose from "mongoose";
import { Elysia } from "elysia";
import { jwt } from "@elysiajs/jwt";
const paystackCalls: any[] = [];
mock.module("../src/config/paystack.config", () => ({ default: {
  post: async (path: string, cfg: any) => { paystackCalls.push({ path, ...cfg }); return { data: { status: true, data: { authorization_url: "https://pay.test/x", reference: cfg.reference } } }; },
  get: async () => ({ data: {} }),
} }));
mock.module("../src/config/nodemail.config", () => ({ default: { sendMail: async () => ({}) }, transporter: { sendMail: async () => ({}), verify: async () => true } }));
process.env.PAYSTACK_SECRET_KEY = "sk_test_x";
test("membership prices", async () => {
  await mongoose.connect(`${process.env.TEST_MONGO_URL || "mongodb://127.0.0.1:27999"}/zz_prices`); await mongoose.connection.db!.dropDatabase(); await mongoose.connection.db!.collection("adminsecuritypolicies").insertOne({ key: "primary", requireTwoStep: false }); // admins in these tests sign in without two-step
  (await import("../src/routes/admin/policy.model")).forgetPolicy();
  const { default: perks } = await import("../src/routes/perks/plugin");
  const { default: billing } = await import("../src/routes/subscriptions/plugin");
  const base = `http://localhost:${new Elysia().use(perks).use(billing).listen(0).server!.port}`;
  const db = mongoose.connection.db!;
  const aid = new mongoose.Types.ObjectId(); await db.collection("admins").insertOne({ _id: aid, adminName: "Ada", adminEmail: "a@a.test", pin: "x" });
  const uid = (await db.collection("users").insertOne({ fullName: "Amaka", username: "amaka", email: "amaka@p.test" })).insertedId;
  await db.collection("subscriptions").insertOne({ user: uid, paymentHistory: [] });
  const sg = new Elysia().use(jwt({ name: "a", secret: "a" })).use(jwt({ name: "u", secret: "u" }))
    .get("/a", ({ a }) => a.sign({ adminId: String(aid) })).get("/u", ({ u }) => u.sign({ userId: String(uid) })).listen(0);
  const A = { authorization: `Bearer ${await (await fetch(`http://localhost:${sg.server!.port}/a`)).text()}`, "content-type": "application/json" };
  const U = { authorization: `Bearer ${await (await fetch(`http://localhost:${sg.server!.port}/u`)).text()}` };

  // Defaults until the admin saves: yearly is four quarters less 15%.
  const pub: any = await (await fetch(`${base}/perks`)).json();
  expect(pub.perks.prices).toEqual({ monthly: { price: 6000, dollarPrice: 5 }, quarterly: { price: 15000, dollarPrice: 10 }, yearly: { price: 51000, dollarPrice: 34 } });
  expect(pub.perks.trainingDiscount).toBe(10);

  const put = (body: any, h: any = A) => fetch(`${base}/perks/admin/prices`, { method: "PUT", headers: h, body: JSON.stringify(body) });
  expect((await put({}, { "content-type": "application/json" })).status).toBe(401);
  const bad: any = await (await put({ monthly: { price: 6000, dollarPrice: 5 }, quarterly: { price: 15000, dollarPrice: 10 }, yearly: { price: 70000, dollarPrice: 50 } })).json();
  expect(bad.message).toContain("Yearly works out at ₦5,833 a month, more than quarterly (₦5,000 a month)");
  expect((await put({ monthly: { price: 6000, dollarPrice: 5 }, quarterly: { price: 19000, dollarPrice: 10 }, yearly: { price: 51000, dollarPrice: 34 } })).status).toBe(400);
  expect(((await (await put({ monthly: { price: 50, dollarPrice: 5 }, quarterly: { price: 15000, dollarPrice: 10 }, yearly: { price: 51000, dollarPrice: 34 } })).json()) as any).message).toContain("Monthly price must be");
  expect((await put({ monthly: { price: 6000.5, dollarPrice: 5 }, quarterly: { price: 15000, dollarPrice: 10 }, yearly: { price: 51000, dollarPrice: 34 } })).status).toBe(400);
  // Equal per month is allowed (no saving); more is not.
  expect((await put({ monthly: { price: 6000, dollarPrice: 5 }, quarterly: { price: 18000, dollarPrice: 15 }, yearly: { price: 72000, dollarPrice: 60 } })).status).toBe(200);

  const ok = await put({ monthly: { price: 7000, dollarPrice: 6 }, quarterly: { price: 18000, dollarPrice: 12 }, yearly: { price: 60000, dollarPrice: 40 } });
  expect(ok.status).toBe(200);
  expect(((await (await fetch(`${base}/perks/admin/prices`, { headers: A })).json()) as any).prices.yearly.price).toBe(60000);
  expect(((await (await fetch(`${base}/perks`)).json()) as any).perks.prices.quarterly).toEqual({ price: 18000, dollarPrice: 12 });
  expect((await db.collection("membershipprices").findOne({ key: "main" }))!.updatedBy).toBe("Ada");

  // Checkout charges the saved price.
  for (const [plan, kobo] of [["yearly", "6000000"], ["quarterly", "1800000"], ["monthly", "700000"]]) {
    const r = await fetch(`${base}/billing/pay/membership/${plan}/false`, { method: "POST", headers: U });
    expect(r.status).toBe(200);
    const call = paystackCalls.at(-1);
    expect(call.path).toBe("/transaction/initialize");
    expect(call.amount).toBe(kobo);
    expect(call.reference).toContain(`-membership-${plan}-`);
  }

  // Auto-renewal charges the saved price and a quarterly plan runs 3 more months.
  const { runSubscriptionExpiry } = await import("../src/routes/jobs/expiry");
  const end = new Date("2027-01-01T09:00:00Z");
  await db.collection("subscriptions").updateOne({ user: uid }, { $set: { cardAuthToken: "AUTH_x", membership: { plan: "quarterly", status: "Paid", autoRenew: true, endDate: end } } });
  const charged: any[] = [];
  await runSubscriptionExpiry({ charge: async (a) => { charged.push(a); return { status: true, data: { status: "success", reference: a.reference, amount: Number(a.amount), currency: "NGN" } }; } }, new Date("2027-01-01T12:00:00Z"));
  expect(charged).toEqual([{ amount: "1800000", email: "amaka@p.test", authorization_code: "AUTH_x", reference: expect.stringMatching(/^renew-/) }]);
  const sub: any = await db.collection("subscriptions").findOne({ user: uid });
  expect(new Date(sub.membership.endDate).toISOString()).toBe("2027-04-01T09:00:00.000Z");
  expect(sub.paymentHistory.at(-1)).toMatchObject({ amount: 18000, status: "paid" });
  await mongoose.disconnect();
});
