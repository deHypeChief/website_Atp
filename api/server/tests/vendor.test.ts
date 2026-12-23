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

test("vendor marketplace", async () => {
  await mongoose.connect(`${process.env.TEST_MONGO_URL || "mongodb://127.0.0.1:27999"}/zz_vendor`); await mongoose.connection.db!.dropDatabase(); await mongoose.connection.db!.collection("adminsecuritypolicies").insertOne({ key: "primary", requireTwoStep: false }); // admins in these tests sign in without two-step
  (await import("../src/routes/admin/policy.model")).forgetPolicy();
  const { default: store } = await import("../src/routes/store/plugin");
  const { default: webhook } = await import("../src/routes/webhook.");
  const { default: vendor } = await import("../src/routes/vendor/plugin");
  const { default: vendorAdmin } = await import("../src/routes/vendor/admin");
  const base = `http://localhost:${new Elysia().use(store).use(webhook).use(vendor).use(vendorAdmin).listen(0).server!.port}`;
  const db = mongoose.connection.db!;
  const aid = new mongoose.Types.ObjectId(); await db.collection("admins").insertOne({ _id: aid, adminName: "Ada", adminEmail: "a@a.test", pin: "x", adminRole: "admin" });
  const sid = new mongoose.Types.ObjectId(); await db.collection("admins").insertOne({ _id: sid, adminName: "Sam", adminEmail: "s@a.test", pin: "x", adminRole: "staff" });
  const uid = (await db.collection("users").insertOne({ fullName: "Amaka", username: "amaka", email: "amaka@p.test" })).insertedId;
  const sg = new Elysia().use(jwt({ name: "a", secret: "a" })).use(jwt({ name: "u", secret: "u" }))
    .get("/a/:id", ({ a, params }) => a.sign({ adminId: params.id })).get("/u/:id", ({ u, params }) => u.sign({ userId: params.id })).listen(0);
  const tok = async (p: string) => (await fetch(`http://localhost:${sg.server!.port}${p}`)).text();
  const H = (t: string) => ({ authorization: `Bearer ${t}`, "content-type": "application/json" });
  const A = H(await tok("/a/" + aid)), S = H(await tok("/a/" + sid)), U = H(await tok("/u/" + uid));
  const j = async (r: Response) => ({ status: r.status, ...(await r.json().catch(() => ({})) as any) });
  const req = (m: string, p: string, h: any, b?: any) => fetch(base + p, { method: m, headers: h, body: b === undefined ? undefined : JSON.stringify(b) }).then(j);
  await db.collection("storesettings").insertOne({ key: "primary", abujaDeliveryFee: 3000, collectionEnabled: true, supportEmail: "team@atp.test", vendorDropoffNote: "Wuse courts desk, weekdays 9am to 5pm" });

  // Apply: validation, then a pending account that can sign in but not list.
  const app = { cacNumber: "RC 123456", businessName: "Net Gains", contactName: "Chidi", email: "Chidi@Net.test", phone: "0803 111 2222", city: "Lagos", sells: "Rackets and strings", password: "secret123", agree: true };
  // Open sign-up at the vendor portal: the account waits for ATP's approval.
  expect((await req("POST", "/vendor/apply", H(""), { ...app, agree: false })).status).toBe(400);
  expect((await req("POST", "/vendor/apply", H(""), { ...app, email: "not-an-email" })).status).toBe(400);
  const applied = await req("POST", "/vendor/apply", H(""), app);
  expect(applied.status).toBe(201); expect(applied.vendor.password).toBeUndefined(); expect(applied.vendor.status).toBe("pending");
  expect(mails.some(m => m.to === "team@atp.test" && m.subject.includes("New vendor application"))).toBe(true);
  expect((await req("POST", "/vendor/apply", H(""), app)).status).toBe(409);
  expect((await req("POST", "/vendor/login", H(""), { email: "chidi@net.test", password: "wrong" })).status).toBe(401);
  const login = await req("POST", "/vendor/login", H(""), { email: "chidi@net.test", password: "secret123" });
  const V = H(login.token);
  expect((await req("GET", "/vendor/me", V)).vendor.status).toBe("pending");
  expect((await req("GET", "/vendor/products", V)).status).toBe(403);
  // A player token isn't a vendor token.
  expect((await req("GET", "/vendor/me", U)).status).toBe(401);

  // Approving vendors is for Owners.
  const vid = applied.vendor._id;
  expect((await req("PUT", `/store/admin/vendors/${vid}/status`, S, { status: "approved" })).status).toBe(403);
  expect((await req("PUT", `/store/admin/vendors/${vid}/status`, A, { status: "approved" })).status).toBe(200);

  // Listing: off sale until reviewed; buyers never see it.
  const item = { name: "Pro Racket 300", description: "Brand new, 300g, strung", category: "Rackets", vendorPrice: 50000, images: ["https://img.test/cutouts/2026-12-23/r.webp"], imageCaptions: ["Front view"], stock: 2 };
  // Every photo needs a short description, 20 characters at most.
  expect((await req("POST", "/vendor/products", V, { ...item, imageCaptions: [] })).message).toContain("Describe each photo");
  expect((await req("POST", "/vendor/products", V, { ...item, images: [] })).message).toContain("photo");
  // Only background-removed photos made by ATP's image service can be listed.
  const ownPhoto = await req("POST", "/vendor/products", V, { ...item, images: ["https://img.test/vendor-photos/2026-12-23/r.jpg"] });
  expect(ownPhoto.status).toBe(400); expect(ownPhoto.message).toContain("background removed");
  const listed = await req("POST", "/vendor/products", V, item);
  expect(listed.status).toBe(201); expect(listed.product.state).toBe("in_review"); expect(listed.product.price).toBeUndefined();
  const pid = listed.product._id;
  expect((await req("GET", "/store/products", H(""))).products.length).toBe(0);

  // Review: Staff can't set the price; below the vendor's price needs confirming.
  expect((await req("PUT", `/store/admin/listings/${pid}/review`, S, { decision: "approve", price: 65000 })).status).toBe(403);
  expect((await req("PUT", `/store/admin/listings/${pid}/review`, A, { decision: "approve", price: 45000 })).status).toBe(409);
  expect((await req("PUT", `/store/admin/listings/${pid}/review`, A, { decision: "approve", price: 65000 })).message).toContain("on sale");
  const pub = (await req("GET", "/store/products", H(""))).products;
  expect(pub.length).toBe(1); expect(pub[0].price).toBe(65000); expect(pub[0].vendorPrice).toBeUndefined(); expect(pub[0].vendor).toBeUndefined();
  expect((await req("GET", "/vendor/products", V)).products[0].price).toBeUndefined();

  // Stock-only edits stay on sale; a price change goes back to review.
  expect((await req("PUT", `/vendor/products/${pid}`, V, { ...item, stock: 3 })).message).toBe("Stock updated");
  expect((await req("GET", "/store/products", H(""))).products[0].stock).toBe(3);
  await req("PUT", `/vendor/products/${pid}`, V, { ...item, stock: 3, vendorPrice: 52000 });
  expect((await req("GET", "/store/products", H(""))).products.length).toBe(0);
  await req("PUT", `/store/admin/listings/${pid}/review`, A, { decision: "approve", price: 65000 });

  // Everything goes out from ATP, so collection is offered for vendor items too.
  expect((await req("GET", `/store/delivery-options?subtotal=65000&state=FCT%20(Abuja)&products=${pid}`, H(""))).options.map((o: any) => o.method)).toEqual(["abuja", "collection"]);

  // Buyer pays ATP; the vendor's line is tagged and hidden from the buyer.
  const dlv = { name: "Amaka O", phone: "08031234567", address: "12 Court Road, Wuse 2, Abuja", state: "FCT (Abuja)" };
  const c = await req("POST", "/store/checkout", U, { items: [{ productId: pid, quantity: 2 }], delivery: dlv, deliveryMethod: "abuja" });
  expect(c.order.total).toBe(133000); expect(c.order.items[0].vendorPrice).toBeUndefined();
  expect((await req("GET", "/vendor/products", V)).products[0].stock).toBe(1);
  const raw = JSON.stringify({ event: "charge.success", data: { reference: c.order.paymentReference, amount: 13300000 } });
  await fetch(`${base}/webhook/paystack`, { method: "POST", headers: { "content-type": "application/json", "x-paystack-signature": crypto.createHmac("sha512", "sk_test_x").update(raw).digest("hex") }, body: raw });
  // The vendor is asked to confirm and bring it to ATP; they never get the buyer's details.
  const paidMail = mails.find(m => m.to === "chidi@net.test" && m.subject.includes("confirm within 24 hours"));
  expect(paidMail.html).toContain("Contact ATP (email team@atp.test)"); expect(paidMail.html).toContain("within 2 days"); expect(paidMail.html).not.toContain("Court Road");
  expect((await req("GET", "/store/orders/me", U)).orders[0].items[0].vendorPrice).toBeUndefined();

  // The vendor sees their lines at their price, ATP's drop-off point, and nothing about the buyer.
  let vo = (await req("GET", "/vendor/orders", V)).orders[0];
  expect(vo.amount).toBe(104000); expect(vo.part.status).toBe("to_send"); expect(vo.dropoff).toContain("Contact ATP"); expect(Math.abs(new Date(vo.part.bringBy).getTime() - new Date(vo.paidAt).getTime() - 2 * 864e5) < 60000).toBe(true);
  expect(JSON.stringify(vo)).not.toContain("65000"); expect(JSON.stringify(vo)).not.toContain("Court Road"); expect(JSON.stringify(vo)).not.toContain("0803123");
  const sum = (await req("GET", "/vendor/me", V)).summary;
  expect(sum.toSend).toBe(1); expect(sum.toConfirm).toBe(1); expect(sum.toBring).toBe(0); expect(new Date(sum.confirmBy).getTime()).toBeGreaterThan(Date.now());
  const oid = vo._id;
  expect((await req("POST", `/vendor/orders/${oid}/shipped`, V, {})).status).toBe(404);
  expect((await req("POST", `/vendor/orders/${oid}/have-it`, V, {})).message).toContain("bring it to ATP");
  // ATP's view of the vendor's part: contact details and deadlines, and chasing them.
  const ov = await req("GET", "/store/admin/overview", A);
  expect(ov.vendorDeadlines).toEqual({ confirmHours: 24, bringDays: 2 });
  const ovPart = ov.orders.find((o: any) => o._id === oid).parts.find((p: any) => p.vendor);
  expect(ovPart.vendor).toMatchObject({ businessName: expect.any(String), contactName: expect.any(String), phone: expect.any(String), email: "chidi@net.test" });
  mails.length = 0;
  const reminded = await req("POST", `/store/admin/orders/${oid}/parts/${vid}/remind`, A, { note: "Call us when you set off" });
  expect(reminded.message).toContain("Reminder emailed");
  const remindMail = mails.find(m => m.to === "chidi@net.test");
  expect(remindMail.subject).toContain("what ATP needs from you"); expect(remindMail.html).toContain("bring it to ATP by"); expect(remindMail.html).toContain("Call us when you set off");
  expect((await req("POST", `/store/admin/orders/${oid}/parts/${vid}/remind`, A, {})).status).toBe(429);
  expect((await req("POST", `/store/admin/orders/${oid}/parts/${vid}/have-it`, A, {})).status).toBe(400);
  expect((await req("POST", `/store/admin/orders/${oid}/parts/${vid}/note`, A, { note: "x" })).status).toBe(400);
  const noted = await req("POST", `/store/admin/orders/${oid}/parts/${vid}/note`, A, { note: "Called Chidi: bringing it tomorrow at 10" });
  expect(noted.order.history.at(-1)).toMatchObject({ note: "Called Chidi: bringing it tomorrow at 10" });
  expect(noted.order.history.at(-1).status).toContain("Note about");
  expect((await req("POST", `/store/admin/orders/${oid}/parts/${vid}/ship-it`, A, {})).status).toBe(404);
  const sum2 = (await req("GET", "/vendor/me", V)).summary;
  expect(sum2.toConfirm).toBe(0); expect(sum2.toBring).toBe(1);
  expect((await req("POST", `/vendor/orders/${oid}/dropped`, V, {})).message).toContain("ATP will check");
  expect(mails.some(m => m.to === "team@atp.test" && m.subject.includes("vendor items to check"))).toBe(true);
  expect((await req("POST", `/store/admin/orders/${oid}/parts/${vid}/at-atp`, A, {})).message).toContain("Already recorded");
  // ATP can't ship until it has checked the vendor's items.
  expect((await req("PUT", `/store/admin/orders/${oid}/status`, A, { status: "Shipped" })).status).toBe(409);
  expect((await req("GET", "/vendor/payouts", V)).payables.length).toBe(0);
  // Checked and passed: the vendor is owed straight away (they're paid when ATP has the item).
  expect((await req("POST", `/store/admin/orders/${oid}/parts/${vid}/check`, S, { ok: true, note: "Sealed, genuine" })).message).toContain("owed");
  expect((await req("POST", `/store/admin/orders/${oid}/parts/${vid}/check`, S, { ok: true })).status).toBe(400);
  expect(mails.some(m => m.to === "chidi@net.test" && m.subject.includes("received and checked"))).toBe(true);
  let pay1 = await req("GET", "/vendor/payouts", V);
  expect(pay1.payables.length).toBe(1); expect(pay1.totals.owed).toBe(104000);
  // ATP ships to the buyer, then records proof of delivery.
  expect((await req("PUT", `/store/admin/orders/${oid}/status`, S, { status: "Shipped" })).status).toBe(200);
  let o: any = await db.collection("storeorders").findOne({ _id: new mongoose.Types.ObjectId(oid) });
  expect(o.status).toBe("Shipped");
  expect(await db.collection("notifications").countDocuments({ title: `Order ${o.orderNumber} is on its way` })).toBe(1);
  await req("PUT", `/store/admin/orders/${oid}/status`, S, { status: "Delivered", proof: { photo: "https://img.test/door.jpg", note: "Handed to Amaka at the gate" } });
  o = await db.collection("storeorders").findOne({ _id: o._id });
  expect(o.status).toBe("Delivered"); expect(o.deliveryProof.photo).toBe("https://img.test/door.jpg");
  expect((await req("POST", `/store/orders/${oid}/received`, U)).message).toContain("Thanks");
  expect((await req("POST", `/store/orders/${oid}/received`, U)).status).toBe(400);
  // The buyer's copy of the order never names the vendor or shows ATP's internal notes.
  const mine = JSON.stringify((await req("GET", "/store/orders/me", U)).orders);
  expect(mine).not.toContain("Net Gains"); expect(mine).not.toContain("Sealed, genuine"); expect(mine).not.toContain("vendorPrice"); expect(mine).not.toContain("parts");
  expect(mine).toContain("Payment received"); expect(mine).toContain("On its way");

  // A problem report holds the money; answering without a refund releases it.
  const comp = await req("POST", `/store/orders/${oid}/complaints`, U, { type: "faulty", message: "The frame is cracked near the throat", photos: ["https://img.test/proof.jpg"], wants: "replacement" });
  expect((await req("GET", "/vendor/payouts", V)).totals.held).toBe(104000);
  await req("PUT", `/store/admin/complaints/${comp.complaint._id}`, A, { status: "resolved", resolution: "Checked photos; it's cosmetic, cover tape sent", outcome: "no_action" });
  expect((await req("GET", "/vendor/payouts", V)).totals.owed).toBe(104000);

  // Payouts: Finance only, need the transfer reference, and new bank details need confirming.
  await req("PUT", "/vendor/me", V, { bank: { bankName: "GTBank", accountNumber: "0123456789", accountName: "Net Gains Ltd" } });
  expect(mails.some(m => m.to === "team@atp.test" && m.subject.includes("bank details changed"))).toBe(true);
  expect((await req("GET", "/store/admin/payouts", S)).status).toBe(403);
  const po = await req("GET", "/store/admin/payouts", A);
  expect(po.vendors[0].owed).toBe(104000); expect(po.vendors[0].vendor.bankNeedsCheck).toBe(true);
  const ids = po.vendors[0].lines.map((l: any) => l._id);
  expect((await req("POST", "/store/admin/payouts/pay", A, { vendorId: vid, ids, transferReference: "" })).status).toBe(400);
  expect((await req("POST", "/store/admin/payouts/pay", A, { vendorId: vid, ids, transferReference: "GTB-77812" })).status).toBe(409);
  expect((await req("POST", "/store/admin/payouts/pay", A, { vendorId: vid, ids, transferReference: "GTB-77812", confirmBank: true })).total).toBe(104000);
  expect(mails.some(m => m.to === "chidi@net.test" && m.subject.includes("paid you"))).toBe(true);
  expect((await req("GET", "/vendor/payouts", V)).totals.paid).toBe(104000);
  // Staff don't see bank details in the vendor list.
  expect((await req("GET", "/store/admin/vendors", S)).vendors[0].bank).toBeUndefined();
  expect((await req("GET", "/store/admin/vendors", A)).vendors[0].bank.accountNumber).toBe("0123456789");

  // A refund after ATP paid the vendor creates money to get back.
  expect((await req("POST", `/store/admin/orders/${oid}/refund`, A, { reason: "Returned faulty", restock: false })).status).toBe(200);
  const after = await req("GET", "/vendor/payouts", V);
  expect(after.payables.find((p: any) => p.kind === "recover").amount).toBe(-104000);

  // Second order, cancelled before sending: vendor told not to send, stock back, nothing owed.
  await req("PUT", `/vendor/products/${pid}`, V, { ...item, vendorPrice: 52000, stock: 2 });
  const c2 = await req("POST", "/store/checkout", U, { items: [{ productId: pid, quantity: 1 }], delivery: dlv, deliveryMethod: "abuja" });
  const raw2 = JSON.stringify({ event: "charge.success", data: { reference: c2.order.paymentReference, amount: 6800000 } });
  await fetch(`${base}/webhook/paystack`, { method: "POST", headers: { "content-type": "application/json", "x-paystack-signature": crypto.createHmac("sha512", "sk_test_x").update(raw2).digest("hex") }, body: raw2 });
  expect((await req("POST", `/store/admin/orders/${c2.order._id}/cancel`, A, { reason: "Buyer changed their mind", restock: true })).status).toBe(200);
  expect(mails.some(m => m.to === "chidi@net.test" && m.subject.includes("cancelled") && m.html.includes("don't bring"))).toBe(true);
  expect((await req("GET", "/vendor/products", V)).products[0].stock).toBe(2);
  expect((await req("POST", `/vendor/orders/${c2.order._id}/have-it`, V, {})).status).toBe(400);
  expect((await req("GET", "/vendor/orders", V)).orders.find((x: any) => x._id === c2.order._id).cancelled).toBe(true);

  // Pausing a vendor takes their items off sale and signs them out.
  await req("PUT", `/store/admin/vendors/${vid}/status`, A, { status: "suspended", note: "Quality check" });
  expect((await req("GET", "/store/products", H(""))).products.length).toBe(0);
  expect((await req("GET", "/vendor/me", V)).status).toBe(401);
  await req("PUT", `/store/admin/vendors/${vid}/status`, A, { status: "approved" });
  expect((await req("GET", "/store/products", H(""))).products.length).toBe(1);

  // Password reset by emailed code.
  await req("POST", "/vendor/forgot-password", H(""), { email: "chidi@net.test" });
  const code = mails.filter(m => m.subject.includes("reset code")).at(-1).html.match(/>(\d{6})</)[1];
  expect((await req("POST", "/vendor/reset-password", H(""), { email: "chidi@net.test", code: "000000", newPassword: "newpass123" })).status).toBe(400);
  expect((await req("POST", "/vendor/reset-password", H(""), { email: "chidi@net.test", code, newPassword: "newpass123" })).status).toBe(200);
  expect((await req("POST", "/vendor/login", H(""), { email: "chidi@net.test", password: "newpass123" })).token).toBeTruthy();
  await mongoose.disconnect();
}, 30000);
