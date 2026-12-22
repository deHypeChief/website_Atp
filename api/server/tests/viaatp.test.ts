import { test, expect, mock } from "bun:test";
import crypto from "crypto";
import mongoose from "mongoose";
import { Elysia } from "elysia";
import { jwt } from "@elysiajs/jwt";

const calls: any[] = [];
mock.module("../src/config/paystack.config", () => ({ default: {
  post: async (path: string, cfg: any) => { calls.push({ path, ...cfg }); if (path === "/refund") return { data: { status: true, data: { status: "pending" } } }; return { data: { status: true, data: { authorization_url: "https://pay.test/x", reference: cfg.reference } } }; },
  get: async () => ({ data: { status: true, data: { status: "abandoned", amount: 0 } } }),
} }));
const mails: any[] = [];
mock.module("../src/config/nodemail.config", () => ({ default: { sendMail: async (m: any) => { mails.push(m); return {}; } }, transporter: { sendMail: async (m: any) => { mails.push(m); return {}; }, verify: async () => true } }));
process.env.PAYSTACK_SECRET_KEY = "sk_test_x";

test("vendor deadlines: 24h confirm, reminders, late alert, failed check refunds", async () => {
  await mongoose.connect(`${process.env.TEST_MONGO_URL || "mongodb://127.0.0.1:27999"}/zz_viaatp`); await mongoose.connection.db!.dropDatabase(); await mongoose.connection.db!.collection("adminsecuritypolicies").insertOne({ key: "primary", requireTwoStep: false }); // admins in these tests sign in without two-step
  (await import("../src/routes/admin/policy.model")).forgetPolicy();
  const { default: store } = await import("../src/routes/store/plugin");
  const { default: webhook } = await import("../src/routes/webhook.");
  const { runVendorDeadlines } = await import("../src/routes/store/service");
  const base = `http://localhost:${new Elysia().use(store).use(webhook).listen(0).server!.port}`;
  const db = mongoose.connection.db!;
  const aid = new mongoose.Types.ObjectId(); await db.collection("admins").insertOne({ _id: aid, adminName: "Ada", adminEmail: "o@atp.test", pin: "x", adminRole: "owner" });
  const uid = (await db.collection("users").insertOne({ fullName: "Amaka", username: "amaka", email: "amaka@p.test" })).insertedId;
  const sg = new Elysia().use(jwt({ name: "a", secret: "a" })).use(jwt({ name: "u", secret: "u" }))
    .get("/a/:id", ({ a, params }) => a.sign({ adminId: params.id })).get("/u/:id", ({ u, params }) => u.sign({ userId: params.id })).listen(0);
  const tok = async (p: string) => (await fetch(`http://localhost:${sg.server!.port}${p}`)).text();
  const H = (t: string) => ({ authorization: `Bearer ${t}`, "content-type": "application/json" });
  const A = H(await tok("/a/" + aid)), U = H(await tok("/u/" + uid));
  const j = async (r: Response) => ({ status: r.status, ...(await r.json().catch(() => ({})) as any) });
  const req = (m: string, p: string, h: any, b?: any) => fetch(base + p, { method: m, headers: h, body: b === undefined ? undefined : JSON.stringify(b) }).then(j);
  const pay = async (order: any) => { const raw = JSON.stringify({ event: "charge.success", data: { reference: order.paymentReference, amount: order.total * 100 } }); await fetch(`${base}/webhook/paystack`, { method: "POST", headers: { "content-type": "application/json", "x-paystack-signature": crypto.createHmac("sha512", "sk_test_x").update(raw).digest("hex") }, body: raw }); };
  await db.collection("storesettings").insertOne({ key: "primary", abujaDeliveryFee: 3000, supportEmail: "team@atp.test", vendorDropoffNote: "ATP desk" });
  const v1 = (await db.collection("vendors").insertOne({ businessName: "Net Gains", contactName: "Chidi", email: "chidi@net.test", phone: "0803", password: "x", status: "approved" })).insertedId;
  const r1 = (await db.collection("products").insertOne({ name: "Racket", slug: "racket", price: 60000, vendorPrice: 50000, stock: 5, images: [], active: true, vendor: v1, review: { status: "approved" } })).insertedId;
  const dl = { name: "Amaka", phone: "08031234567", address: "12 Court Road, Wuse", state: "FCT (Abuja)" };
  const buy = async () => { const c = await req("POST", "/store/checkout", U, { items: [{ productId: String(r1), quantity: 1 }], delivery: dl }); await pay(c.order); return c.order; };
  const setPart = (id: string, set: any) => db.collection("storeorders").updateOne({ _id: new mongoose.Types.ObjectId(id) }, { $set: Object.fromEntries(Object.entries(set).map(([k, v]) => [`parts.0.${k}`, v])) });

  // Not confirmed in 24 hours: the buyer gets everything back, delivery included, and the vendor is told.
  const o1 = await buy();
  await setPart(o1._id, { dueFrom: new Date(Date.now() - 25 * 3600e3) });
  expect((await runVendorDeadlines()).refunded).toBe(1);
  let o: any = await db.collection("storeorders").findOne({ _id: new mongoose.Types.ObjectId(o1._id) });
  expect(o.itemRefunds[0].amount).toBe(60000); expect(o.refund.amount).toBe(3000); expect(o.status).toBe("Cancelled");
  expect(mails.some(m => m.to === "chidi@net.test" && m.subject.includes("item cancelled"))).toBe(true);

  // Confirmed but not brought: a reminder after 2 working days, an alert to ATP after 3, once each.
  const o2 = await buy();
  const now = new Date();
  // Calendar days now, weekends included: nothing at 47 hours, a reminder after 2 days.
  await setPart(o2._id, { confirmedAt: new Date(), dueFrom: new Date(now.getTime() - 47 * 3600e3) });
  expect((await runVendorDeadlines()).reminded).toBe(0);
  let start = new Date(now.getTime() - 2 * 864e5 - 3600e3);
  await setPart(o2._id, { confirmedAt: new Date(), dueFrom: start });
  expect((await runVendorDeadlines()).reminded).toBe(1);
  expect(mails.some(m => m.to === "chidi@net.test" && m.subject.includes("Reminder"))).toBe(true);
  start = new Date(now.getTime() - 3 * 864e5 - 3600e3);
  await setPart(o2._id, { dueFrom: start });
  expect((await runVendorDeadlines()).late).toBe(1);
  expect(mails.some(m => m.to === "team@atp.test" && m.subject.includes("Vendor late"))).toBe(true);
  expect(await runVendorDeadlines()).toEqual({ refunded: 0, reminded: 0, late: 0 });

  // A failed check with "refund the buyer": the buyer is refunded and nothing is owed.
  const fail = await req("POST", `/store/admin/orders/${o2._id}/parts/${v1}/check`, A, { ok: false, note: "Fake strings", failAction: "refund" });
  expect(fail.message).toContain("refunded");
  o = await db.collection("storeorders").findOne({ _id: new mongoose.Types.ObjectId(o2._id) });
  expect(o.status).toBe("Cancelled"); expect(o.parts[0].status).toBe("cancelled");
  expect(await db.collection("vendorpayables").countDocuments({})).toBe(0);
  await mongoose.disconnect();
}, 60000);
