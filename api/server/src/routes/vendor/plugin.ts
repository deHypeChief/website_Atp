import { cutOut } from "../../lib/imaging";
import { buildObjectKey, isR2Configured, uploadToR2 } from "../../config/r2.config";
import Elysia from "elysia";
import { jwt } from "@elysiajs/jwt";
import crypto, { randomInt } from "crypto";
import Vendor from "./vendor.model";
import VendorResetCode, { VENDOR_RESET_MINUTES } from "./resetCode.model";
import VendorPayable from "./payable.model";
import Product from "../store/product.model";
import StoreOrder from "../store/order.model";
import StoreSettings from "../store/settings.model";
import { readStock } from "../store/stock";
import { VENDOR_BRING_DAYS, addHistory } from "../store/service";
import { handleImageUpload, sniffImageType } from "../uploads/plugin";
import { VendorInvite, hashInvite, inviteOpen } from "./invite.model";
import { hit } from "../../lib/rateLimit";
import { dropoffNote, ensureParts, esc, mailAtpTeam, mailVendor } from "./service";

/**
 * The vendor portal's API (/vendor). Vendors apply, and once ATP approves them they list
 * items at their own price, keep their stock up to date, send paid orders to buyers and see
 * what ATP owes them. They never see ATP's selling price or the buyer's payment.
 */

const vendorJwt = new Elysia({ name: "vendorJwt" }).use(jwt({
  name: "vendorJwt",
  // Its own secret when set; otherwise derived from the user secret so vendor and player tokens never mix.
  secret: (Bun.env.VENDOR_JWT || `${Bun.env.USER_JWT}:vendor`) as string,
  exp: "7d",
}));

const PUBLIC_FIELDS = "-password";
const emailOk = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const digits = (s: string) => String(s || "").replace(/\D/g, "");
const clean = (v: unknown, max = 200) => String(v ?? "").trim().slice(0, max);
const hashCode = (code: string, id: unknown) => crypto.createHash("sha256").update(`${id}:${code}`).digest("hex");
const slugify = (value: string) => value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

const vendorView = (v: any) => {
  const o = typeof v.toObject === "function" ? v.toObject() : { ...v };
  delete o.password; delete o.tokenVersion;
  return o;
};

/** Signed-in vendor, any status (a pending vendor can see their application). */
const vendorAuth = (app: Elysia) => app.use(vendorJwt).derive(async ({ vendorJwt, set, request: { headers } }) => {
  const token = headers.get("authorization")?.split(" ")[1];
  const payload: any = token ? await vendorJwt.verify(token) : null;
  if (!payload?.vendorId || payload.kind !== "vendor") { set.status = 401; throw new Error("Please sign in to the vendor portal"); }
  const vendor: any = await Vendor.findById(payload.vendorId);
  if (!vendor || (vendor.tokenVersion || 0) !== (payload.v || 0)) { set.status = 401; throw new Error("Please sign in again"); }
  return { vendor };
});

/** Only approved vendors can list items, see orders and payouts. */
const needApproved = (vendor: any, set: any) => {
  if (vendor.status === "approved") return null;
  set.status = 403;
  return { message: vendor.status === "pending" ? "ATP is still reviewing your application." : vendor.status === "suspended" ? "Your vendor account is paused. Contact ATP." : "Your application wasn't approved." };
};

/** A vendor's listing as they see it: no ATP selling price. */
const listingView = (p: any) => {
  const o = typeof p.toObject === "function" ? p.toObject() : { ...p };
  delete o.price; delete o.compareAtPrice; delete o.featured; delete o.badge;
  o.state = o.vendorArchived ? "archived" : o.review?.status === "submitted" ? "in_review" : o.review?.status === "rejected" ? "changes_needed" : o.vendorPaused ? "paused" : o.active ? "on_sale" : "hidden";
  return o;
};

