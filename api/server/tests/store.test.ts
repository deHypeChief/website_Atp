import { test, expect, mock } from "bun:test";
import crypto from "crypto";
import mongoose from "mongoose";
import { Elysia } from "elysia";
import { jwt } from "@elysiajs/jwt";

const calls: any[] = []; const pay: Record<string, { status: string, amount?: number }> = {};
mock.module("../src/config/paystack.config", () => ({ default: {
  post: async (path: string, cfg: any) => { calls.push({ path, ...cfg }); if (path === "/refund") return { data: { status: true, data: { status: "pending" } } }; return { data: { status: true, data: { authorization_url: "https://pay.test/x", reference: cfg.reference } } }; },
  get: async (path: string) => { const ref = decodeURIComponent(path.split("/").pop()!); const p = pay[ref] || { status: "abandoned" }; return { data: { status: true, data: { status: p.status, amount: p.amount ?? 0, reference: ref } } }; },
} }));
const mails: any[] = [];
mock.module("../src/config/nodemail.config", () => ({ default: { sendMail: async (m: any) => { mails.push(m); return {}; } }, transporter: { sendMail: async (m: any) => { mails.push(m); return {}; }, verify: async () => true } }));
process.env.PAYSTACK_SECRET_KEY = "sk_test_x";
process.env.CLOUDFLARE_R2_PUBLIC_URL = "https://img.test"; // photos must be ATP's own uploads

