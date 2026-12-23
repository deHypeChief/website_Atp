import { test, expect, mock } from "bun:test";
import mongoose from "mongoose";
import { Elysia } from "elysia";
import { jwt } from "@elysiajs/jwt";

mock.module("../src/config/paystack.config", () => ({ default: { post: async () => ({ data: { status: true, data: {} } }), get: async () => ({ data: { status: true, data: {} } }) } }));
const mails: any[] = [];
mock.module("../src/config/nodemail.config", () => ({ default: { sendMail: async (m: any) => { mails.push(m); return {}; } }, transporter: { sendMail: async (m: any) => { mails.push(m); return {}; }, verify: async () => true } }));
process.env.PAYSTACK_SECRET_KEY = "sk_test_x";
process.env.ACTIVE_ORIGIN = "https://site.test";
process.env.SHOP_ORIGIN = "https://shop.test";

const lastTo = (to: string) => [...mails].reverse().find(m => m.to === to);
const codeIn = (to: string) => String([...mails].reverse().find(m => m.to === to && /code/i.test(m.subject))?.html || "").match(/>(\d{6})</)?.[1] || "";

test("shopper accounts: made in the shop, confirmed by email, listed as store customers, not players", async () => {
  await mongoose.connect(`${process.env.TEST_MONGO_URL || "mongodb://127.0.0.1:27999"}/zz_shopaccount`); await mongoose.connection.db!.dropDatabase();
  await mongoose.connection.db!.collection("adminsecuritypolicies").insertOne({ key: "primary", requireTwoStep: false });
  (await import("../src/routes/admin/policy.model")).forgetPolicy();
  const { default: account } = await import("../src/routes/store/account");
  const { default: user } = await import("../src/routes/user/plugin");
  const { default: store } = await import("../src/routes/store/plugin");
  const { resetLimits } = await import("../src/lib/rateLimit");
  const base = `http://localhost:${new Elysia().use(account).use(user).use(store).listen(0).server!.port}`;
  const db = mongoose.connection.db!;
  const j = async (r: Response) => ({ status: r.status, ...(await r.json().catch(() => ({})) as any) });
  const post = (p: string, b: any, h: any = {}) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json", ...h }, body: JSON.stringify(b) }).then(j);
  const aid = new mongoose.Types.ObjectId(); await db.collection("admins").insertOne({ _id: aid, adminName: "Ada", adminEmail: "a@a.test", pin: "x", adminRole: "owner" });
  const sg = new Elysia().use(jwt({ name: "a", secret: "a" })).get("/a", ({ a }) => a.sign({ adminId: String(aid) })).listen(0);
  const A = { authorization: `Bearer ${await (await fetch(`http://localhost:${sg.server!.port}/a`)).text()}` };
  resetLimits();

  const form = { fullName: "Chika Eze", email: "Chika@Shop.test", phoneNumber: "0803 000 0000", password: "longenough1", agree: true };
  // Each field is checked, with a plain reason.
  expect((await post("/store/account/join", { ...form, password: "short" })).message).toContain("8 characters");
  expect((await post("/store/account/join", { ...form, phoneNumber: "12" })).message).toContain("phone");
  expect((await post("/store/account/join", { ...form, email: "nope" })).message).toContain("email");
  expect((await post("/store/account/join", { ...form, agree: false })).message).toContain("terms");

  const made = await post("/store/account/join", form);
  expect(made.status).toBe(201); expect(made.verify).toBe(true); expect(made.email).toBe("chika@shop.test");
  const record: any = await db.collection("users").findOne({ email: "chika@shop.test" });
  expect(record.shopper).toBe(true); expect(record.emailVerified).toBe(false); expect(record.password).not.toBe("longenough1");
  expect(await db.collection("subscriptions").countDocuments({ user: record._id })).toBe(1);
  // The code email looks like the shop and comes from ATP ROYALE.
  const codeMail = lastTo("chika@shop.test");
  expect(codeMail.subject).toContain("ATP ROYALE"); expect(String(codeMail.from?.name || codeMail.from)).toContain("ATP ROYALE");

  // Can't sign in until the email is confirmed; the code signs them in.
  expect((await post("/signUser", { email: "chika@shop.test", password: "longenough1" })).code).toBe("VERIFY_EMAIL");
  const confirmed = await post("/verify-email", { email: "chika@shop.test", code: codeIn("chika@shop.test") });
  expect(confirmed.status).toBe(200); expect(confirmed.data.auth.token).toBeTruthy(); expect(confirmed.data.user.shopper).toBe(true);
  expect(lastTo("chika@shop.test").subject).toBe("Welcome to ATP ROYALE");
  expect((await post("/signUser", { email: "chika@shop.test", password: "longenough1" })).data.auth.token).toBeTruthy();
  // Their sign-in notice looks like the shop and points to the shop's reset page.
  expect(lastTo("chika@shop.test").subject).toBe("New sign-in to your ATP ROYALE account");
  expect(String(lastTo("chika@shop.test").html)).toContain("https://shop.test/account/reset");

  // Joining again with a taken email gives the same answer, and the owner is told instead.
  mails.length = 0;
  const again = await post("/store/account/join", { ...form, fullName: "Someone Else" });
  expect(again.status).toBe(201); expect(again.message).toBe(made.message);
  expect(lastTo("chika@shop.test").subject).toBe("You already have an account");
  expect(await db.collection("users").countDocuments({ email: "chika@shop.test" })).toBe(1);

  // An ATP member uses their own account: never duplicated, and they're told it works in the shop.
  await db.collection("users").insertOne({ fullName: "Member Mo", username: "mo", email: "mo@p.test", emailVerified: true });
  mails.length = 0;
  expect((await post("/store/account/join", { ...form, email: "mo@p.test" })).status).toBe(201);
  expect(String(lastTo("mo@p.test").html)).toContain("works in the shop");
  expect(await db.collection("users").countDocuments({ email: "mo@p.test" })).toBe(1);

  // A reset asked for in the shop is sent in the shop's style.
  mails.length = 0;
  await post("/forgot-password", { email: "chika@shop.test", from: "shop" });
  expect(lastTo("chika@shop.test").subject).toBe("Your ATP ROYALE password reset code");

  // Store → Customers lists the shopper; Players does not.
  const customers = await fetch(`${base}/store/admin/customers`, { headers: A }).then(j);
  expect(customers.status).toBe(200);
  const chika = customers.customers.find((c: any) => c.email === "chika@shop.test");
  expect(chika.kind).toBe("shopper"); expect(chika.confirmed).toBe(true); expect(chika.orders).toBe(0);
  expect(customers.customers.some((c: any) => c.email === "mo@p.test")).toBe(false);   // a member who hasn't bought
  const players = await fetch(`${base}/admin/getUsers`, { headers: A }).then(j);
  expect(players.users.some((u: any) => u.email === "chika@shop.test")).toBe(false);
  expect(players.users.some((u: any) => u.email === "mo@p.test")).toBe(true);

  // Landing-page limits are checked.
  expect((await fetch(`${base}/store/admin/settings`, { method: "PUT", headers: { ...A, "content-type": "application/json" }, body: JSON.stringify({ homeCategories: 9 }) }).then(j)).status).toBe(400);
  const saved = await fetch(`${base}/store/admin/settings`, { method: "PUT", headers: { ...A, "content-type": "application/json" }, body: JSON.stringify({ homeCategories: 3, homePerCategory: 4 }) }).then(j);
  expect(saved.settings.homeCategories).toBe(3); expect(saved.settings.homePerCategory).toBe(4);
  expect((await fetch(`${base}/store/settings`).then(j)).settings.homePerCategory).toBe(4);

  sg.stop(); await mongoose.disconnect();
}, 30000);
