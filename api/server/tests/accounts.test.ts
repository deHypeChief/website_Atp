import { test, expect, mock } from "bun:test";
import crypto from "crypto";
import mongoose from "mongoose";
import { Elysia } from "elysia";
import { jwt } from "@elysiajs/jwt";

mock.module("../src/config/paystack.config", () => ({ default: {
  post: async (_path: string, cfg: any) => ({ data: { status: true, data: { authorization_url: "https://checkout.test/x", reference: cfg.reference } } }),
  get: async () => ({ data: { status: true, data: {} } }),
} }));
const mails: any[] = [];
mock.module("../src/config/nodemail.config", () => ({ default: { sendMail: async (m: any) => { mails.push(m); return {}; } }, transporter: { sendMail: async (m: any) => { mails.push(m); return {}; }, verify: async () => true } }));
process.env.PAYSTACK_SECRET_KEY = "sk_test_x";
process.env.ACTIVE_ORIGIN = "https://site.test";
process.env.CLOUDFLARE_R2_PUBLIC_URL = "https://img.test";

const sign = (raw: string) => crypto.createHmac("sha512", "sk_test_x").update(raw).digest("hex");
const codeIn = (to: string) => { const m = [...mails].reverse().find(x => x.to === to && /code/i.test(x.subject)); return String(m?.html || "").match(/>(\d{6})</)?.[1] || ""; };

