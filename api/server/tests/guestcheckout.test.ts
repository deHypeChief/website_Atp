import { test, expect, mock } from "bun:test";
import mongoose from "mongoose";
import { Elysia } from "elysia";
import { jwt } from "@elysiajs/jwt";

const pay: Record<string, { status: string, amount?: number }> = {};
const started: any[] = [];
mock.module("../src/config/paystack.config", () => ({ default: {
  post: async (path: string, cfg: any) => { started.push({ path, ...cfg }); return { data: { status: true, data: { authorization_url: "https://pay.test/x", reference: cfg.reference } } }; },
  get: async (path: string) => { const ref = decodeURIComponent(path.split("/").pop()!); const p = pay[ref] || { status: "abandoned" }; return { data: { status: true, data: { status: p.status, amount: p.amount ?? 0, reference: ref } } }; },
} }));
const mails: any[] = [];
mock.module("../src/config/nodemail.config", () => ({ default: { sendMail: async (m: any) => { mails.push(m); return {}; } }, transporter: { sendMail: async (m: any) => { mails.push(m); return {}; }, verify: async () => true } }));
process.env.PAYSTACK_SECRET_KEY = "sk_test_x";
process.env.CLOUDFLARE_R2_PUBLIC_URL = "https://img.test";
process.env.SHOP_ORIGIN = "https://shop.test";

const lastTo = (to: string) => [...mails].reverse().find(m => m.to === to);

