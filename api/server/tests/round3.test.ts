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
process.env.CLOUDFLARE_R2_PUBLIC_URL = "https://img.test"; // photos must be ATP's own uploads

test("round 3: owner decisions and security fixes", async () => {
  await mongoose.connect(`${process.env.TEST_MONGO_URL || "mongodb://127.0.0.1:27999"}/zz_round3`); await mongoose.connection.db!.dropDatabase(); await mongoose.connection.db!.collection("adminsecuritypolicies").insertOne({ key: "primary", requireTwoStep: false }); // admins in these tests sign in without two-step
  const { default: store } = await import("../src/routes/store/plugin");
  const { default: webhook } = await import("../src/routes/webhook.");
  const { default: vendor } = await import("../src/routes/vendor/plugin");
  const { default: vendorAdmin } = await import("../src/routes/vendor/admin");
  const { default: adminPlugin } = await import("../src/routes/admin/plugin");
  const { default: userPlugin } = await import("../src/routes/user/plugin");
  const { default: User } = await import("../src/routes/user/model");
  const base = `http://localhost:${new Elysia().use(store).use(webhook).use(vendor).use(vendorAdmin).use(adminPlugin).use(userPlugin).listen(0).server!.port}`;
  const db = mongoose.connection.db!;
  const aid = new mongoose.Types.ObjectId(); await db.collection("admins").insertOne({ _id: aid, adminName: "Ada", adminEmail: "a@a.test", pin: "x", adminRole: "owner" });
  const fid = new mongoose.Types.ObjectId(); await db.collection("admins").insertOne({ _id: fid, adminName: "Fola", adminEmail: "f@a.test", pin: "x", adminRole: "finance" });
  const sid = new mongoose.Types.ObjectId(); await db.collection("admins").insertOne({ _id: sid, adminName: "Sam", adminEmail: "s@a.test", pin: "x", adminRole: "staff" });
  const buyer: any = await User.create({ username: "amaka", email: "amaka@p.test", fullName: "Amaka", password: "Correct-horse1" });
  const uid = buyer._id;
  await db.collection("subscriptions").insertOne({ user: uid, membership: { status: "Paid", plan: "yearly", endDate: new Date(Date.now() + 30 * 86400e3) } });
  const sg = new Elysia().use(jwt({ name: "a", secret: "a" })).use(jwt({ name: "u", secret: "u" }))
    .get("/a/:id", ({ a, params }) => a.sign({ adminId: params.id })).get("/u/:id", ({ u, params }) => u.sign({ userId: params.id })).listen(0);
  const tok = async (p: string) => (await fetch(`http://localhost:${sg.server!.port}${p}`)).text();
  const H = (t: string) => ({ authorization: `Bearer ${t}`, "content-type": "application/json" });
  const A = H(await tok("/a/" + aid)), F = H(await tok("/a/" + fid)), S = H(await tok("/a/" + sid)), U = H(await tok("/u/" + uid));
  const j = async (r: Response) => ({ status: r.status, ...(await r.json().catch(() => ({})) as any) });
  const req = (m: string, p: string, h: any, b?: any) => fetch(base + p, { method: m, headers: h, body: b === undefined ? undefined : JSON.stringify(b) }).then(j);
  const pay = async (order: any, naira: number) => { const raw = JSON.stringify({ event: "charge.success", data: { reference: order.paymentReference, amount: naira * 100 } }); await fetch(`${base}/webhook/paystack`, { method: "POST", headers: { "content-type": "application/json", "x-paystack-signature": crypto.createHmac("sha512", "sk_test_x").update(raw).digest("hex") }, body: raw }); };
  const refundEvent = async (order: any, event: string, naira: number) => { const raw = JSON.stringify({ event, data: { transaction_reference: order.paymentReference, amount: naira * 100 } }); await fetch(`${base}/webhook/paystack`, { method: "POST", headers: { "content-type": "application/json", "x-paystack-signature": crypto.createHmac("sha512", "sk_test_x").update(raw).digest("hex") }, body: raw }); };
  await db.collection("storesettings").insertOne({ key: "primary", abujaDeliveryFee: 3000, nationwideDeliveryFee: 6000, collectionEnabled: true, supportEmail: "team@atp.test", returnsNote: "Faulty or not as described? Return it within 30 days of delivery for a refund. Unworn items can be exchanged within 7 days." });

  // Player sign-in locks after 8 wrong passwords, even for the right one, for 15 minutes.
  for (let i = 0; i < 8; i++) expect((await req("POST", "/signUser", H(""), { email: "amaka@p.test", password: "wrong" })).status).toBe(400);
  expect((await req("POST", "/signUser", H(""), { email: "amaka@p.test", password: "Correct-horse1" })).status).toBe(429);
  await User.updateOne({ _id: uid }, { $set: { lockedUntil: null } });
  expect((await req("POST", "/signUser", H(""), { email: "amaka@p.test", password: "Correct-horse1" })).status).toBe(200);
  expect((await User.findById(uid).lean() as any).loginFails).toBe(0);

  // Returns note: the old wording is replaced by the owner's; the report window is a setting.
  expect((await req("GET", "/store/settings", H(""))).settings.returnsNote).toContain("replacement or a full refund");
  expect((await req("PUT", "/store/admin/settings", A, { problemReportDays: 0 })).status).toBe(400);
  expect((await req("PUT", "/store/admin/settings", A, { problemReportDays: 14 })).settings.problemReportDays).toBe(14);

  // Products: one of ATP's own, two vendors' (approved, live).
  const own = (await db.collection("products").insertOne({ name: "ATP Cap", slug: "cap", price: 10000, stock: 10, images: [], active: true })).insertedId;
  const v1 = (await db.collection("vendors").insertOne({ businessName: "Net Gains", contactName: "Chidi", email: "chidi@net.test", phone: "08031112222", password: "x", status: "approved" })).insertedId;
  const v2 = (await db.collection("vendors").insertOne({ businessName: "Court Kings", contactName: "Bola", email: "bola@ck.test", phone: "08035556666", password: "x", status: "approved" })).insertedId;
  const r1 = (await db.collection("products").insertOne({ name: "Racket", slug: "racket", price: 60000, vendorPrice: 50000, stock: 5, images: [], active: true, vendor: v1, review: { status: "approved" } })).insertedId;
  const g2 = (await db.collection("products").insertOne({ name: "Grip pack", slug: "grips", price: 5000, vendorPrice: 3500, stock: 5, images: [], active: true, vendor: v2, review: { status: "approved" } })).insertedId;
  const pub = (await req("GET", "/store/products", H(""))).products;
  expect(pub.find((p: any) => p.slug === "cap").memberPriceApplies).toBe(true);
  expect(pub.find((p: any) => p.slug === "racket").memberPriceApplies).toBe(false);
  expect(JSON.stringify(pub)).not.toContain("vendorPrice");
  expect((await req("GET", "/store/delivery-states", H(""))).states.length).toBe(37);

  // Fee follows the state; Premium 10% only on ATP's own cap: 10,000 -> 9,000; racket full 60,000; Lagos fee 6,000.
  const dl = (state: string) => ({ name: "Amaka", phone: "08031234567", address: "4 Marina, Lagos Island", state });
  const c1 = await req("POST", "/store/checkout", U, { items: [{ productId: String(own), quantity: 1 }, { productId: String(r1), quantity: 1 }], delivery: dl("Lagos") });
  expect(c1.order.deliveryMethod).toBe("nationwide"); expect(c1.order.deliveryFee).toBe(6000); expect(c1.order.total).toBe(75000);
  expect(c1.order.delivery.state).toBe("Lagos");
  const c2 = await req("POST", "/store/checkout", U, { items: [{ productId: String(own), quantity: 1 }], delivery: dl("FCT (Abuja)") });
  expect(c2.order.deliveryFee).toBe(3000);
  const c3 = await req("POST", "/store/checkout", U, { items: [{ productId: String(own), quantity: 1 }], delivery: { ...dl(""), address: "" }, deliveryMethod: "collection" });
  expect(c3.order.deliveryFee).toBe(0);
  // A fourth unpaid order is refused.
  const c4 = await req("POST", "/store/checkout", U, { items: [{ productId: String(own), quantity: 1 }], delivery: dl("Kano") });
  expect(c4.status).toBe(429); expect(c4.message).toContain("unpaid");

  // Pay a two-vendor order: racket (v1) + grips (v2).
  await db.collection("storeorders").updateMany({ _id: { $in: [c2.order._id, c3.order._id].map((x: string) => new mongoose.Types.ObjectId(x)) } }, { $set: { holdExpiresAt: new Date(0) } });
  const c5 = await req("POST", "/store/checkout", U, { items: [{ productId: String(r1), quantity: 1 }, { productId: String(g2), quantity: 2 }], delivery: dl("FCT (Abuja)") });
  expect(c5.order.total).toBe(73000);
  await pay(c5.order, 73000);
  const oid = c5.order._id;

  // Court Kings can't supply the grips: refund just those. Finance only.
  expect((await req("POST", `/store/admin/orders/${oid}/refund-item`, S, { index: 1, quantity: 2, reason: "Vendor out of stock" })).status).toBe(403);
  expect((await req("POST", `/store/admin/orders/${oid}/refund-item`, F, { index: 1, quantity: 3, reason: "Vendor out of stock" })).message).toContain("Choose 1 to 2");
  const ri = await req("POST", `/store/admin/orders/${oid}/refund-item`, F, { index: 1, quantity: 2, reason: "Vendor out of stock" });
  expect(ri.amount).toBe(10000);
  expect(calls.filter(c => c.path === "/refund").at(-1).amount).toBe(1000000);
  expect(mails.some(m => m.to === "bola@ck.test" && m.subject.includes("item cancelled") && m.html.includes("don't bring"))).toBe(true);
  expect((await db.collection("products").findOne({ _id: g2 }) as any).stock).toBe(5);
  let o: any = await db.collection("storeorders").findOne({ _id: new mongoose.Types.ObjectId(oid) });
  expect(o.parts.find((p: any) => String(p.vendor) === String(v2)).status).toBe("cancelled");
  expect(await db.collection("notifications").countDocuments({ title: `Refund for part of order ${o.orderNumber}` })).toBe(1);
  // Paystack confirms the item refund: the order stays paid.
  await refundEvent(c5.order, "refund.processed", 10000);
  o = await db.collection("storeorders").findOne({ _id: o._id });
  expect(o.itemRefunds[0].status).toBe("processed"); expect(o.paymentStatus).toBe("Paid");
  // Net Gains brings the racket to ATP; ATP checks it and they're owed (Court Kings' part is cancelled).
  await db.collection("vendors").updateOne({ _id: v1 }, { $set: { tokenVersion: 0 } });
  const vs = new Elysia().use(jwt({ name: "v", secret: "u:vendor" })).get("/v/:id", ({ v, params }) => v.sign({ vendorId: params.id, v: 0, kind: "vendor" })).listen(0);
  const V1 = H(await (await fetch(`http://localhost:${vs.server!.port}/v/${v1}`)).text());
  expect((await req("POST", `/vendor/orders/${oid}/have-it`, V1, {})).status).toBe(200);
  // A failed check sends it back for a replacement; the clock restarts.
  expect((await req("POST", `/store/admin/orders/${oid}/parts/${v1}/check`, S, { ok: false })).status).toBe(400);
  expect((await req("POST", `/store/admin/orders/${oid}/parts/${v1}/check`, S, { ok: false, note: "Frame cracked", failAction: "refund" })).status).toBe(403);
  expect((await req("POST", `/store/admin/orders/${oid}/parts/${v1}/check`, S, { ok: false, note: "Frame cracked" })).message).toContain("replacement");
  expect(mails.some(m => m.to === "chidi@net.test" && m.subject.includes("didn't pass"))).toBe(true);
  expect(await db.collection("vendorpayables").countDocuments({})).toBe(0);
  expect((await req("POST", `/store/admin/orders/${oid}/parts/${v1}/check`, S, { ok: true, note: "Replacement fine" })).status).toBe(200);
  const owed = await db.collection("vendorpayables").find({}).toArray();
  expect(owed.length).toBe(1); expect(String(owed[0].vendor)).toBe(String(v1)); expect(owed[0].amount).toBe(50000);
  expect((await req("PUT", `/store/admin/orders/${oid}/status`, S, { status: "Shipped" })).status).toBe(200);
  // The buyer can't confirm while a problem report is open.
  const comp = await req("POST", `/store/orders/${oid}/complaints`, U, { type: "not_received", message: "Courier says delivered but nothing here" });
  expect((await req("POST", `/store/orders/${oid}/received`, U)).message).toContain("open problem report");
  await req("PUT", `/store/admin/complaints/${comp.complaint._id}`, A, { status: "resolved", resolution: "Found it with the gateman", outcome: "no_action" });
  // Staff confirm for the buyer after a call; that closes the order.
  expect((await req("POST", `/store/admin/orders/${oid}/received`, S, { note: "Called Amaka" })).message).toContain("received");
  o = await db.collection("storeorders").findOne({ _id: o._id });
  expect(o.receivedBy).toBe("Sam"); expect(o.status).toBe("Delivered");

  // Full refund after the item refund sends back only what's left: 73,000 - 10,000.
  const full = await req("POST", `/store/admin/orders/${oid}/refund`, A, { reason: "Racket warped", restock: false });
  expect(full.status).toBe(200);
  expect(calls.filter(c => c.path === "/refund").at(-1).amount).toBe(6300000);
  expect((await db.collection("vendorpayables").findOne({ vendor: v1 }) as any).status).toBe("cancelled");

  // Report window: 14 days. A delivered order 20 days ago can't get a "faulty" report.
  const c6 = await req("POST", "/store/checkout", U, { items: [{ productId: String(own), quantity: 1 }], delivery: dl("FCT (Abuja)") });
  await pay(c6.order, 12000);
  await db.collection("storeorders").updateOne({ _id: new mongoose.Types.ObjectId(c6.order._id) }, { $set: { status: "Delivered", deliveredAt: new Date(Date.now() - 20 * 86400e3) } });
  expect((await req("POST", `/store/orders/${c6.order._id}/complaints`, U, { type: "faulty", message: "Stitching came apart on the peak", photos: ["https://img.test/proof.jpg"], wants: "refund" })).message).toContain("within 14 days");

  // Required two-step: an owner without it can't turn the rule on; Finance can't change it.
  expect((await req("PUT", "/admin/security/policy", F, { requireTwoStep: true })).status).toBe(403);
  expect((await req("PUT", "/admin/security/policy", A, { requireTwoStep: true })).message).toContain("yourself first");
  await db.collection("admins").updateOne({ _id: aid }, { $set: { totpEnabled: true } });
  expect((await req("PUT", "/admin/security/policy", A, { requireTwoStep: true })).requireTwoStep).toBe(true);
  // Every admin without two-step (Staff included) is limited to setting it up.
  expect((await req("GET", "/store/admin/overview", F)).status).toBe(403);
  const sec = await req("GET", "/admin/security", F);
  expect(sec.mustSetUpTwoStep).toBe(true);
  expect((await req("POST", "/admin/security/two-step/setup", F)).secret).toBeTruthy();
  expect((await req("GET", "/store/admin/overview", S)).status).toBe(403);
  expect((await req("GET", "/store/admin/overview", A)).status).toBe(200);
  await mongoose.disconnect();
}, 60000);
