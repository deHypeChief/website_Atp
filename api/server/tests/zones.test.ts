import { test, expect, mock } from "bun:test";
import crypto from "crypto";
import mongoose from "mongoose";
import { Elysia } from "elysia";
import { jwt } from "@elysiajs/jwt";

const pay: Record<string, any> = {};
mock.module("../src/config/paystack.config", () => ({ default: {
  post: async (path: string, cfg: any) => ({ data: { status: true, data: { authorization_url: "https://pay.test/x", reference: cfg.reference } } }),
  get: async (path: string) => { const ref = decodeURIComponent(path.split("/").pop()!); if (pay.down) throw new Error("ECONNRESET"); const p = pay[ref] || { status: "abandoned" }; return { data: { status: true, data: { status: p.status, amount: p.amount ?? 0, reference: ref } } }; },
} }));
const mails: any[] = [];
mock.module("../src/config/nodemail.config", () => ({ default: { sendMail: async (m: any) => { mails.push(m); return {}; } }, transporter: { sendMail: async (m: any) => { mails.push(m); return {}; }, verify: async () => true } }));
process.env.PAYSTACK_SECRET_KEY = "sk_test_x";
process.env.CLOUDFLARE_R2_PUBLIC_URL = "https://img.test"; // photos must be ATP's own uploads

