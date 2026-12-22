import Elysia from "elysia";
import { isAdmin_Authenticated } from "../../middleware/isAdminAuth";
import { hasRole } from "../../lib/adminRoles";
import Vendor from "./vendor.model";
import VendorPayable from "./payable.model";
import Product from "../store/product.model";
import { esc, mailVendor, shopOrigin } from "./service";
import { VendorInvite, hashInvite, inviteOpen, newInviteCode } from "./invite.model";

/**
 * Admin side of vendors (/store/admin/...): approving applications, reviewing items and
 * setting ATP's price, and recording payouts made outside the app. Role rules for these
 * paths are in lib/adminRoles.ts (approvals: Owner; prices and payouts: Finance).
 */

const adminName = (admin: any) => admin?.adminName || admin?.adminEmail || "admin";
const naira = (n: number) => `₦${Math.round(n).toLocaleString("en-NG")}`;
const bankNeedsCheck = (v: any) => Boolean(v.bank?.accountNumber) && (!v.bankConfirmedAt || (v.bank?.updatedAt && new Date(v.bank.updatedAt) > new Date(v.bankConfirmedAt)));

/** Puts a vendor's approved items back on sale (or takes them all off). */
async function setVendorItemsLive(vendorId: any, live: boolean) {
  if (!live) return Product.updateMany({ vendor: vendorId }, { $set: { active: false } });
  return Product.updateMany({ vendor: vendorId, "review.status": "approved", vendorPaused: { $ne: true }, vendorArchived: { $ne: true }, price: { $gt: 0 } }, { $set: { active: true } });
}