test("sign-up confirmation, server sign-out, deletion, votes, reports, uploads, tickets", async () => {
  await mongoose.connect(`${process.env.TEST_MONGO_URL || "mongodb://127.0.0.1:27999"}/zz_accounts`); await mongoose.connection.db!.dropDatabase(); await mongoose.connection.db!.collection("adminsecuritypolicies").insertOne({ key: "primary", requireTwoStep: false }); // admins in these tests sign in without two-step
  const { default: user } = await import("../src/routes/user/plugin");
  const { default: community } = await import("../src/routes/community/plugin");
  const { default: engagement } = await import("../src/routes/engagement/plugin");
  const { default: store } = await import("../src/routes/store/plugin");
  const { default: tour } = await import("../src/routes/tournament/plugin");
  const { default: webhook } = await import("../src/routes/webhook.");
  const { default: User } = await import("../src/routes/user/model");
  const { sniffImageType } = await import("../src/routes/uploads/plugin");
  const { hit, resetLimits, clientIp } = await import("../src/lib/rateLimit");
  const base = `http://localhost:${new Elysia().use(user).use(community).use(engagement).use(store).use(tour).use(webhook).listen(0).server!.port}`;
  const db = mongoose.connection.db!;
  const j = async (r: Response) => ({ status: r.status, ...(await r.json().catch(() => ({})) as any) });
  const post = (p: string, b: any, h: any = {}) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json", ...h }, body: JSON.stringify(b) }).then(j);

  // ---- Sign-up needs the emailed code; the name is escaped in that email.
  const signup = { fullName: "Ada <i>Obi</i>", username: "ada_obi", email: "ada@p.test", password: "short", phoneNumber: "08030000000", dob: "2000-01-01", level: "adult amatuer" };
  expect([400, 422]).toContain((await post("/createUser", signup)).status);         // 5-character password refused
  const made = await post("/createUser", { ...signup, password: "longenough1" });
  expect(made.status).toBe(201); expect(made.verify).toBe(true);
  expect(mails.at(-1).html).toContain("Ada &lt;i&gt;Obi&lt;/i&gt;");
  const login1 = await post("/signUser", { email: "ada@p.test", password: "longenough1" });
  expect(login1.status).toBe(403); expect(login1.code).toBe("VERIFY_EMAIL");
  expect((await post("/verify-email", { email: "ada@p.test", code: "000000" })).status).toBe(400);
  const code = codeIn("ada@p.test"); expect(code).toMatch(/^\d{6}$/);
  const confirmed = await post("/verify-email", { email: "ada@p.test", code });
  expect(confirmed.status).toBe(200);
  const token = confirmed.data.auth.token;
  expect(confirmed.data.user.password).toBeUndefined(); expect(confirmed.data.user.emailCode).toBeUndefined();
  const A = { authorization: `Bearer ${token}` };

  // Signing up again with the same email says the same thing, and tells the owner instead.
  const again = await post("/createUser", { ...signup, username: "someone_else", password: "longenough1" });
  expect(again.status).toBe(201);
  expect(mails.at(-1).subject).toBe("You already have an ATP account");

  // ---- Server sign-out: "sign out everywhere" ends the old token.
  expect((await fetch(base + "/me", { headers: A })).status).toBe(200);
  expect((await post("/verify", { token })).isValid).toBe(true);
  expect((await post("/signout-everywhere", {}, A)).status).toBe(200);
  expect((await fetch(base + "/me", { headers: A })).status).toBe(401);
  expect((await post("/verify", { token })).isValid).toBe(false);
  const fresh = await post("/signUser", { email: "ada@p.test", password: "longenough1" });
  expect(fresh.status).toBe(200);
  const T = { authorization: `Bearer ${fresh.data.auth.token}` };
  const uid = fresh.data.user._id;

  // ---- Votes and likes: one per account, whatever the browser sends.
  const poll = (await db.collection("engagements").insertOne({ kind: "poll", question: "Best surface?", options: [{ _id: new mongoose.Types.ObjectId(), label: "Clay", votes: 0 }, { _id: new mongoose.Types.ObjectId(), label: "Grass", votes: 0 }], status: "published", participants: [], totalResponses: 0 })).insertedId;
  const pollDoc: any = await db.collection("engagements").findOne({ _id: poll });
  const optionId = String(pollDoc.options[0]._id);
  expect((await post(`/engagement/${poll}/respond`, { optionId, participantId: "a" }, T)).status).toBe(200);
  expect((await post(`/engagement/${poll}/respond`, { optionId, participantId: "b" }, T)).status).toBe(409);
  expect(((await db.collection("engagements").findOne({ _id: poll })) as any).totalResponses).toBe(1);
  const topic = (await db.collection("communitytopics").insertOne({ title: "Rackets", prompt: "Which one?", status: "published", likedBy: [], likeCount: 0, replyCount: 0, reportCount: 0, reportedBy: [] })).insertedId;
  const l1 = await post(`/community/topics/${topic}/like`, { participantId: "x" }, T);
  const l2 = await post(`/community/topics/${topic}/like`, { participantId: "y" }, T);
  expect(l1.liked).toBe(true); expect(l2.liked).toBe(false); expect(l2.likeCount).toBe(0);

  // ---- New accounts' posts wait for review; long comments are refused; reports hide content.
  const held = await post("/community/topics", { title: "Hello", prompt: "My first post here" }, T);
  expect(held.held).toBe(true); expect(held.topic.status).toBe("draft");
  expect((await post(`/community/topics/${topic}/comments`, { body: "x".repeat(1600) }, T)).status).toBe(400);
  const others = await Promise.all(["b", "c", "d"].map(async (n, i) => {
    const u = await User.create({ fullName: n, username: `user_${n}`, email: `${n}@p.test`, password: "longenough1" });
    const s = await new Elysia().use(jwt({ name: "u", secret: "u" })).get("/", ({ u: J }) => J.sign({ userId: String(u._id), v: 0 })).handle(new Request("http://x/"));
    return { authorization: `Bearer ${await s.text()}`, i };
  }));
  for (const h of others) expect((await post(`/community/topics/${topic}/report`, { reason: "spam" }, h)).status).toBe(200);
  expect((await post(`/community/topics/${topic}/report`, {}, others[0])).message).toContain("already");
  expect(((await db.collection("communitytopics").findOne({ _id: topic })) as any).status).toBe("draft");

  // ---- Uploads: the file's bytes decide its type.
  expect(sniffImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
  expect(sniffImageType(new TextEncoder().encode("<html><script>alert(1)</script>"))).toBe(null);
  const form = new FormData(); form.append("image", new File([new TextEncoder().encode("<svg onload=alert(1)>")], "x.png", { type: "image/png" }));
  const proof = await fetch(base + "/store/uploads/proof", { method: "POST", headers: T, body: form });
  expect(proof.status).toBe(403);                                             // no paid order, no upload

  // ---- Tournament tickets: metadata can't lower the price; only the recorded amount counts.
  const tid = (await db.collection("tournaments").insertOne({ name: "Abuja Open", price: "20000", date: new Date(), location: "x" })).insertedId;
  const started = await fetch(`${base}/tour/register/${tid}`, { headers: T }).then(j);
  expect(started.status).toBe(200);
  const rec: any = await db.collection("planpayments").findOne({ kind: "ticket", user: new mongoose.Types.ObjectId(uid) });
  expect(rec.amountKobo).toBe(2000000);
  const forged = JSON.stringify({ event: "charge.success", data: { status: "success", reference: rec.reference, amount: 100, currency: "NGN", customer: { email: "ada@p.test" }, metadata: { tournamentId: String(tid), userId: uid, memberDiscount: 100 } } });
  await fetch(`${base}/webhook/paystack`, { method: "POST", headers: { "content-type": "application/json", "x-paystack-signature": sign(forged) }, body: forged });
  expect(await db.collection("matches").countDocuments({ tournament: tid })).toBe(0);
  const real = JSON.stringify({ event: "charge.success", data: { status: "success", reference: rec.reference, amount: 2000000, currency: "NGN", customer: { email: "ada@p.test" }, metadata: { tournamentId: String(tid), userId: uid } } });
  await fetch(`${base}/webhook/paystack`, { method: "POST", headers: { "content-type": "application/json", "x-paystack-signature": sign(real) }, body: real });
  expect(await db.collection("matches").countDocuments({ tournament: tid })).toBe(1);

  // ---- Deletion needs the password and keeps money records without personal details.
  await db.collection("storeorders").insertOne({ user: new mongoose.Types.ObjectId(uid), orderNumber: "A1", total: 100, subtotal: 100, items: [], delivery: { name: "Ada", phone: "0803", address: "1 Road" }, paymentStatus: "Paid", status: "Delivered" });
  await db.collection("transactions").insertOne({ user: new mongoose.Types.ObjectId(uid), amount: 100, type: "membership", status: "Complete" });
  const wrong = await fetch(base + "/delUserData", { method: "DELETE", headers: { ...T, "content-type": "application/json" }, body: JSON.stringify({ password: "nope" }) });
  expect(wrong.status).toBe(400);
  const gone = await fetch(base + "/delUserData", { method: "DELETE", headers: { ...T, "content-type": "application/json" }, body: JSON.stringify({ password: "longenough1" }) });
  expect(gone.status).toBe(200);
  expect(await db.collection("users").countDocuments({ _id: new mongoose.Types.ObjectId(uid) })).toBe(0);
  const order: any = await db.collection("storeorders").findOne({ orderNumber: "A1" });
  expect(order.delivery.name).toBe("Deleted account"); expect(order.delivery.phone).toBe("");
  expect(await db.collection("transactions").countDocuments({ user: new mongoose.Types.ObjectId(uid) })).toBe(2);   // the ticket and the membership row stay

  // ---- Request limits: counted per address from the proxy's entry, which a visitor can't fake.
  resetLimits();
  const req = (xff: string) => new Request("http://x/", { headers: { "x-forwarded-for": xff } });
  expect(clientIp(req("1.1.1.1, 9.9.9.9"))).toBe("9.9.9.9");                 // the visitor's own claim is ignored
  for (let i = 0; i < 3; i++) expect(hit("t:1", 3, 60_000).ok).toBe(true);
  expect(hit("t:1", 3, 60_000).ok).toBe(false);

  await mongoose.disconnect();
});