test("guest checkout: pay without an account, follow the order by its link, claim the account later", async () => {
  await mongoose.connect(`${process.env.TEST_MONGO_URL || "mongodb://127.0.0.1:27999"}/zz_guest`); await mongoose.connection.db!.dropDatabase();
  await mongoose.connection.db!.collection("adminsecuritypolicies").insertOne({ key: "primary", requireTwoStep: false });
  (await import("../src/routes/admin/policy.model")).forgetPolicy();
  const { default: store } = await import("../src/routes/store/plugin");
  const { default: account } = await import("../src/routes/store/account");
  const { default: user } = await import("../src/routes/user/plugin");
  const { resetLimits } = await import("../src/lib/rateLimit");
  const base = `http://localhost:${new Elysia().use(store).use(account).use(user).listen(0).server!.port}`;
  const db = mongoose.connection.db!;
  const aid = new mongoose.Types.ObjectId(); await db.collection("admins").insertOne({ _id: aid, adminName: "Ada", adminEmail: "a@a.test", pin: "x", adminRole: "owner" });
  const sg = new Elysia().use(jwt({ name: "a", secret: "a" })).use(jwt({ name: "u", secret: "u" }))
    .get("/a", ({ a }) => a.sign({ adminId: String(aid) })).get("/u/:id", ({ u, params }) => u.sign({ userId: params.id })).listen(0);
  const tok = async (p: string) => (await fetch(`http://localhost:${sg.server!.port}${p}`)).text();
  const A = { authorization: `Bearer ${await tok("/a")}`, "content-type": "application/json" };
  const J = { "content-type": "application/json" };
  const j = async (r: Response) => ({ status: r.status, ...(await r.json().catch(() => ({})) as any) });
  const post = (p: string, b: any, h: any = J) => fetch(base + p, { method: "POST", headers: h, body: JSON.stringify(b) }).then(j);
  const get = (p: string, h: any = J) => fetch(base + p, { headers: h }).then(j);
  resetLimits();

  // A product, and delivery in Abuja; a Premium member price exists but guests never get it.
  await fetch(`${base}/store/admin/settings`, { method: "PUT", headers: A, body: JSON.stringify({ abujaDeliveryFee: 2000 }) });
  const tee = (await j(await fetch(`${base}/store/admin/products`, { method: "POST", headers: A, body: JSON.stringify({ name: "Club Tee", description: "Cotton", price: 20000, stock: 5, category: "Apparel" }) }))).product;
  const items = [{ productId: tee._id, quantity: 1 }];
  const dlv = { name: "Tolu Ade", phone: "08031234567", address: "4 Garden Close, Wuse 2", state: "FCT (Abuja)" };

  // The email is required, then the same checks as everyone else.
  expect((await post("/store/guest/checkout", { items, delivery: dlv, deliveryMethod: "abuja" })).message).toContain("email");
  expect((await post("/store/guest/checkout", { items, email: "tolu@buy.test", delivery: { ...dlv, phone: "1" } })).message).toContain("phone");
  expect((await post("/store/guest/checkout", { items: [], email: "tolu@buy.test", delivery: dlv })).message).toContain("empty");

  const placed = await post("/store/guest/checkout", { items, email: "Tolu@Buy.test", delivery: dlv, deliveryMethod: "abuja" });
  expect(placed.status).toBe(200); expect(placed.key).toMatch(/^[A-Za-z0-9_-]{32}$/);
  expect(placed.order.total).toBe(22000); expect(placed.order.accessKey).toBeUndefined();
  expect(started.at(-1).data?.callback_url || started.at(-1).callback_url || JSON.stringify(started.at(-1))).toContain(`key=${placed.key}`);
  // Kept under a new shopper account with no password.
  const buyer: any = await db.collection("users").findOne({ email: "tolu@buy.test" });
  expect(buyer.guest).toBe(true); expect(buyer.shopper).toBe(true); expect(buyer.password).toBeUndefined();
  const id = placed.order._id, key = placed.key;

  // The order opens only with its key.
  expect((await get(`/store/guest/orders/${id}?key=wrongwrongwrongwrongwrongwrong`)).status).toBe(404);
  expect((await get(`/store/guest/orders/${id}`)).status).toBe(404);
  const view = await get(`/store/guest/orders/${id}?key=${key}`);
  expect(view.order.orderNumber).toBe(placed.order.orderNumber); expect(view.account).toEqual({ email: "tolu@buy.test", hasPassword: false });

  // Paying: the confirmation email links to the order itself and offers a password.
  const ref = (await db.collection("storeorders").findOne({ _id: new mongoose.Types.ObjectId(id) }))!.paymentReference;
  pay[ref] = { status: "success", amount: 2200000 };
  expect((await get(`/store/guest/orders/${id}/verify?key=${key}&reference=${ref}`)).message).toBe("Payment confirmed");
  const paidMail = lastTo("tolu@buy.test");
  expect(paidMail.subject).toContain("confirmed");
  expect(String(paidMail.html)).toContain(`https://shop.test/order/${id}?key=${key}`);
  expect(String(paidMail.html)).toContain("https://shop.test/account/reset?email=tolu%40buy.test");

  // A second guest order with the same email stays with the same account.
  const again = await post("/store/guest/checkout", { items, email: "tolu@buy.test", delivery: dlv, deliveryMethod: "abuja" });
  expect(again.status).toBe(200); expect(await db.collection("users").countDocuments({ email: "tolu@buy.test" })).toBe(1);
  expect(again.key).not.toBe(key);

  // Return claims and "it arrived" work through the link.
  await db.collection("storeorders").updateOne({ _id: new mongoose.Types.ObjectId(id) }, { $set: { status: "Delivered", deliveredAt: new Date() } });
  expect((await post(`/store/guest/orders/${id}/complaints?key=bad`, { type: "other", message: "Wrong colour sent to me" })).status).toBe(404);
  const claim = await post(`/store/guest/orders/${id}/complaints?key=${key}`, { type: "other", message: "The tee came in the wrong colour" });
  expect(claim.status).toBe(201); expect(claim.message).toContain("30 days");
  expect(String(claim.complaint.user)).toBe(String(buyer._id));
  expect((await get(`/store/guest/orders/${id}?key=${key}`)).complaints.length).toBe(1);

  // Find my order: the links go to the email, never to the screen, with the same answer either way.
  mails.length = 0;
  const found = await post("/store/guest/find", { email: "tolu@buy.test" });
  const none = await post("/store/guest/find", { email: "nobody@buy.test" });
  expect(found.message).toContain("we've emailed"); expect(none.message).toContain("we've emailed"); expect(found.orders).toBeUndefined();
  expect(String(lastTo("tolu@buy.test").html)).toContain(`/order/${id}?key=${key}`);
  expect(lastTo("nobody@buy.test")).toBeUndefined();

  // The customers list shows the guest who bought.
  const customers = (await get("/store/admin/customers", A)).customers;
  expect(customers.find((c: any) => c.email === "tolu@buy.test")).toMatchObject({ kind: "guest", orders: 1 });

  // Trying to join with that email tells them to choose a password instead; no duplicate.
  mails.length = 0;
  expect((await post("/store/account/join", { fullName: "Tolu Ade", email: "tolu@buy.test", phoneNumber: "08031234567", password: "longenough1", agree: true })).status).toBe(201);
  expect(lastTo("tolu@buy.test").subject).toBe("Finish your ATP ROYALE account");
  expect(await db.collection("users").countDocuments({ email: "tolu@buy.test" })).toBe(1);

  // Claiming the account: a reset code from the shop sets the password, then sign-in shows their orders.
  mails.length = 0;
  await post("/forgot-password", { email: "tolu@buy.test", from: "shop" });
  const code = String(lastTo("tolu@buy.test").html).match(/>(\d{6})</)?.[1];
  expect((await post("/reset-password", { email: "tolu@buy.test", resetCode: code, newPassword: "mynewpass1" })).success).toBe(true);
  const session = (await post("/signUser", { email: "tolu@buy.test", password: "mynewpass1" })).data;
  expect(session.auth.token).toBeTruthy();
  const U = { authorization: `Bearer ${session.auth.token}` };
  expect((await get("/store/orders/me", U)).orders.length).toBe(2);
  expect((await get("/store/admin/customers", A)).customers.find((c: any) => c.email === "tolu@buy.test").kind).toBe("shopper");

  // A member who checks out as a guest keeps their own account, without the member price.
  const mid = (await db.collection("users").insertOne({ fullName: "Mo Member", username: "mo", email: "mo@p.test", password: "x" })).insertedId;
  const memberGuest = await post("/store/guest/checkout", { items, email: "mo@p.test", delivery: dlv, deliveryMethod: "abuja" });
  expect(memberGuest.order.memberDiscount).toBe(0);
  expect(String((await db.collection("storeorders").findOne({ _id: new mongoose.Types.ObjectId(memberGuest.order._id) }))!.user)).toBe(String(mid));

  sg.stop(); await mongoose.disconnect();
}, 40000);