/** Types of item whose back looks different, so the back photo is required. */
const BACK_PHOTO_NEEDED = ["Apparel", "Shoes", "Bags"];

/** Reads a listing from the vendor's form. Returns an error message or the fields. */
function readListing(data: any): { error: string } | { fields: any } {
  const name = clean(data.name, 120);
  const description = clean(data.description, 4000);
  const vendorPrice = Number(data.vendorPrice);
  if (name.length < 3) return { error: "Give the item a name" };
  if (description.length < 10) return { error: "Describe the item: what it is, its condition, what's included" };
  if (!Number.isInteger(vendorPrice) || vendorPrice < 100) return { error: "Enter your price per item in whole naira" };
  const images = (Array.isArray(data.images) ? data.images : []).map((u: any) => String(u)).filter((u: string) => /^https:\/\//.test(u)).slice(0, 8);
  if (!images.length) return { error: "Add at least one photo" };
  const sizes = (Array.isArray(data.sizes) ? data.sizes : []).map((x: any) => clean(x, 20)).filter(Boolean).slice(0, 20);
  const colors = (Array.isArray(data.colors) ? data.colors : []).map((c: any) => ({ name: clean(c?.name, 40), stock: Math.max(0, Math.floor(Number(c?.stock) || 0)) })).filter((c: any) => c.name).slice(0, 12);
  const variants = (Array.isArray(data.variants) ? data.variants : []).map((v: any) => ({ size: clean(v?.size, 20), color: clean(v?.color, 40), stock: Math.max(0, Math.floor(Number(v?.stock) || 0)) })).filter((v: any) => v.size);
  const stock = Math.max(0, Math.floor(Number(data.stock) || 0));
  const category = clean(data.category, 40) || "Gear";
  if (BACK_PHOTO_NEEDED.includes(category) && images.length < 2) return { error: "Add a photo of the front and a photo of the back" };
  const details = (Array.isArray(data.details) ? data.details : [])
    .map((d: any) => ({ key: clean(d?.key, 24), label: clean(d?.label, 30), value: clean(d?.value, 60) }))
    .filter((d: any) => /^[a-zA-Z]{2,24}$/.test(d.key) && d.value && (d.key !== "other" || d.label))
    .slice(0, 12);
  const photoOriginals = (Array.isArray(data.photoOriginals) ? data.photoOriginals : []).map((u: any) => String(u || "")).filter((u: string) => !u || /^https:\/\//.test(u)).slice(0, 8);
  const cutout = Boolean(data.cutout) && images.length >= 1;
  const fields = { name, description, category, vendorPrice, images, cutout, photoOriginals, details, ...readStock({ sizes, colors, variants, stock }) };
  return { fields };
}

/** Changes that need ATP to look again (anything except stock). */
const needsReview = (before: any, after: any) =>
  before.name !== after.name || before.description !== after.description || before.category !== after.category ||
  before.vendorPrice !== after.vendorPrice || JSON.stringify(before.images || []) !== JSON.stringify(after.images || []) ||
  JSON.stringify(before.sizes || []) !== JSON.stringify(after.sizes || []) ||
  JSON.stringify((before.details || []).map((d: any) => [d.key, d.label, d.value])) !== JSON.stringify((after.details || []).map((d: any) => [d.key, d.label, d.value])) ||
  JSON.stringify((before.colors || []).map((c: any) => c.name)) !== JSON.stringify((after.colors || []).map((c: any) => c.name));

async function uniqueSlug(base: string) {
  const root = slugify(base) || "item";
  for (let i = 0; i < 20; i++) {
    const slug = i ? `${root}-${crypto.randomBytes(2).toString("hex")}` : root;
    if (!(await Product.exists({ slug }))) return slug;
  }
  return `${root}-${Date.now()}`;
}

/**
 * An order as the vendor sees it: only their lines and where it stands. Never the buyer: ATP
 * ships every order itself, so vendors only need to bring their items to ATP.
 */
function orderForVendor(order: any, vendorId: string, dropoff = "") {
  ensureParts(order);
  const part = order.parts.find((p: any) => String(p.vendor || "") === vendorId) || {};
  const lines = order.items.filter((i: any) => String(i.vendor || "") === vendorId)
    .map((i: any) => ({ name: i.name, image: i.image, size: i.size, color: i.color, quantity: i.quantity - (i.refundedQuantity || 0), vendorPrice: i.vendorPrice || 0 }))
    .filter((l: any) => l.quantity > 0);
  const lastCheck = (part.checks || []).at(-1);
  const start = new Date(part.dueFrom || order.paidAt || order.createdAt);
  return {
    _id: order._id, orderNumber: order.orderNumber, paidAt: order.paidAt, createdAt: order.createdAt,
    cancelled: order.status === "Cancelled" || part.status === "cancelled",
    refunded: order.paymentStatus === "Refunded" || order.refund?.status === "pending" || order.refund?.status === "processed",
    part: {
      status: part.status, confirmedAt: part.confirmedAt, droppedAt: part.droppedAt, checkedAt: part.checkedAt, note: part.note,
      lastCheck: lastCheck ? { ok: lastCheck.ok, note: lastCheck.note, at: lastCheck.at } : null,
      confirmBy: new Date(start.getTime() + 24 * 3600_000),
      bringBy: new Date(start.getTime() + VENDOR_BRING_DAYS * 864e5),
    },
    dropoff,
    lines, amount: lines.reduce((s: number, l: any) => s + l.vendorPrice * l.quantity, 0),
  };
}

const portal = new Elysia()
  .use(vendorAuth)
  .get("/me", async ({ vendor }) => {
    // Opening the portal counts as activity, as signing in does (for the inactivity pause).
    if (!vendor.lastLoginAt || Date.now() - new Date(vendor.lastLoginAt).getTime() > 864e5 || vendor.inactivityWarnedAt) {
      await Vendor.updateOne({ _id: vendor._id }, { $set: { lastLoginAt: new Date() }, $unset: { inactivityWarnedAt: 1 } });
    }
    const [listings, changesNeeded, open, money] = await Promise.all([
      Product.countDocuments({ vendor: vendor._id, vendorArchived: { $ne: true } }),
      Product.countDocuments({ vendor: vendor._id, vendorArchived: { $ne: true }, "review.status": "rejected" }),
      StoreOrder.find({ paymentStatus: "Paid", status: "Processing", parts: { $elemMatch: { vendor: vendor._id, status: "to_send" } } }).select("parts paidAt createdAt").lean(),
      VendorPayable.aggregate([{ $match: { vendor: vendor._id, status: { $in: ["owed", "held"] } } }, { $group: { _id: "$status", total: { $sum: "$amount" } } }]),
    ]);
    // What the vendor has to do next, with the nearest deadline for each.
    let toConfirm = 0, toBring = 0, confirmBy: Date | null = null, bringBy: Date | null = null;
    for (const order of open as any[]) {
      const part = (order.parts || []).find((p: any) => String(p.vendor) === String(vendor._id) && p.status === "to_send");
      if (!part) continue;
      const start = new Date(part.dueFrom || order.paidAt || order.createdAt).getTime();
      if (!part.confirmedAt) { toConfirm++; const by = new Date(start + 24 * 3600_000); if (!confirmBy || by < confirmBy) confirmBy = by; }
      else { toBring++; const by = new Date(start + VENDOR_BRING_DAYS * 864e5); if (!bringBy || by < bringBy) bringBy = by; }
    }
    const owed = money.find((m: any) => m._id === "owed")?.total || 0, held = money.find((m: any) => m._id === "held")?.total || 0;
    const s: any = await StoreSettings.findOne({ key: "primary" }).lean();
    return { vendor: vendorView(vendor), summary: { listings, changesNeeded, toSend: toConfirm + toBring, toConfirm, toBring, confirmBy, bringBy, owed: owed + held, pending: owed, held }, support: { phone: s?.supportPhone || "", email: s?.supportEmail || "" } };
  })
  .put("/me", async ({ vendor, body, set }) => {
    const data = (body || {}) as any;
    for (const key of ["contactName", "city", "address"]) if (key in data) vendor[key] = clean(data[key], key === "address" ? 300 : 80);
    if ("phone" in data) { if (digits(data.phone).length < 10) { set.status = 400; return { message: "Enter a phone number ATP can reach you on" }; } vendor.phone = clean(data.phone, 30); }
    let bankChanged = false;
    if (data.bank) {
      const bank = { bankName: clean(data.bank.bankName, 80), accountNumber: digits(data.bank.accountNumber).slice(0, 10), accountName: clean(data.bank.accountName, 120) };
      if (bank.accountNumber && bank.accountNumber.length !== 10) { set.status = 400; return { message: "Account numbers are 10 digits" }; }
      bankChanged = bank.bankName !== (vendor.bank?.bankName || "") || bank.accountNumber !== (vendor.bank?.accountNumber || "") || bank.accountName !== (vendor.bank?.accountName || "");
      if (bankChanged) { vendor.bank = { ...bank, updatedAt: new Date() }; vendor.bankConfirmedAt = undefined; }
    }
    await vendor.save();
    if (bankChanged) {
      // In case it wasn't them: the vendor and ATP both hear about a bank change.
      await mailVendor(vendor, "Your ATP payout bank details changed", `<p>The bank account ATP pays you into was changed to ${esc(vendor.bank.bankName)}, account ending ${esc(vendor.bank.accountNumber.slice(-4))}.</p><p>If this wasn't you, call ATP straight away.</p>`);
      await mailAtpTeam(`Vendor bank details changed: ${vendor.businessName}`, `<p>${esc(vendor.businessName)} changed their payout bank details. Confirm the new account with them by phone before the next payout.</p>`);
    }
    return { message: bankChanged ? "Saved. ATP will confirm your new bank details with you before the next payout." : "Saved", vendor: vendorView(vendor) };
  })
  .put("/me/password", async ({ vendor, body, set }) => {
    const { current, next } = (body || {}) as any;
    const withPassword: any = await Vendor.findById(vendor._id).select("+password");
    if (!(await Bun.password.verify(String(current || ""), withPassword.password))) { set.status = 400; return { message: "Your current password isn't right" }; }
    if (String(next || "").length < 8) { set.status = 400; return { message: "Use at least 8 characters" }; }
    withPassword.password = await Bun.password.hash(String(next));
    withPassword.tokenVersion = (withPassword.tokenVersion || 0) + 1;
    await withPassword.save();
    return { message: "Password changed. Sign in again with your new password." };
  })
  .post("/uploads/image", async ({ vendor, body, set }) => needApproved(vendor, set) || handleImageUpload(body, set))
  // A front or back photo of an item: kept as sent, and turned into a background-free cut-out.
  .post("/uploads/item-photo", async ({ vendor, body, set }) => {
    const blocked = needApproved(vendor, set); if (blocked) return blocked;
    const file = (body as any)?.image;
    if (!(file instanceof File)) { set.status = 400; return { message: "Choose a photo" }; }
    if (file.size > 12 * 1024 * 1024) { set.status = 413; return { message: "Photos must be 12 MB or smaller" }; }
    if (!isR2Configured) { set.status = 503; return { message: "Photo storage isn't set up. Contact ATP." }; }
    // The file's own bytes decide its type, not the label the browser sends.
    const bytes = Buffer.from(await file.arrayBuffer());
    const realType = sniffImageType(bytes);
    if (!realType || realType === "image/gif") { set.status = 415; return { message: "Upload a JPG, PNG or WebP photo" }; }
    const ext = realType === "image/png" ? "png" : realType === "image/webp" ? "webp" : "jpg";
    try {
      const originalUrl = await uploadToR2(buildObjectKey(ext, "vendor-photos"), bytes, realType);
      const cut = await cutOut(file);
      if (!cut.ok) return { imageUrl: originalUrl, originalUrl, cutout: false, message: cut.message };
      const imageUrl = await uploadToR2(buildObjectKey("webp", "cutouts"), cut.image, "image/webp");
      return { imageUrl, originalUrl, cutout: true };
    } catch (error) {
      console.error("Item photo upload failed", error);
      set.status = 502; return { message: "The photo couldn't be uploaded. Try again." };
    }
  })
  // ---- Listings ----
  .get("/products", async ({ vendor, set }) => {
    const blocked = needApproved(vendor, set); if (blocked) return blocked;
    const products = await Product.find({ vendor: vendor._id, vendorArchived: { $ne: true } }).sort({ updatedAt: -1 });
    return { products: products.map(listingView) };
  })
  .post("/products", async ({ vendor, body, set }) => {
    const blocked = needApproved(vendor, set); if (blocked) return blocked;
    const read = readListing(body || {});
    if ("error" in read) { set.status = 400; return { message: read.error }; }
    const product = await Product.create({ ...read.fields, slug: await uniqueSlug(read.fields.name), collection: "ATP ROYALE", price: 0, active: false, vendor: vendor._id, review: { status: "submitted", submittedAt: new Date() } });
    await mailAtpTeam(`New item to review from ${vendor.businessName}`, `<p>${esc(vendor.businessName)} listed <strong>${esc(product.name)}</strong> at ₦${read.fields.vendorPrice.toLocaleString("en-NG")}. Review it and set the ATP price in Store → Vendor items.</p>`);
    set.status = 201;
    return { message: "Sent to ATP for review. You'll get an email when it's on sale.", product: listingView(product) };
  })
  .put("/products/:id", async ({ vendor, params: { id }, body, set }) => {
    const blocked = needApproved(vendor, set); if (blocked) return blocked;
    const product: any = await Product.findOne({ _id: id, vendor: vendor._id, vendorArchived: { $ne: true } });
    if (!product) { set.status = 404; return { message: "Item not found" }; }
    const read = readListing(body || {});
    if ("error" in read) { set.status = 400; return { message: read.error }; }
    const review = needsReview(product, read.fields);
    Object.assign(product, read.fields);
    if (review) {
      // Off sale until ATP looks again, so a new price or photo never goes live unchecked.
      product.review = { status: "submitted", submittedAt: new Date(), note: "" };
      product.active = false;
      await mailAtpTeam(`Changed item to review from ${vendor.businessName}`, `<p>${esc(vendor.businessName)} changed <strong>${esc(product.name)}</strong> (their price is now ₦${product.vendorPrice.toLocaleString("en-NG")}). It's off sale until it's reviewed.</p>`);
    }
    await product.save();
    return { message: review ? "Changes sent to ATP for review. The item is off sale until then." : "Stock updated", product: listingView(product) };
  })
  .post("/products/:id/pause", async ({ vendor, params: { id }, body, set }) => {
    const blocked = needApproved(vendor, set); if (blocked) return blocked;
    const product: any = await Product.findOne({ _id: id, vendor: vendor._id, vendorArchived: { $ne: true } });
    if (!product) { set.status = 404; return { message: "Item not found" }; }
    const paused = Boolean((body as any)?.paused);
    product.vendorPaused = paused;
    product.active = !paused && product.review?.status === "approved" && product.price > 0;
    await product.save();
    return { message: paused ? "Paused: it's off sale until you turn it back on" : product.active ? "Back on sale" : "Turned on. It goes on sale once ATP approves it.", product: listingView(product) };
  })
  .delete("/products/:id", async ({ vendor, params: { id }, set }) => {
    const blocked = needApproved(vendor, set); if (blocked) return blocked;
    const product: any = await Product.findOneAndUpdate({ _id: id, vendor: vendor._id }, { $set: { vendorArchived: true, active: false } }, { new: true });
    if (!product) { set.status = 404; return { message: "Item not found" }; }
    return { message: "Removed from your items" };
  })
  // ---- Orders ----
  .get("/orders", async ({ vendor, set }) => {
    const blocked = needApproved(vendor, set); if (blocked) return blocked;
    const orders = await StoreOrder.find({ "items.vendor": vendor._id, paymentStatus: { $in: ["Paid", "Refunded"] } }).sort({ paidAt: -1 }).limit(200);
    const where = await dropoffNote();
    return { orders: orders.map(o => orderForVendor(o, String(vendor._id), where)) };
  })
  .post("/orders/:id/:step", async ({ vendor, params: { id, step }, body, set }) => {
    const blocked = needApproved(vendor, set); if (blocked) return blocked;
    if (!["have-it", "dropped", "problem"].includes(step)) { set.status = 404; return { message: "Not found" }; }
    const order: any = await StoreOrder.findOne({ _id: id, "items.vendor": vendor._id });
    if (!order) { set.status = 404; return { message: "Order not found" }; }
    if (order.paymentStatus !== "Paid" || order.status === "Cancelled") { set.status = 400; return { message: "This order was cancelled. Don't send it." }; }
    const note = clean((body as any)?.note, 300);
    if (step === "problem") {
      if (note.length < 5) { set.status = 400; return { message: "Tell ATP what the problem is" }; }
      ensureParts(order);
      const part = order.parts.find((p: any) => String(p.vendor || "") === String(vendor._id));
      if (part) part.note = note;
      addHistory(order, "Vendor problem", vendor.businessName, note);
      await order.save();
      await mailAtpTeam(`Vendor problem on order ${order.orderNumber}`, `<p>${esc(vendor.businessName)} says: ${esc(note)}</p><p>Open the order in the admin to sort it out with the buyer.</p>`);
      return { message: "ATP has been told and will contact you.", order: orderForVendor(order, String(vendor._id), await dropoffNote()) };
    }
    ensureParts(order);
    const part = order.parts.find((p: any) => String(p.vendor || "") === String(vendor._id));
    if (!part || part.status !== "to_send") return { message: "Already done", order: orderForVendor(order, String(vendor._id), await dropoffNote()) };
    if (step === "have-it") {
      if (part.confirmedAt) return { message: "Already confirmed", order: orderForVendor(order, String(vendor._id), await dropoffNote()) };
      part.confirmedAt = new Date();
      addHistory(order, "Vendor confirmed they have it", vendor.businessName);
    } else {
      if (!part.confirmedAt) part.confirmedAt = new Date();
      part.droppedAt = new Date();
      addHistory(order, "Vendor says they've brought it to ATP", vendor.businessName, note);
      await mailAtpTeam(`Order ${order.orderNumber}: vendor items to check`, `<p>${esc(vendor.businessName)} says they've brought their items for order ${esc(order.orderNumber)} to ATP. Check them in the admin (Store → Orders) so the order can go out.</p>`);
    }
    await order.save();
    return { message: step === "have-it" ? "Thanks. Now bring it to ATP within 2 days. Contact ATP if you need to know where." : "Thanks. ATP will check it and tell you when you're owed.", order: orderForVendor(order, String(vendor._id), await dropoffNote()) };
  })
  // ---- Money ----
  .get("/payouts", async ({ vendor, set }) => {
    const blocked = needApproved(vendor, set); if (blocked) return blocked;
    const payables = await VendorPayable.find({ vendor: vendor._id }).sort({ createdAt: -1 }).limit(500).lean();
    const sum = (status: string) => payables.filter((p: any) => p.status === status).reduce((s: number, p: any) => s + p.amount, 0);
    return { payables, totals: { owed: sum("owed"), held: sum("held"), paid: sum("paid") } };
  });

export default new Elysia({ prefix: "/vendor" })
  .use(vendorJwt)
  // Anyone can apply; nothing can be listed until ATP approves the application.
  // The apply page checks its invite link before showing the form.
  .get("/invite/:code", async ({ params: { code }, set }) => {
    const invite: any = await VendorInvite.findOne({ codeHash: hashInvite(String(code || "")) }).lean();
    if (!inviteOpen(invite)) { set.status = 404; return { ok: false, message: "This invite link has expired or was already used. Ask ATP for a new one." }; }
    return { ok: true, label: invite.label || "", expiresAt: invite.expiresAt };
  })
  .post("/apply", async ({ body, set, vendorJwt }) => {
    const d = (body || {}) as any;
    const email = clean(d.email, 120).toLowerCase();
    const application = {
      businessName: clean(d.businessName, 120), contactName: clean(d.contactName, 80), email,
      phone: clean(d.phone, 30), city: clean(d.city, 80), address: clean(d.address, 300), sells: clean(d.sells, 1000), cacNumber: clean(d.cacNumber, 30),
    };
    if (application.businessName.length < 2 || application.contactName.length < 2) { set.status = 400; return { message: "Add your business name and your name" }; }
    if (!emailOk(email)) { set.status = 400; return { message: "Enter a valid email address" }; }
    if (digits(application.phone).length < 10) { set.status = 400; return { message: "Enter a phone number ATP can reach you on" }; }
    if (application.sells.length < 10) { set.status = 400; return { message: "Tell us what you sell" }; }
    if (String(d.password || "").length < 8) { set.status = 400; return { message: "Choose a password of at least 8 characters" }; }
    if (d.agree !== true) { set.status = 400; return { message: "Please accept the vendor terms" }; }
    // By invitation only: the link an Owner made in the admin, used once.
    const code = String(d.invite || "").trim();
    const invite: any = code ? await VendorInvite.findOne({ codeHash: hashInvite(code) }) : null;
    if (!inviteOpen(invite)) { set.status = 403; return { message: "Vendor accounts are by invitation. This link has expired or was already used. Ask ATP for a new one." }; }
    if (await Vendor.exists({ email })) { set.status = 409; return { message: "There's already a vendor account with this email. Sign in instead." }; }
    const claimed = await VendorInvite.findOneAndUpdate({ _id: invite._id, usedAt: null, revokedAt: null }, { $set: { usedAt: new Date() } }, { new: true });
    if (!claimed) { set.status = 403; return { message: "This invite link was just used. Ask ATP for a new one." }; }
    const vendor: any = await Vendor.create({ ...application, password: await Bun.password.hash(String(d.password)), agreementAcceptedAt: new Date() });
    await VendorInvite.updateOne({ _id: invite._id }, { $set: { usedBy: vendor._id } });
    await mailVendor(vendor, "We've received your ATP vendor application", `<p>Thanks for applying to sell through ATP. We'll review your application and email you when it's approved.</p>`);
    await mailAtpTeam(`New vendor application: ${application.businessName}`, `<p>${esc(application.businessName)} (${esc(application.contactName)}, ${esc(application.phone)}) wants to sell: ${esc(application.sells)}</p><p>Review it in Store → Vendors.</p>`);
    set.status = 201;
    return { message: "Application received", token: await vendorJwt.sign({ vendorId: String(vendor._id), v: 0, kind: "vendor" }), vendor: vendorView(vendor) };
  })
  .post("/login", async ({ body, set, vendorJwt }) => {
    const email = clean((body as any)?.email, 120).toLowerCase();
    const password = String((body as any)?.password || "");
    const vendor: any = await Vendor.findOne({ email }).select("+password");
    if (vendor?.lockedUntil && new Date(vendor.lockedUntil) > new Date()) { set.status = 429; return { message: "Too many wrong tries. Wait 15 minutes or reset your password." }; }
    if (!vendor || !(await Bun.password.verify(password, vendor.password))) {
      if (vendor) {
        const fails = (vendor.loginFails || 0) + 1;
        await Vendor.updateOne({ _id: vendor._id }, fails >= 8 ? { $set: { loginFails: 0, lockedUntil: new Date(Date.now() + 15 * 60_000) } } : { $set: { loginFails: fails } });
      }
      set.status = 401; return { message: "That email and password don't match" };
    }
    vendor.loginFails = 0; vendor.lockedUntil = null;
    vendor.lastLoginAt = new Date();
    vendor.inactivityWarnedAt = undefined;
    await vendor.save();
    return { token: await vendorJwt.sign({ vendorId: String(vendor._id), v: vendor.tokenVersion || 0, kind: "vendor" }), vendor: vendorView(vendor) };
  })
  // Same two-step reset as players: a 6-digit code by email, then the code and a new password.
  .post("/forgot-password", async ({ body, set }) => {
    const email = clean((body as any)?.email, 120).toLowerCase();
    const sent = { message: `If ${email} has a vendor account, a 6-digit code is on its way. It works for ${VENDOR_RESET_MINUTES} minutes.` };
    if (!emailOk(email)) { set.status = 400; return { message: "Enter your email address" }; }
    const vendor: any = await Vendor.findOne({ email }).lean();
    if (!vendor) return sent;
    if (await VendorResetCode.exists({ vendor: vendor._id, createdAt: { $gt: new Date(Date.now() - 60_000) } })) return sent;
    if (!hit(`vendor-reset-codes:${vendor._id}`, 10, 24 * 60 * 60_000).ok) return sent;
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    await VendorResetCode.deleteMany({ vendor: vendor._id });
    await VendorResetCode.create({ vendor: vendor._id, token: hashCode(code, vendor._id) });
    const ok = await mailVendor(vendor, "Your ATP vendor password reset code", `<p>Use this code to choose a new password:</p><h2 style="letter-spacing:6px;font-size:32px">${code}</h2><p>It works for ${VENDOR_RESET_MINUTES} minutes, once. If you didn't ask for this, ignore this email.</p>`);
    if (!ok) { await VendorResetCode.deleteMany({ vendor: vendor._id }); set.status = 503; return { message: "We couldn't send the email just now. Try again in a few minutes." }; }
    return sent;
  })
  .post("/reset-password", async ({ body, set }) => {
    const { email, code, newPassword } = (body || {}) as any;
    const vendor: any = await Vendor.findOne({ email: clean(email, 120).toLowerCase() }).select("+password");
    const record: any = vendor ? await VendorResetCode.findOne({ vendor: vendor._id }).sort({ createdAt: -1 }) : null;
    if (!vendor || !record || record.expiresAt < new Date()) { set.status = 400; return { message: "This code has expired or was already used. Send a new one." }; }
    if (record.token !== hashCode(String(code || "").replace(/\s+/g, ""), vendor._id)) {
      record.attempts += 1;
      if (record.attempts >= 5) { await VendorResetCode.deleteMany({ vendor: vendor._id }); set.status = 400; return { message: "Too many wrong tries. Send a new code." }; }
      await record.save(); set.status = 400; return { message: "That code isn't right" };
    }
    if (String(newPassword || "").length < 8) { set.status = 400; return { message: "Use at least 8 characters" }; }
    vendor.password = await Bun.password.hash(String(newPassword));
    vendor.tokenVersion = (vendor.tokenVersion || 0) + 1;
    vendor.loginFails = 0; vendor.lockedUntil = null;
    await vendor.save();
    await VendorResetCode.deleteMany({ vendor: vendor._id });
    await mailVendor(vendor, "Your ATP vendor password was changed", `<p>Your vendor portal password was just changed. If this wasn't you, contact ATP straight away.</p>`);
    return { message: "Password changed. Sign in with your new password." };
  })
  .use(portal);
