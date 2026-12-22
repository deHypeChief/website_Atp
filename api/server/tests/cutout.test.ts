import { test, expect, mock } from "bun:test";
import mongoose from "mongoose";
import { Elysia } from "elysia";

// Photo storage is replaced by an in-memory store; the image service is the real one on :8077.
const stored: Record<string, { type: string, size: number }> = {};
mock.module("../src/config/r2.config", () => ({
  isR2Configured: true,
  buildObjectKey: (ext: string, folder = "atp") => `${folder}/${Math.random().toString(36).slice(2)}.${ext}`,
  uploadToR2: async (key: string, body: Buffer, type: string) => { stored[key] = { type, size: body.length }; return `https://cdn.test/${key}`; },
  deleteFromR2: async () => {}, r2KeyFromUrl: () => null, isOwnImageUrl: (u: string) => String(u).startsWith("https://cdn.test/"), r2PublicUrl: (k: string) => `https://cdn.test/${k}`, default: {},
}));
mock.module("../src/config/nodemail.config", () => ({ default: { sendMail: async () => ({}) }, transporter: { sendMail: async () => ({}), verify: async () => true } }));
process.env.IMAGING_URL = "http://127.0.0.1:8077"; process.env.IMAGING_TOKEN = "test-imaging-token-0123456789";

test.skipIf(!process.env.IMAGING_TEST)("item photos are cut out and items keep front, back and details", async () => {
  await mongoose.connect(`${process.env.TEST_MONGO_URL || "mongodb://127.0.0.1:27999"}/zz_cutout`); await mongoose.connection.db!.dropDatabase(); await mongoose.connection.db!.collection("adminsecuritypolicies").insertOne({ key: "primary", requireTwoStep: false }); // admins in these tests sign in without two-step
  const { default: vendor } = await import("../src/routes/vendor/plugin");
  const { default: store } = await import("../src/routes/store/plugin");
  const base = `http://localhost:${new Elysia().use(vendor).use(store).listen(0).server!.port}`;
  const db = mongoose.connection.db!;
  const j = async (r: Response) => ({ status: r.status, ...(await r.json().catch(() => ({})) as any) });
  const { VendorInvite, hashInvite } = await import("../src/routes/vendor/invite.model");
  await VendorInvite.create({ codeHash: hashInvite("inv-cut"), expiresAt: new Date(Date.now() + 86400_000) });
  const applied = await j(await fetch(base + "/vendor/apply", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ invite: "inv-cut", businessName: "Kit Room", contactName: "Bola", email: "bola@kit.test", phone: "0803 111 2222", city: "Abuja", sells: "Tees and jerseys", password: "secret123", agree: true }) }));
  await db.collection("vendors").updateOne({ _id: new mongoose.Types.ObjectId(applied.vendor._id) }, { $set: { status: "approved" } });
  const login = await j(await fetch(base + "/vendor/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "bola@kit.test", password: "secret123" }) }));
  const auth = { authorization: `Bearer ${login.token}` };

  const send = async (path: string, type = "image/jpeg") => { const f = new FormData(); f.append("image", new File([await Bun.file(path).arrayBuffer()], "p.jpg", { type })); return j(await fetch(base + "/vendor/uploads/item-photo", { method: "POST", headers: auth, body: f })); };
  const front = await send("/tmp/rb/tee.jpg");
  expect(front.status).toBe(200); expect(front.cutout).toBe(true);
  expect(front.imageUrl).toContain("/cutouts/"); expect(front.originalUrl).toContain("/vendor-photos/");
  expect(Object.values(stored).filter(s => s.type === "image/webp").length).toBe(1);
  const back = await send("/tmp/rb/tee-back.jpg");
  expect(back.cutout).toBe(true);
  // Not a photo: refused before anything is stored.
  const bad = new FormData(); bad.append("image", new File(["hello"], "x.txt", { type: "text/plain" }));
  expect((await j(await fetch(base + "/vendor/uploads/item-photo", { method: "POST", headers: auth, body: bad }))).status).toBe(415);

  const H = { ...auth, "content-type": "application/json" };
  const item = { name: "Club tee", description: "New black ATP club tee, cotton", category: "Apparel", vendorPrice: 9000, stock: 3,
    images: [front.imageUrl], photoOriginals: [front.originalUrl], cutout: true,
    details: [{ key: "brand", value: "ATP" }, { key: "fit", value: "Regular" }, { key: "other", label: "Print", value: "Gold number" }, { key: "other", value: "no label" }, { key: "bad key!", value: "x" }] };
  // Clothing needs a back photo.
  expect((await j(await fetch(base + "/vendor/products", { method: "POST", headers: H, body: JSON.stringify(item) }))).message).toContain("back");
  const made = await j(await fetch(base + "/vendor/products", { method: "POST", headers: H, body: JSON.stringify({ ...item, images: [front.imageUrl, back.imageUrl], photoOriginals: [front.originalUrl, back.originalUrl] }) }));
  expect(made.status).toBe(201);
  expect(made.product.cutout).toBe(true);
  expect(made.product.details.map((d: any) => d.key)).toEqual(["brand", "fit", "other"]);
  // Rackets don't need a back photo.
  expect((await j(await fetch(base + "/vendor/products", { method: "POST", headers: H, body: JSON.stringify({ ...item, name: "Racket", category: "Rackets", images: [front.imageUrl] }) }))).status).toBe(201);
  // Changing a detail sends it back for review.
  await db.collection("products").updateOne({ _id: new mongoose.Types.ObjectId(made.product._id) }, { $set: { review: { status: "approved" }, active: true, price: 15000 } });
  const changed = await j(await fetch(base + `/vendor/products/${made.product._id}`, { method: "PUT", headers: H, body: JSON.stringify({ ...item, images: [front.imageUrl, back.imageUrl], details: [{ key: "brand", value: "ATP Royale" }] }) }));
  expect(changed.product.state).toBe("in_review");
  // Buyers see the cut-outs and details, never the original photos.
  await db.collection("products").updateOne({ _id: new mongoose.Types.ObjectId(made.product._id) }, { $set: { review: { status: "approved" }, active: true } });
  const pub = await j(await fetch(base + "/store/products"));
  const p = pub.products.find((x: any) => x._id === made.product._id);
  expect(p.cutout).toBe(true); expect(p.details[0]).toEqual({ key: "brand", label: "", value: "ATP Royale" }); expect(p.photoOriginals).toBeUndefined();
}, 120000);