export default new Elysia({ prefix: "/store/admin" })
  .use(isAdmin_Authenticated)
  // ---- Vendor invites (Owner only; see lib/adminRoles.ts) ----
  .get("/vendor-invites", async () => {
    const invites: any[] = await VendorInvite.find().populate("usedBy", "businessName").sort({ createdAt: -1 }).limit(100).lean();
    return { invites: invites.map(({ codeHash, ...i }) => ({ ...i, open: inviteOpen(i) })) };
  })
  .post("/vendor-invites", async ({ body, admin }: any) => {
    const label = String(body?.label || "").trim().slice(0, 120);
    const days = Math.min(30, Math.max(1, Math.round(Number(body?.days) || 7)));
    const code = newInviteCode();
    const invite = await VendorInvite.create({ codeHash: hashInvite(code), label, createdBy: adminName(admin), expiresAt: new Date(Date.now() + days * 86400_000) });
    // The link is shown once, now. Only its hash is kept.
    return { message: "Invite link made. Copy it now: it won't be shown again.", link: `${shopOrigin()}/vendor/apply?invite=${code}`, invite: { _id: invite._id, label, expiresAt: invite.expiresAt } };
  })
  .delete("/vendor-invites/:id", async ({ params: { id }, set }) => {
    const invite = await VendorInvite.findOneAndUpdate({ _id: id, usedAt: null, revokedAt: null }, { $set: { revokedAt: new Date() } }, { new: true }).catch(() => null);
    if (!invite) { set.status = 404; return { message: "That invite was already used or cancelled." }; }
    return { message: "Invite cancelled." };
  })
  .get("/vendors", async ({ adminRole }: any) => {
    const [vendors, live, review, owed] = await Promise.all([
      Vendor.find().sort({ status: 1, createdAt: -1 }).lean(),
      Product.aggregate([{ $match: { vendor: { $ne: null }, active: true } }, { $group: { _id: "$vendor", n: { $sum: 1 } } }]),
      Product.aggregate([{ $match: { vendor: { $ne: null }, "review.status": "submitted", vendorArchived: { $ne: true } } }, { $group: { _id: "$vendor", n: { $sum: 1 } } }]),
      VendorPayable.aggregate([{ $match: { status: { $in: ["owed", "held"] } } }, { $group: { _id: "$vendor", total: { $sum: "$amount" } } }]),
    ]);
    const count = (rows: any[], id: any, key = "n") => rows.find(r => String(r._id) === String(id))?.[key] || 0;
    const finance = hasRole(adminRole, "finance");
    return {
      vendors: vendors.map((v: any) => {
        const { password, tokenVersion, bank, ...rest } = v;
        return { ...rest, bank: finance ? bank : undefined, bankNeedsCheck: bankNeedsCheck(v), liveItems: count(live, v._id), inReview: count(review, v._id), owed: count(owed, v._id, "total") };
      }),
    };
  })
  .put("/vendors/:id/status", async ({ params: { id }, body, set, admin }: any) => {
    const { status, note } = (body || {}) as any;
    if (!["approved", "rejected", "suspended"].includes(status)) { set.status = 400; return { message: "Choose approve, decline or pause" }; }
    if (status !== "approved" && String(note || "").trim().length < 3) { set.status = 400; return { message: "Give a reason; the vendor will see it" }; }
    const vendor: any = await Vendor.findById(id);
    if (!vendor) { set.status = 404; return { message: "Vendor not found" }; }
    const was = vendor.status;
    vendor.status = status; vendor.statusNote = String(note || "").trim(); vendor.statusAt = new Date(); vendor.statusBy = adminName(admin);
    if (status !== "approved") vendor.tokenVersion = (vendor.tokenVersion || 0) + (status === "suspended" ? 1 : 0);
    await vendor.save();
    await setVendorItemsLive(vendor._id, status === "approved");
    if (status === "approved") await mailVendor(vendor, was === "suspended" ? "Your ATP vendor account is active again" : "You're approved to sell through ATP", `<p>${was === "suspended" ? "Your account is active again and your approved items are back on sale." : "Your application has been approved. Sign in to your portal to list your first items. ATP reviews each item and sets the shop price before it goes on sale."}</p>`);
    else if (status === "rejected") await mailVendor(vendor, "Your ATP vendor application", `<p>Thanks for applying. We can't approve your application right now: ${esc(vendor.statusNote)}</p>`);
    else await mailVendor(vendor, "Your ATP vendor account is paused", `<p>Your vendor account has been paused and your items are off sale: ${esc(vendor.statusNote)}</p><p>Contact ATP to sort it out.</p>`);
    return { message: status === "approved" ? "Vendor approved" : status === "rejected" ? "Application declined" : "Vendor paused and their items taken off sale", vendor: { ...vendor.toObject(), password: undefined } };
  })
  .post("/vendors/:id/bank-confirmed", async ({ params: { id }, set }) => {
    const vendor: any = await Vendor.findByIdAndUpdate(id, { $set: { bankConfirmedAt: new Date() } }, { new: true });
    if (!vendor) { set.status = 404; return { message: "Vendor not found" }; }
    return { message: "Bank details marked as confirmed" };
  })
  // ---- Items from vendors ----
  .get("/listings", async ({ query }) => {
    const status = String((query as any).status || "submitted");
    const filter: any = { vendor: { $ne: null }, vendorArchived: { $ne: true } };
    if (status !== "all") filter["review.status"] = status;
    return { listings: await Product.find(filter).populate("vendor", "businessName contactName phone status").sort({ "review.submittedAt": 1, updatedAt: -1 }).limit(300).lean() };
  })
  .put("/listings/:id/review", async ({ params: { id }, body, set, admin }: any) => {
    const { decision, price, compareAtPrice, note, badge, featured, allowBelowCost } = (body || {}) as any;
    const product: any = await Product.findOne({ _id: id, vendor: { $ne: null } }).populate("vendor");
    if (!product) { set.status = 404; return { message: "Item not found" }; }
    if (decision === "reject") {
      if (String(note || "").trim().length < 5) { set.status = 400; return { message: "Tell the vendor what to change" }; }
      product.review = { ...product.review, status: "rejected", note: String(note).trim(), reviewedAt: new Date(), by: adminName(admin) };
      product.active = false;
      await product.save();
      await mailVendor(product.vendor, `Changes needed: ${product.name}`, `<p>ATP looked at <strong>${esc(product.name)}</strong> and needs a change before it can go on sale:</p><p>${esc(product.review.note)}</p><p>Edit the item in your portal to send it again.</p>`);
      return { message: "Sent back to the vendor", product };
    }
    if (decision !== "approve") { set.status = 400; return { message: "Approve or send back" }; }
    const n = Number(price);
    if (!Number.isInteger(n) || n <= 0) { set.status = 400; return { message: "Set the ATP price in whole naira" }; }
    if (n < (product.vendorPrice || 0) && allowBelowCost !== true) { set.status = 409; return { message: `That's less than the vendor's price (${naira(product.vendorPrice)}), so ATP would lose money on each sale.`, belowCost: true }; }
    product.price = n;
    const compare = Number(compareAtPrice);
    product.compareAtPrice = Number.isInteger(compare) && compare > n ? compare : undefined;
    if (badge !== undefined) product.badge = String(badge || "").trim().slice(0, 30);
    if (featured !== undefined) product.featured = Boolean(featured);
    product.review = { ...product.review, status: "approved", note: "", reviewedAt: new Date(), by: adminName(admin) };
    product.active = product.vendor?.status === "approved" && !product.vendorPaused;
    await product.save();
    await mailVendor(product.vendor, `On sale: ${product.name}`, `<p><strong>${esc(product.name)}</strong> is now on sale in the ATP store. When someone buys it you'll get an email with where to send it.</p>`);
    return { message: product.active ? "Approved and on sale" : "Approved. It goes on sale when the vendor turns it on.", product };
  })
  // ---- Payouts ----
  .get("/payouts", async () => {
    const [open, recent, vendors] = await Promise.all([
      VendorPayable.find({ status: { $in: ["owed", "held"] } }).sort({ createdAt: 1 }).lean(),
      VendorPayable.find({ status: "paid" }).sort({ paidAt: -1 }).limit(100).populate("vendor", "businessName").lean(),
      Vendor.find().lean(),
    ]);
    const byVendor = vendors.map((v: any) => {
      const lines = open.filter((p: any) => String(p.vendor) === String(v._id));
      return {
        vendor: { _id: v._id, businessName: v.businessName, contactName: v.contactName, phone: v.phone, bank: v.bank, bankNeedsCheck: bankNeedsCheck(v), bankConfirmedAt: v.bankConfirmedAt },
        owed: lines.filter((l: any) => l.status === "owed").reduce((s: number, l: any) => s + l.amount, 0),
        held: lines.filter((l: any) => l.status === "held").reduce((s: number, l: any) => s + l.amount, 0),
        lines,
      };
    }).filter(v => v.lines.length);
    return { vendors: byVendor, recent };
  })
  // Records a bank transfer ATP made outside the app, against the lines it covers.
  .post("/payouts/pay", async ({ body, set, admin }: any) => {
    const { vendorId, ids, transferReference, note, confirmBank } = (body || {}) as any;
    const vendor: any = await Vendor.findById(vendorId);
    if (!vendor) { set.status = 404; return { message: "Vendor not found" }; }
    if (String(transferReference || "").trim().length < 4) { set.status = 400; return { message: "Add the bank transfer reference, so the payment can be traced" }; }
    if (bankNeedsCheck(vendor) && confirmBank !== true) { set.status = 409; return { message: "These bank details are new or changed. Call the vendor to confirm them before paying.", bankNeedsCheck: true }; }
    const lines: any[] = await VendorPayable.find({ _id: { $in: Array.isArray(ids) ? ids : [] }, vendor: vendor._id, status: "owed" });
    if (!lines.length) { set.status = 400; return { message: "Choose the sales this transfer covers" }; }
    const total = lines.reduce((s, l) => s + l.amount, 0);
    if (total <= 0) { set.status = 400; return { message: "These lines add up to nothing to pay. Include the sales the transfer covers." }; }
    const now = new Date();
    await VendorPayable.updateMany({ _id: { $in: lines.map(l => l._id) }, status: "owed" }, { $set: { status: "paid", paidAt: now, paidBy: adminName(admin), transferReference: String(transferReference).trim(), note: String(note || "").trim() } });
    if (confirmBank === true) { vendor.bankConfirmedAt = now; await vendor.save(); }
    await mailVendor(vendor, `ATP has paid you ${naira(total)}`, `<p>ATP has sent ${naira(total)} to ${esc(vendor.bank?.bankName || "your bank")}${vendor.bank?.accountNumber ? `, account ending ${esc(vendor.bank.accountNumber.slice(-4))}` : ""}. Transfer reference: ${esc(String(transferReference).trim())}.</p><p>It covers orders ${lines.map(l => esc(l.orderNumber)).join(", ")}.</p>`);
    return { message: `Recorded ${naira(total)} paid to ${vendor.businessName}`, total };
  });
