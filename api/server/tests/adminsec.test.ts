import { test, expect, mock } from "bun:test";
import mongoose from "mongoose";
import { Elysia } from "elysia";
import { jwt } from "@elysiajs/jwt";
mock.module("../src/config/nodemail.config", () => ({ default: { sendMail: async () => ({}) }, transporter: { sendMail: async () => ({}), verify: async () => true } }));
mock.module("../src/config/paystack.config", () => ({ default: { post: async () => ({ data: { status: true, data: {} } }), get: async () => ({ data: { data: {} } }) } }));

test("admin roles, activity and two-step", async () => {
  await mongoose.connect(`${process.env.TEST_MONGO_URL || "mongodb://127.0.0.1:27999"}/zz_adminsec`); await mongoose.connection.db!.dropDatabase(); await mongoose.connection.db!.collection("adminsecuritypolicies").insertOne({ key: "primary", requireTwoStep: false }); // admins in these tests sign in without two-step
  (await import("../src/routes/admin/policy.model")).forgetPolicy();
  const { default: admin } = await import("../src/routes/admin/plugin");
  const { default: perks } = await import("../src/routes/perks/plugin");
  const { default: store } = await import("../src/routes/store/plugin");
  const { default: Admin } = await import("../src/routes/admin/model");
  const { codeAt } = await import("../src/lib/totp");
  const base = `http://localhost:${new Elysia().use(admin).use(perks).use(store).listen(0).server!.port}`;
  const owner = await Admin.create({ adminName: "Olu", adminEmail: "olu@a.test", pin: "123456", adminRole: "admin" });
  const fin = await Admin.create({ adminName: "Fola", adminEmail: "fola@a.test", pin: "123456", adminRole: "finance" });
  const staff = await Admin.create({ adminName: "Sade", adminEmail: "sade@a.test", pin: "123456", adminRole: "staff" });
  const sg = new Elysia().use(jwt({ name: "a", secret: "a" })).get("/:id", ({ a, params }) => a.sign({ adminId: params.id })).listen(0);
  const H = async (id: any) => ({ authorization: `Bearer ${await (await fetch(`http://localhost:${sg.server!.port}/${id}`)).text()}`, "content-type": "application/json" });
  const O = await H(owner._id), F = await H(fin._id), S = await H(staff._id);
  const call = async (method: string, path: string, h: any, body?: any) => { const r = await fetch(base + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, text: await r.text() }; };
  const prices = { monthly: { price: 6000, dollarPrice: 5 }, quarterly: { price: 15000, dollarPrice: 10 }, yearly: { price: 51000, dollarPrice: 34 } };

  // Roles.
  const s1 = await call("PUT", "/perks/admin/prices", S, prices); expect(s1.status).toBe(403); expect(s1.text).toContain("change prices or perks");
  expect((await call("PUT", "/perks/admin/prices", F, prices)).status).toBe(200);
  expect((await call("PUT", "/perks/admin/prices", O, prices)).status).toBe(200);
  expect((await call("GET", "/admin/payments", S)).status).toBe(403);
  expect((await call("GET", "/admin/payments", F)).status).toBe(200);
  expect((await call("GET", "/admin/today", S)).status).toBe(200);
  expect((await call("DELETE", `/admin/admins/${fin._id}`, F)).status).toBe(403);
  expect((await call("GET", "/admin/activity", F)).status).toBe(403);
  expect((await call("POST", "/admin/createAdmin", S, { adminName: "X", adminEmail: "x@a.test", pin: "123456" })).status).toBe(403);
  const made = await call("POST", "/admin/createAdmin", O, { adminName: "Kemi", adminEmail: "kemi@a.test", pin: "123456", role: "finance" });
  expect(made.status).toBe(201); expect((await Admin.findOne({ adminEmail: "kemi@a.test" }))!.adminRole).toBe("finance");
  expect((await call("PUT", `/admin/admins/${owner._id}/role`, O, { role: "staff" })).text).toContain("at least one Owner");
  expect((await call("PUT", `/admin/admins/${staff._id}/role`, O, { role: "finance" })).status).toBe(200);
  await Admin.updateOne({ _id: staff._id }, { adminRole: "staff" });
  const list = JSON.parse((await call("GET", "/admin/admins", S)).text);
  expect(list.admins.find((a: any) => a.email === "olu@a.test").role).toBe("owner");
  // Staff can't change delivery prices or refund.
  expect((await call("PUT", "/store/admin/settings", S, { abujaDeliveryFee: 3000 })).status).toBe(403);
  expect((await call("PUT", "/store/admin/settings", S, { heroTitle: "New" })).status).toBe(200);
  expect((await call("PUT", "/store/admin/settings", F, { abujaDeliveryFee: 3000 })).status).toBe(200);

  // Activity log: changes recorded, reads not.
  await new Promise(r => setTimeout(r, 100));
  const act = JSON.parse((await call("GET", "/admin/activity", O)).text).activity;
  expect(act.some((a: any) => a.path === "/perks/admin/prices" && a.adminName === "Fola" && a.status === 200)).toBe(true);
  expect(act.some((a: any) => a.path === "/perks/admin/prices" && a.adminName === "Sade" && a.status === 403)).toBe(true);
  expect(act.some((a: any) => a.method === "GET" && a.status !== 403)).toBe(false);

  // Two-step sign-in.
  const setup = JSON.parse((await call("POST", "/admin/security/two-step/setup", F)).text);
  expect(setup.otpauthUrl).toContain("otpauth://totp/");
  expect((await call("POST", "/admin/security/two-step/enable", F, { code: "000000" })).status).toBe(400);
  const step = Math.floor(Date.now() / 30000);
  expect((await call("POST", "/admin/security/two-step/enable", F, { code: codeAt(setup.secret, step) })).status).toBe(200);
  const stored: any = await Admin.findById(fin._id).select("+totpSecret");
  expect(stored.totpSecret).not.toContain(setup.secret);
  const plain = { "content-type": "application/json" };
  const first = JSON.parse((await call("POST", "/admin/signAdmin", plain, { adminEmail: "fola@a.test", pin: "123456" })).text);
  expect(first.needsCode).toBe(true); expect(first.data).toBeUndefined();
  expect(JSON.parse((await call("POST", "/admin/verify", plain, { token: first.ticket })).text).isValid).toBe(false);
  expect((await call("GET", "/admin/today", { authorization: `Bearer ${first.ticket}` })).status).toBe(401);
  expect((await call("POST", "/admin/signAdmin/code", plain, { ticket: first.ticket, code: "111111" })).status).toBe(400);
  const done = JSON.parse((await call("POST", "/admin/signAdmin/code", plain, { ticket: first.ticket, code: codeAt(setup.secret, Math.floor(Date.now() / 30000)) })).text);
  expect(done.data.auth.token).toBeTruthy(); expect(done.data.admin.role).toBe("finance");
  // Others still sign in with a PIN only; the role is reported.
  const legacy = JSON.parse((await call("POST", "/admin/signAdmin", plain, { adminEmail: "olu@a.test", pin: "123456" })).text);
  expect(legacy.data.admin.role).toBe("owner");
  // Owner can reset a lost phone.
  expect((await call("DELETE", `/admin/admins/${fin._id}/two-step`, O)).status).toBe(200);
  expect((await Admin.findById(fin._id))!.totpEnabled).toBe(false);
  await mongoose.disconnect();
}, 30000);