test("delivery prices by place, inactive vendors, payment alerts, proof photos", async () => {
  await mongoose.connect(`${process.env.TEST_MONGO_URL || "mongodb://127.0.0.1:27999"}/zz_zones`); await mongoose.connection.db!.dropDatabase(); await mongoose.connection.db!.collection("adminsecuritypolicies").insertOne({ key: "primary", requireTwoStep: false }); // admins in these tests sign in without two-step
  (await import("../src/routes/admin/policy.model")).forgetPolicy();
  const { default: store } = await import("../src/routes/store/plugin");
  const { default: webhook } = await import("../src/routes/webhook.");
  const { default: adminPlugin } = await import("../src/routes/admin/plugin");
  const { expireUnpaidOrders } = await import("../src/routes/store/service");
  const { checkInactiveVendors } = await import("../src/routes/vendor/service");
  const base = `http://localhost:${new Elysia().use(store).use(webhook).use(adminPlugin).listen(0).server!.port}`;
  const db = mongoose.connection.db!;
  const aid = new mongoose.Types.ObjectId(); await db.collection("admins").insertOne({ _id: aid, adminName: "Ada", adminEmail: "owner@atp.test", pin: "x", adminRole: "owner" });
  const sid = new mongoose.Types.ObjectId(); await db.collection("admins").insertOne({ _id: sid, adminName: "Sam", adminEmail: "s@atp.test", pin: "x", adminRole: "staff" });
  const uid = (await db.collection("users").insertOne({ fullName: "Amaka", username: "amaka", email: "amaka@p.test" })).insertedId;
  const sg = new Elysia().use(jwt({ name: "a", secret: "a" })).use(jwt({ name: "u", secret: "u" }))
    .get("/a/:id", ({ a, params }) => a.sign({ adminId: params.id })).get("/u/:id", ({ u, params }) => u.sign({ userId: params.id })).listen(0);
  const tok = async (p: string) => (await fetch(`http://localhost:${sg.server!.port}${p}`)).text();
  const H = (t: string) => ({ authorization: `Bearer ${t}`, "content-type": "application/json" });
  const A = H(await tok("/a/" + aid)), S = H(await tok("/a/" + sid)), U = H(await tok("/u/" + uid));
  const j = async (r: Response) => ({ status: r.status, ...(await r.json().catch(() => ({})) as any) });
  const req = (m: string, p: string, h: any, b?: any) => fetch(base + p, { method: m, headers: h, body: b === undefined ? undefined : JSON.stringify(b) }).then(j);
  const hook = (body: any, sig?: string) => { const raw = JSON.stringify(body); return fetch(`${base}/webhook/paystack`, { method: "POST", headers: { "content-type": "application/json", "x-paystack-signature": sig || crypto.createHmac("sha512", "sk_test_x").update(raw).digest("hex") }, body: raw }); };
  // An older site: only the single Abuja price is set.
  await db.collection("storesettings").insertOne({ key: "primary", abujaDeliveryFee: 3000, supportEmail: "team@atp.test" });
  expect((await req("GET", "/store/delivery-states", H(""))).states).toEqual(["FCT (Abuja)"]);

  // Prices by place: staff can't change them; owners can. Mistakes are caught.
  const zones = [{ state: "FCT (Abuja)", fee: 2500 }, { state: "Rivers", fee: 5000 }, { state: "Rivers", city: "Port Harcourt", fee: 4000, note: "Next day" }];
  expect((await req("PUT", "/store/admin/settings", S, { deliveryZones: zones })).status).toBe(403);
  expect((await req("PUT", "/store/admin/settings", A, { deliveryZones: [...zones, { state: "Rivers", city: "port harcourt", fee: 1 }] })).message).toContain("listed twice");
  expect((await req("PUT", "/store/admin/settings", A, { deliveryZones: [{ state: "Atlantis", fee: 1 }] })).status).toBe(400);
  const saved = await req("PUT", "/store/admin/settings", A, { deliveryZones: zones, nationwideDeliveryFee: 7000 });
  expect(saved.settings.deliveryZones.length).toBe(3); expect(saved.settings.abujaDeliveryFee).toBe(null);
  const areas = (await req("GET", "/store/delivery-states", H(""))).areas;
  expect(areas.length).toBe(37); expect(areas.find((a: any) => a.state === "Rivers").cities).toEqual(["Port Harcourt"]);
  const quote = async (state: string, city = "") => (await req("GET", `/store/delivery-options?subtotal=20000&state=${encodeURIComponent(state)}&city=${encodeURIComponent(city)}`, H(""))).options[0];
  expect(await quote("Rivers", "port harcourt")).toEqual({ method: "nationwide", label: "Delivery to Port Harcourt", fee: 4000, note: "Next day" });
  expect((await quote("Rivers", "Bonny")).fee).toBe(5000);
  expect((await quote("Kano")).fee).toBe(7000);
  expect((await quote("FCT (Abuja)")).fee).toBe(2500);

  // Checkout uses the city's price and keeps the city on the order.
  const cap = (await db.collection("products").insertOne({ name: "Cap", slug: "cap", price: 10000, stock: 10, images: [], active: true })).insertedId;
  const c = await req("POST", "/store/checkout", U, { items: [{ productId: String(cap), quantity: 1 }], delivery: { name: "Amaka", phone: "08031234567", address: "5 Aba Road, GRA", state: "Rivers", city: "Port Harcourt" } });
  expect(c.order.deliveryFee).toBe(4000); expect(c.order.delivery.city).toBe("Port Harcourt"); expect(c.order.total).toBe(14000);

  // A payment only the background check catches raises an alert and emails the owners.
  await db.collection("storeorders").updateOne({ _id: new mongoose.Types.ObjectId(c.order._id) }, { $set: { holdExpiresAt: new Date(0) } });
  pay[c.order.paymentReference] = { status: "success", amount: 1400000 };
  expect((await expireUnpaidOrders()).confirmed).toBe(1);
  expect(mails.some(m => m.to === "owner@atp.test" && m.subject.includes("aren't arriving"))).toBe(true);
  let today = await req("GET", "/admin/today", A);
  expect(today.alerts.map((a: any) => a.kind)).toContain("webhook_missed");
  // Paystack can't be reached: orders are kept, and owners hear about it.
  const c2 = await req("POST", "/store/checkout", U, { items: [{ productId: String(cap), quantity: 1 }], delivery: { name: "Amaka", phone: "08031234567", address: "5 Aba Road, GRA", state: "Kano" } });
  const c3 = await req("POST", "/store/checkout", U, { items: [{ productId: String(cap), quantity: 1 }], delivery: { name: "Amaka", phone: "08031234567", address: "5 Aba Road, GRA", state: "Kano" } });
  const c4 = await req("POST", "/store/checkout", U, { items: [{ productId: String(cap), quantity: 1 }], delivery: { name: "Amaka", phone: "08031234567", address: "5 Aba Road, GRA", state: "Kano" } });
  await db.collection("storeorders").updateMany({ status: "Awaiting payment" }, { $set: { holdExpiresAt: new Date(0) } });
  pay.down = true;
  expect((await expireUnpaidOrders()).expired).toBe(0);
  expect(await db.collection("storeorders").countDocuments({ status: "Awaiting payment" })).toBe(3);
  expect((await req("GET", "/admin/today", A)).alerts.map((a: any) => a.kind)).toContain("paystack_unreachable");
  pay.down = false;
  await expireUnpaidOrders();
  today = await req("GET", "/admin/today", A);
  expect(today.alerts.map((a: any) => a.kind)).not.toContain("paystack_unreachable");
  // A notification arriving again clears the "not arriving" alert; dismissing clears others.
  const c5 = await req("POST", "/store/checkout", U, { items: [{ productId: String(cap), quantity: 1 }], delivery: { name: "Amaka", phone: "08031234567", address: "5 Aba Road, GRA", state: "Kano" } });
  await hook({ event: "charge.success", data: { reference: c5.order.paymentReference, amount: 1700000 } });
  expect((await req("GET", "/admin/today", A)).alerts.length).toBe(0);
  // Three bad signatures within an hour raise an alert.
  for (let i = 0; i < 3; i++) expect((await hook({ event: "charge.success", data: {} }, "bad")).status).toBe(401);
  expect((await req("GET", "/admin/today", A)).alerts[0].kind).toBe("webhook_bad_signature");
  await req("POST", "/admin/alerts/webhook_bad_signature/dismiss", A);
  expect((await req("GET", "/admin/today", A)).alerts.length).toBe(0);

  // Problem reports: photos are required for faulty items, not for missing parcels.
  const oid = c.order._id;
  await db.collection("storeorders").updateOne({ _id: new mongoose.Types.ObjectId(oid) }, { $set: { status: "Delivered", deliveredAt: new Date() } });
  expect((await req("POST", `/store/orders/${oid}/complaints`, U, { type: "faulty", message: "The peak is torn on one side" })).message).toContain("photo");
  expect((await req("POST", `/store/orders/${oid}/complaints`, U, { type: "faulty", message: "The peak is torn on one side", photos: ["https://img.test/a.jpg"] })).message).toContain("replacement or a refund");
  const ok = await req("POST", `/store/orders/${oid}/complaints`, U, { type: "faulty", message: "The peak is torn on one side", photos: ["https://img.test/a.jpg", "http://not-https.test/b.jpg"], wants: "replacement" });
  expect(ok.complaint.photos).toEqual(["https://img.test/a.jpg"]);
  expect((await fetch(`${base}/store/uploads/proof`, { method: "POST" })).status).toBe(401);

  // Vendors who stop trading: warned a week before, then paused; not paused with orders to deliver.
  const day = 86400e3, now = Date.now();
  const quiet = (await db.collection("vendors").insertOne({ businessName: "Quiet Co", contactName: "Q", email: "q@v.test", phone: "1", password: "x", status: "approved", lastLoginAt: new Date(now - 100 * day), createdAt: new Date(now - 200 * day), tokenVersion: 0 })).insertedId;
  const soon = (await db.collection("vendors").insertOne({ businessName: "Soon Co", contactName: "S", email: "s@v.test", phone: "1", password: "x", status: "approved", lastLoginAt: new Date(now - 85 * day), createdAt: new Date(now - 200 * day) })).insertedId;
  const busy = (await db.collection("vendors").insertOne({ businessName: "Busy Co", contactName: "B", email: "b@v.test", phone: "1", password: "x", status: "approved", lastLoginAt: new Date(now - 120 * day), createdAt: new Date(now - 200 * day) })).insertedId;
  await db.collection("products").insertOne({ name: "Old racket", slug: "old", price: 1, stock: 1, images: [], active: true, vendor: quiet, updatedAt: new Date(now - 150 * day) });
  await db.collection("storeorders").insertOne({ orderNumber: "R-BUSY01", items: [{ name: "x", vendor: busy, quantity: 1 }], parts: [{ vendor: busy, status: "to_send" }], paymentStatus: "Paid", status: "Processing", paymentReference: "ATP-STORE-busy" });
  expect(await checkInactiveVendors()).toEqual({ warned: 1, paused: 1 });
  expect((await db.collection("vendors").findOne({ _id: quiet }) as any).status).toBe("suspended");
  expect((await db.collection("products").findOne({ vendor: quiet }) as any).active).toBe(false);
  expect((await db.collection("vendors").findOne({ _id: busy }) as any).status).toBe("approved");
  expect(mails.some(m => m.to === "team@atp.test" && m.subject.includes("Busy Co"))).toBe(true);
  expect(mails.some(m => m.to === "s@v.test" && m.subject.includes("paused soon"))).toBe(true);
  expect(await checkInactiveVendors()).toEqual({ warned: 0, paused: 0 });
  expect((await req("PUT", "/store/admin/settings", A, { vendorInactiveDays: 5 })).status).toBe(400);
  await mongoose.disconnect();
}, 60000);
