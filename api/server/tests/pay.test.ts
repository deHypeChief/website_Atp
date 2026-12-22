import { test, expect } from "bun:test";
import mongoose from "mongoose";
import { Elysia } from "elysia";
import { jwt } from "@elysiajs/jwt";
test("payments ledger", async () => {
  await mongoose.connect(`${process.env.TEST_MONGO_URL || "mongodb://127.0.0.1:27999"}/zz_pay`); await mongoose.connection.db!.dropDatabase(); await mongoose.connection.db!.collection("adminsecuritypolicies").insertOne({ key: "primary", requireTwoStep: false }); // admins in these tests sign in without two-step
  (await import("../src/routes/admin/policy.model")).forgetPolicy();
  const { default: admin } = await import("../src/routes/admin/plugin");
  const base = `http://localhost:${new Elysia().use(admin).listen(0).server!.port}`;
  const db = mongoose.connection.db!;
  const aid = new mongoose.Types.ObjectId(); await db.collection("admins").insertOne({ _id: aid, adminName: "A", adminEmail: "a@a.test", pin: "x" });
  const sg = new Elysia().use(jwt({ name: "a", secret: "a" })).get("/", ({ a }) => a.sign({ adminId: String(aid) })).listen(0);
  const H = { authorization: `Bearer ${await (await fetch(`http://localhost:${sg.server!.port}/`)).text()}` };
  const u1 = (await db.collection("users").insertOne({ fullName: "Amaka", email: "a@x.test", password: "HASH" })).insertedId;
  const u2 = (await db.collection("users").insertOne({ fullName: "Bayo", email: "b@x.test" })).insertedId;
  const t1 = (await db.collection("tournaments").insertOne({ name: "Xmas Open", price: "₦40,000" })).insertedId;
  const d = (n: number) => new Date(Date.UTC(2026, 11, n));
  await db.collection("subscriptions").insertOne({ user: u1, paymentHistory: [
    { date: d(1), amount: 15000, status: "paid", transactionRef: "ATP-u1-membership-1" },
    { date: d(1), amount: 15000, status: "paid", transactionRef: "ATP-u1-membership-1" },   // duplicate webhook
    { date: d(2), amount: 50000, status: "paid", transactionRef: "ATP-u1-training-2" },
    { date: d(3), amount: 40000, status: "paid", transactionRef: "ATP-u1-ticket-3", type: "ticket" },
    { date: d(4), amount: 9000, status: "paid", transactionRef: "ATP-STORE-9" },              // listed from the order
    { date: d(5), amount: 15000, status: "failed", transactionRef: "AUTOFAIL-5" },
  ] });
  await db.collection("matches").insertMany([
    { tournament: t1, user: u1, token: "T1", flutterPaymentId: "ATP-u1-ticket-3" },
    { tournament: t1, user: u2, token: "T2", flutterPaymentId: "MANUAL-1", manualNote: "Paid cash" },
  ]);
  await db.collection("storeorders").insertMany([
    { orderNumber: "R-1", user: u2, total: 9000, memberDiscount: 10, paymentStatus: "Paid", paidAt: d(4), paymentReference: "ATP-STORE-9", items: [{ quantity: 2 }, { quantity: 1 }] },
    { orderNumber: "R-2", user: u2, total: 5000, paymentStatus: "Pending", paymentReference: "ATP-STORE-10", items: [] },
  ]);
  expect((await fetch(`${base}/admin/payments`)).status).toBe(401);
  const res: any = await (await fetch(`${base}/admin/payments`, { headers: H })).json();
  const rows = res.payments;
  const by = (r: string) => rows.filter((x: any) => x.reference === r || x.id === r);
  expect(by("ATP-u1-membership-1")).toHaveLength(1);
  expect(by("ATP-u1-membership-1")[0]).toMatchObject({ kind: "membership", amount: 15000, player: { name: "Amaka" } });
  expect(by("ATP-u1-training-2")[0].kind).toBe("training");
  expect(by("ATP-u1-ticket-3")).toHaveLength(1);
  expect(by("ATP-u1-ticket-3")[0]).toMatchObject({ kind: "tournament", description: "Entry: Xmas Open" });
  expect(by("MANUAL-1")[0]).toMatchObject({ kind: "tournament", amount: 40000, reference: "", note: "Added by admin: Paid cash" });
  expect(by("ATP-STORE-9")).toHaveLength(1);
  expect(by("ATP-STORE-9")[0]).toMatchObject({ kind: "store", amount: 9000, description: "Order R-1 · 3 item(s)" });
  expect(by("ATP-STORE-10")).toHaveLength(0);
  expect(by("AUTOFAIL-5")[0]).toMatchObject({ kind: "renewal", status: "failed" });
  expect(rows).toHaveLength(6);
  expect(JSON.stringify(res)).not.toContain("HASH");
  const dates = rows.map((r: any) => new Date(r.date).getTime());
  expect([...dates].sort((a, b) => b - a)).toEqual(dates);
  await mongoose.disconnect();
});