test("store hardening", async () => {
  await mongoose.connect(`${process.env.TEST_MONGO_URL || "mongodb://127.0.0.1:27999"}/zz_store`); await mongoose.connection.db!.dropDatabase(); await mongoose.connection.db!.collection("adminsecuritypolicies").insertOne({ key: "primary", requireTwoStep: false }); // admins in these tests sign in without two-step
  (await import("../src/routes/admin/policy.model")).forgetPolicy();
  const { default: store } = await import("../src/routes/store/plugin");
  const { default: webhook } = await import("../src/routes/webhook.");
  const svc = await import("../src/routes/store/service");
  const { readStock } = await import("../src/routes/store/stock");
  const base = `http://localhost:${new Elysia().use(store).use(webhook).listen(0).server!.port}`;
  const db = mongoose.connection.db!;
  const aid = new mongoose.Types.ObjectId(); await db.collection("admins").insertOne({ _id: aid, adminName: "Ada", adminEmail: "a@a.test", pin: "x", adminRole: "admin" });
  const uid = (await db.collection("users").insertOne({ fullName: "Amaka", username: "amaka", email: "amaka@p.test" })).insertedId;
  const u2 = (await db.collection("users").insertOne({ fullName: "Bayo", username: "bayo", email: "bayo@p.test" })).insertedId;
  const sg = new Elysia().use(jwt({ name: "a", secret: "a" })).use(jwt({ name: "u", secret: "u" }))
    .get("/a", ({ a }) => a.sign({ adminId: String(aid) })).get("/u/:id", ({ u, params }) => u.sign({ userId: params.id })).listen(0);
  const tok = async (p: string) => (await fetch(`http://localhost:${sg.server!.port}${p}`)).text();
  const A = { authorization: `Bearer ${await tok("/a")}`, "content-type": "application/json" };
  const U = { authorization: `Bearer ${await tok("/u/" + uid)}`, "content-type": "application/json" };
  const U2 = { authorization: `Bearer ${await tok("/u/" + u2)}`, "content-type": "application/json" };
  const j = async (r: Response) => ({ status: r.status, ...(await r.json() as any) });
  const post = (p: string, b: any, h: any = U) => fetch(base + p, { method: "POST", headers: h, body: JSON.stringify(b) }).then(j);
  const put = (p: string, b: any, h: any = A) => fetch(base + p, { method: "PUT", headers: h, body: JSON.stringify(b) }).then(j);
  const get = (p: string, h: any = U) => fetch(base + p, { headers: h }).then(j);

  // No delivery set up: checkout refuses.
  const shoe = await j(await fetch(`${base}/store/admin/products`, { method: "POST", headers: A, body: JSON.stringify({ name: "Court Shoe", description: "x", price: 40000, sizes: ["42", "43"], colors: [{ name: "White" }], variants: [{ size: "42", color: "White", stock: 1 }, { size: "43", color: "White", stock: 2 }] }) }));
  expect(shoe.product.stock).toBe(3); expect(shoe.product.colors[0].stock).toBe(3);
  const pid = shoe.product._id;
  const line = (size = "42", quantity = 1) => ({ productId: pid, quantity, size, color: "White" });
  const dlv = { name: "Amaka O", phone: "08031234567", address: "12 Court Road, Wuse 2, Abuja", state: "FCT (Abuja)" };
  expect((await post("/store/checkout", { items: [line()], delivery: dlv, deliveryMethod: "abuja" })).status).toBe(409);

  // Delivery options.
  expect((await put("/store/admin/settings", { abujaDeliveryFee: "2500.5" })).status).toBe(400);
  await put("/store/admin/settings", { abujaDeliveryFee: 3000, freeAbujaDeliveryOver: 80000, collectionEnabled: true, collectionNote: "Wuse courts" });
  expect((await get("/store/delivery-options?subtotal=40000&state=FCT%20(Abuja)")).options.map((o: any) => [o.method, o.fee])).toEqual([["abuja", 3000], ["collection", 0]]);
  expect((await get("/store/delivery-options?subtotal=80000&state=FCT%20(Abuja)")).options[0].fee).toBe(0);
  expect((await get("/store/delivery-options?subtotal=40000")).options.map((o: any) => o.method)).toEqual(["collection"]);

  // Checkout validation.
  expect((await post("/store/checkout", { items: [line()], delivery: { ...dlv, state: "" } })).message).toContain("Choose the state");
  expect((await post("/store/checkout", { items: [line()], delivery: { ...dlv, state: "Lagos" } })).message).toContain("don't deliver to Lagos");
  expect((await post("/store/checkout", { items: [line()], delivery: { ...dlv, address: "" }, deliveryMethod: "abuja" })).message).toContain("address");
  expect((await post("/store/checkout", { items: [line()], delivery: { ...dlv, phone: "123" }, deliveryMethod: "abuja" })).message).toContain("phone");
  expect((await post("/store/checkout", { items: [line("42", 2)], delivery: dlv, deliveryMethod: "abuja" })).message).toContain("Only 1 Court Shoe in size 42");

  // Checkout holds stock and adds delivery.
  const c1 = await post("/store/checkout", { items: [line()], delivery: dlv, deliveryMethod: "abuja" });
  expect(c1.status).toBe(200); expect(c1.order.total).toBe(43000); expect(c1.order.deliveryFee).toBe(3000);
  expect(c1.order.orderNumber).toMatch(/^R-[A-HJ-NP-Z2-9]{6}$/);
  expect(calls.at(-1).amount).toBe("4300000");
  // A product with no price never reaches buyers.
  await db.collection("products").insertOne({ name: "Free Thing", slug: "free-thing", price: 0, stock: 5, active: true, images: [] });
  const listed = (await j(await fetch(`${base}/store/products`))).products;
  expect(listed.some((x: any) => x.slug === "free-thing")).toBe(false);
  expect((await fetch(`${base}/store/products/free-thing`)).status).toBe(404);
  expect(listed.every((x: any) => x.shipsWithinDays === 1)).toBe(true);
  let p: any = await db.collection("products").findOne({ _id: new mongoose.Types.ObjectId(pid) });
  expect([p.stock, p.colors[0].stock, p.variants[0].stock, p.variants[1].stock]).toEqual([2, 2, 0, 2]);
  // Someone else can't buy the held last size 42.
  expect((await post("/store/checkout", { items: [line()], delivery: dlv, deliveryMethod: "abuja" }, U2)).message).toContain("sold out");
  // Collection has no fee and needs no address.
  const c2 = await post("/store/checkout", { items: [line("43")], delivery: { ...dlv, address: "" }, deliveryMethod: "collection" }, U2);
  expect(c2.order.total).toBe(40000);

  // Webhook confirms the payment even if the buyer never returns; signature checked on the raw body.
  const ref1 = c1.order.paymentReference;
  const hook = (payload: any, raw?: string, sig?: string) => { const body = raw ?? JSON.stringify(payload); return fetch(`${base}/webhook/paystack`, { method: "POST", headers: { "content-type": "application/json", "x-paystack-signature": sig ?? crypto.createHmac("sha512", "sk_test_x").update(body).digest("hex") }, body }); };
  const raw1 = `{ "event" : "charge.success", "data" : { "reference" : "${ref1}", "amount" : 4300000.0, "customer" : { "email" : "amaka@p.test" } } }`;
  expect((await hook(null, raw1)).status).toBe(200);
  let o: any = await db.collection("storeorders").findOne({ paymentReference: ref1 });
  expect([o.paymentStatus, o.status, o.stockHeld]).toEqual(["Paid", "Processing", true]);
  expect((await hook(null, raw1)).status).toBe(200); // duplicate: nothing changes
  expect(await db.collection("notifications").countDocuments({ title: `Order ${o.orderNumber} confirmed` })).toBe(1);
  expect((await hook({ event: "charge.success", data: { reference: ref1 } }, undefined, "bad")).status).toBe(401);
  expect((await get(`/store/orders/${o._id}/verify?reference=${ref1}`)).message).toBe("Payment already confirmed");

  // Verify: abandoned is not a failure; failed releases stock.
  pay[c2.order.paymentReference] = { status: "abandoned" };
  expect((await get(`/store/orders/${c2.order._id}/verify?reference=${c2.order.paymentReference}`, U2)).status).toBe(202);
  pay[c2.order.paymentReference] = { status: "failed" };
  expect((await get(`/store/orders/${c2.order._id}/verify?reference=${c2.order.paymentReference}`, U2)).status).toBe(400);
  p = await db.collection("products").findOne({ _id: new mongoose.Types.ObjectId(pid) });
  expect(p.variants[1].stock).toBe(2);

  // Expiry: a hold that runs out returns stock; a missed payment is honoured.
  const c3 = await post("/store/checkout", { items: [line("43", 2)], delivery: dlv, deliveryMethod: "abuja" }, U2);
  const c4ref = (await post("/store/checkout", { items: [line("43")], delivery: dlv, deliveryMethod: "abuja" })).status; expect(c4ref).toBe(409); // both 43s held
  await db.collection("storeorders").updateOne({ _id: new mongoose.Types.ObjectId(c3.order._id) }, { $set: { holdExpiresAt: new Date(Date.now() - 60000) } });
  pay[c3.order.paymentReference] = { status: "abandoned" };
  expect(await svc.expireUnpaidOrders()).toMatchObject({ expired: 1 });
  p = await db.collection("products").findOne({ _id: new mongoose.Types.ObjectId(pid) });
  expect(p.variants[1].stock).toBe(2);
  // ...the buyer then pays late, but someone else has bought one 43: the rest sold, so refund.
  const c5 = await post("/store/checkout", { items: [line("43")], delivery: dlv, deliveryMethod: "abuja" });
  expect(c5.status).toBe(200);
  const late = await hook({ event: "charge.success", data: { reference: c3.order.paymentReference, amount: 8000000, customer: { email: "bayo@p.test" } } });
  expect(late.status).toBe(200);
  o = await db.collection("storeorders").findOne({ paymentReference: c3.order.paymentReference });
  expect([o.paymentStatus, o.status, o.refund.status]).toEqual(["Paid", "Cancelled", "pending"]);
  expect(calls.filter(c => c.path === "/refund").at(-1).transaction).toBe(c3.order.paymentReference);
  await hook({ event: "refund.processed", data: { transaction_reference: c3.order.paymentReference, amount: 8000000 } });
  o = await db.collection("storeorders").findOne({ paymentReference: c3.order.paymentReference });
  expect([o.paymentStatus, o.refund.status]).toEqual(["Refunded", "processed"]);
  // Missed webhook, payment found by the background check.
  await db.collection("storeorders").updateOne({ _id: new mongoose.Types.ObjectId(c5.order._id) }, { $set: { holdExpiresAt: new Date(Date.now() - 60000) } });
  pay[c5.order.paymentReference] = { status: "success", amount: 4300000 };
  expect(await svc.expireUnpaidOrders()).toMatchObject({ confirmed: 1 });
  o = await db.collection("storeorders").findOne({ _id: new mongoose.Types.ObjectId(c5.order._id) });
  expect(o.paymentStatus).toBe("Paid");

  // Admin: shipping, delivery, cancel with refund.
  const oid = String((await db.collection("storeorders").findOne({ paymentReference: ref1 }))!._id);
  expect((await put(`/store/admin/orders/${oid}/status`, { status: "Cancelled" })).status).toBe(400);
  expect((await put(`/store/admin/orders/${oid}/status`, { status: "Shipped" })).order.status).toBe("Shipped");
  expect((await put(`/store/admin/orders/${oid}/status`, { status: "Delivered" })).order.deliveredAt).toBeTruthy();
  expect(mails.some(m => m.subject.includes("delivered"))).toBe(true);
  const c5id = c5.order._id;
  expect((await post(`/store/admin/orders/${c5id}/cancel`, { reason: "" }, A)).status).toBe(400);
  const cancel = await post(`/store/admin/orders/${c5id}/cancel`, { reason: "Damaged in our store", restock: true }, A);
  expect([cancel.status, cancel.order.status, cancel.order.refund.status]).toEqual([200, "Cancelled", "pending"]);
  p = await db.collection("products").findOne({ _id: new mongoose.Types.ObjectId(pid) });
  expect(p.variants[1].stock).toBe(2);
  expect((await post(`/store/admin/orders/${c5id}/cancel`, { reason: "again" }, A)).status).toBe(400);

  // Complaints.
  const cp = await post(`/store/orders/${oid}/complaints`, { type: "faulty", message: "The sole came off after two days.", photos: ["https://img.test/proof.jpg"], wants: "refund" });
  expect(cp.complaint.wants).toBe("refund");
  expect(cp.status).toBe(201);
  const days = (new Date(cp.complaint.respondBy).getTime() - new Date(cp.complaint.acknowledgedAt).getTime()) / 86400000;
  expect(days).toBeGreaterThanOrEqual(19); expect(days).toBeLessThanOrEqual(21);
  expect((await post(`/store/orders/${oid}/complaints`, { type: "faulty", message: "Again the sole came off.", photos: ["https://img.test/proof.jpg"], wants: "refund" })).status).toBe(409);
  expect((await post(`/store/orders/${oid}/complaints`, { type: "faulty", message: "x" }, U2)).status).toBe(404);
  const list = await get("/store/admin/complaints", A);
  expect(list.complaints[0].order.orderNumber).toMatch(/^R-/);
  expect((await put(`/store/admin/complaints/${cp.complaint._id}`, { status: "resolved", resolution: "We've refunded you in full.", outcome: "refund" })).complaint.status).toBe("resolved");
  const refund = await post(`/store/admin/orders/${oid}/refund`, { reason: "Faulty sole", restock: false }, A);
  expect([refund.order.status, refund.order.refund.status]).toEqual(["Delivered", "pending"]);

  // Disputes are recorded.
  await hook({ event: "charge.dispute.create", data: { transaction: { reference: ref1 }, category: "fraud", status: "awaiting-merchant-feedback" } });
  o = await db.collection("storeorders").findOne({ paymentReference: ref1 });
  expect(o.dispute.reason).toBe("fraud");

  // Older sized products without per-size stock keep their stock when edited.
  expect(readStock({ sizes: ["S"], colors: [], stock: 7 })).toMatchObject({ stock: 7, variants: [] });
  await mongoose.disconnect();
}, 30000);
