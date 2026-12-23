import { shopOriginSetting } from "../../lib/env";
import Vendor from "./vendor.model";
import VendorPayable from "./payable.model";
import StoreSettings from "../store/settings.model";
import Product from "../store/product.model";
import StoreOrder from "../store/order.model";
import { atpEmail, sendAtpMail, shopEmail } from "../../middleware/sendMail";

/**
 * Vendor side of a store order. An order is split into parts, one per supplier (a vendor, or
 * ATP itself for its own stock). Each supplier sends their part; when a vendor's part is
 * delivered, ATP owes them for it (a payable). Refunds and problem reports adjust what's owed.
 */

export const shopOrigin = () => shopOriginSetting();
const naira = (n: number) => `₦${Math.round(n).toLocaleString("en-NG")}`;
export const esc = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
const idOf = (v: any) => (v?._id || v || "").toString();
const sameVendor = (a: any, b: any) => idOf(a) === idOf(b);

/** One part per distinct supplier in the order's lines. */
export function buildParts(items: any[]) {
  const seen = new Set<string>();
  const parts: any[] = [];
  for (const item of items) {
    const key = idOf(item.vendor);
    if (seen.has(key)) continue;
    seen.add(key);
    parts.push({ vendor: item.vendor || undefined, status: "to_send" });
  }
  return parts;
}

/** Orders placed before parts existed have one ATP part that follows the order's status. */
export function ensureParts(order: any) {
  if (order.parts?.length) return;
  const status = order.status === "Delivered" ? "delivered" : order.status === "Shipped" ? "shipped" : order.status === "Cancelled" ? "cancelled" : "to_send";
  order.parts = buildParts(order.items || []).map(p => ({ ...p, status }));
}

/** The order's status from its parts: delivered when every live part is, shipped when every live part has left. */
export function statusFromParts(order: any) {
  const live = (order.parts || []).filter((p: any) => p.status !== "cancelled");
  if (!live.length) return order.status;
  if (live.every((p: any) => p.status === "delivered")) return "Delivered";
  if (live.every((p: any) => p.status === "shipped" || p.status === "delivered")) return "Shipped";
  return "Processing";
}

const RANK: Record<string, number> = { to_send: 0, shipped: 1, delivered: 2 };

/**
 * Moves one supplier's part forward (never backwards). `vendor` is the vendor id, or null for
 * ATP's own part. Pass `all` to move every part (an admin confirming the whole order).
 * Returns what changed so the caller can notify; saves nothing itself.
 */
export function advanceParts(order: any, target: "shipped" | "delivered", opts: { vendor?: any, all?: boolean }) {
  ensureParts(order);
  const now = new Date();
  const moved: any[] = [];
  for (const part of order.parts) {
    if (part.status === "cancelled") continue;
    if (!opts.all && !sameVendor(part.vendor, opts.vendor)) continue;
    if (RANK[part.status] >= RANK[target]) continue;
    if (!part.shippedAt) part.shippedAt = now;
    if (target === "delivered") part.deliveredAt = now;
    part.status = target;
    moved.push(part);
  }
  const before = order.status;
  const after = statusFromParts(order);
  order.status = after;
  if (after === "Delivered" && !order.deliveredAt) order.deliveredAt = now;
  return { moved, before, after };
}

/** What ATP owes for one vendor's lines on an order. */
function linesFor(order: any, vendor: any) {
  // Items refunded on their own are left out: the vendor isn't paid for what the buyer got back.
  return (order.items || []).filter((i: any) => i.vendor && sameVendor(i.vendor, vendor))
    .map((i: any) => ({ product: i.product, name: i.name, size: i.size, color: i.color, quantity: i.quantity - (i.refundedQuantity || 0), vendorPrice: i.vendorPrice || 0 }))
    .filter((l: any) => l.quantity > 0);
}

/** Records that ATP owes a vendor for their delivered part. Safe to call twice. */
export async function recordSale(order: any, vendor: any) {
  const lines = linesFor(order, vendor);
  if (!lines.length) return null;
  const amount = lines.reduce((sum: number, l: any) => sum + l.vendorPrice * l.quantity, 0);
  try {
    return await VendorPayable.create({ vendor, order: order._id, orderNumber: order.orderNumber, kind: "sale", lines, amount, status: "owed" });
  } catch (error: any) {
    if (error?.code === 11000) return null; // already recorded
    throw error;
  }
}

/** After a refund: unpaid lines are cancelled; lines ATP already paid become money to get back. */
export async function settleRefund(order: any, reason: string) {
  const lines: any[] = await VendorPayable.find({ order: order._id, kind: "sale" });
  for (const line of lines) {
    if (line.status === "owed" || line.status === "held") {
      line.status = "cancelled"; line.note = `Order refunded: ${reason}`; await line.save();
    } else if (line.status === "paid") {
      // Whatever hasn't already been asked back (a single item may have been refunded before).
      const asked = await VendorPayable.find({ order: order._id, vendor: line.vendor, kind: "recover" }).lean();
      const remaining = line.amount + asked.reduce((s: number, r: any) => s + r.amount, 0);
      if (remaining > 0) await VendorPayable.create({ vendor: line.vendor, order: order._id, orderNumber: order.orderNumber, kind: "recover", lines: line.lines, amount: -remaining, status: "owed", note: `Refunded to the buyer after ATP paid you: ${reason}` });
    }
  }
}

/** A problem report pauses what's owed on that order until ATP answers it. */
export async function holdForComplaint(orderId: any) {
  await VendorPayable.updateMany({ order: orderId, kind: "sale", status: "owed" }, { $set: { status: "held", note: "On hold: the buyer reported a problem" } });
}
export async function releaseHold(orderId: any) {
  await VendorPayable.updateMany({ order: orderId, kind: "sale", status: "held" }, { $set: { status: "owed", note: "" } });
}

// ---------- Emails ----------

export async function mailVendor(vendorOrId: any, subject: string, html: string) {
  try {
    const vendor: any = vendorOrId?.email ? vendorOrId : await Vendor.findById(vendorOrId).lean();
    if (!vendor?.email) return false;
    return await sendAtpMail(vendor.email, subject, shopEmail({ title: subject, content: `<p>Hi ${esc(vendor.contactName || vendor.businessName)},</p>${html}<p><a href="${shopOrigin()}/vendor">Open your vendor portal</a></p>` }), "ATP ROYALE");
  } catch (error) {
    console.error("Vendor email failed", error);
    return false;
  }
}

/** Tells ATP's team (the store's support email) about something that needs them. */
export async function mailAtpTeam(subject: string, html: string) {
  try {
    const s: any = await StoreSettings.findOne({ key: "primary" }).lean();
    if (!s?.supportEmail) return false;
    return await sendAtpMail(s.supportEmail, subject, atpEmail({ title: subject, content: html }));
  } catch (error) {
    console.error("Team email failed", error);
    return false;
  }
}

const itemList = (lines: any[]) => `<ul>${lines.map(l => `<li>${l.quantity}× ${esc(l.name)}${l.size ? `, size ${esc(l.size)}` : ""}${l.color ? `, ${esc(l.color)}` : ""}</li>`).join("")}</ul>`;

/** Where to bring items isn't kept in the app: vendors contact ATP and are told directly. */
export async function dropoffNote() {
  const s: any = await StoreSettings.findOne({ key: "primary" }).select("supportPhone supportEmail").lean();
  const ways = [s?.supportPhone && `call ${s.supportPhone}`, s?.supportEmail && `email ${s.supportEmail}`].filter(Boolean).join(" or ");
  return `Contact ATP${ways ? ` (${ways})` : ""} and we'll tell you where to bring it.`;
}

/**
 * A paid order: each vendor gets their lines, to confirm within 24 hours and bring to ATP within
 * 2 days. Vendors never get the buyer's details: ATP ships the order to the buyer.
 */
export async function notifyVendorsPaid(order: any) {
  const vendors = new Set((order.items || []).filter((i: any) => i.vendor).map((i: any) => idOf(i.vendor)));
  const where = await dropoffNote();
  for (const vendor of vendors) {
    const lines = linesFor(order, vendor);
    await mailVendor(vendor, `New ATP order ${order.orderNumber}: confirm within 24 hours`, `<p>Someone has bought:</p>${itemList(lines)}<p><strong>1.</strong> In your portal, confirm you have it within 24 hours. If you don't, the order is cancelled and the buyer refunded.</p><p><strong>2.</strong> Bring it to ATP within 2 days. ${esc(where)}</p><p>ATP checks it, then you're owed ${naira(lines.reduce((s: number, l: any) => s + l.vendorPrice * l.quantity, 0))}.</p>`);
  }
}

/** Every vendor's items are at ATP and checked (or cancelled), so ATP can ship the order. */
export function vendorPartsReady(order: any) {
  ensureParts(order);
  return (order.parts || []).filter((p: any) => p.vendor).every((p: any) => ["checked", "cancelled", "shipped", "delivered"].includes(p.status));
}

/** A cancelled order: vendors are told not to bring it, or that ATP will return what it has. */
export async function notifyVendorsCancelled(order: any, reason: string) {
  ensureParts(order);
  for (const part of order.parts) {
    if (!part.vendor || part.status === "cancelled" || part.status === "delivered") continue;
    const atAtp = part.status === "checked" || part.status === "shipped" || !!part.droppedAt;
    part.status = "cancelled";
    await mailVendor(part.vendor, `ATP order ${order.orderNumber} cancelled`, `<p>Order ${esc(order.orderNumber)} has been cancelled${reason ? ` (${esc(reason)})` : ""}.</p>${itemList(linesFor(order, part.vendor))}<p>${atAtp ? "ATP already has it and will arrange to return it to you." : "Please don't bring it. Your stock has been put back."}</p>`);
  }
}

/**
 * One item refunded on its own. What ATP owes the vendor for it is taken off (or, if ATP has
 * already paid them, asked back). If none of the vendor's items are left to send, their part of
 * the order is cancelled and they're told not to send it.
 */
export async function settleItemRefund(order: any, item: any, quantity: number, reason: string) {
  if (!item.vendor) return;
  const amount = (item.vendorPrice || 0) * quantity;
  const sale: any = await VendorPayable.findOne({ order: order._id, vendor: item.vendor, kind: "sale" });
  if (sale && (sale.status === "owed" || sale.status === "held")) {
    const line = sale.lines.find((l: any) => String(l.product) === String(item.product) && (l.size || "") === (item.size || "") && (l.color || "") === (item.color || ""));
    if (line) line.quantity = Math.max(0, line.quantity - quantity);
    sale.lines = sale.lines.filter((l: any) => l.quantity > 0);
    sale.amount = Math.max(0, sale.amount - amount);
    if (sale.amount === 0) { sale.status = "cancelled"; sale.note = `Refunded to the buyer: ${reason}`; }
    await sale.save();
  } else if (sale && sale.status === "paid" && amount > 0) {
    await VendorPayable.create({ vendor: item.vendor, order: order._id, orderNumber: order.orderNumber, kind: "recover", lines: [{ product: item.product, name: item.name, size: item.size, color: item.color, quantity, vendorPrice: item.vendorPrice }], amount: -amount, status: "owed", note: `Item refunded to the buyer after ATP paid you: ${reason}` });
  }
  ensureParts(order);
  const part = order.parts.find((p: any) => sameVendor(p.vendor, item.vendor));
  if (part && ["to_send", "shipped", "checked"].includes(part.status) && !linesFor(order, item.vendor).length) {
    const atAtp = part.status !== "to_send" || !!part.droppedAt;
    part.status = "cancelled";
    await mailVendor(item.vendor, `ATP order ${order.orderNumber}: item cancelled`, `<p>${esc(item.name)} on order ${esc(order.orderNumber)} has been cancelled and refunded to the buyer${reason ? ` (${esc(reason)})` : ""}.</p><p>${atAtp ? "ATP has it and will arrange to return it to you." : "Please don't bring it to ATP."}</p>`);
  }
}

const DAY = 86400_000;
/**
 * Vendors who have stopped trading: no sign-in and no change to their items for the number of
 * days in Store → Settings (90 unless changed). They're warned a week before, then paused, which
 * takes their items off sale; an owner can turn them back on from Vendors. A vendor with orders
 * still to deliver isn't paused: ATP's team is told instead.
 */
export async function checkInactiveVendors(now = new Date()) {
  const s: any = (await StoreSettings.findOne({ key: "primary" }).select("vendorInactiveDays").lean()) || {};
  const days = Number(s.vendorInactiveDays) >= 14 ? Number(s.vendorInactiveDays) : 90;
  const vendors: any[] = await Vendor.find({ status: "approved" });
  let warned = 0, paused = 0;
  for (const vendor of vendors) {
    const lastItem: any = await Product.findOne({ vendor: vendor._id }).sort({ updatedAt: -1 }).select("updatedAt").lean();
    const last = Math.max(...[vendor.lastLoginAt, vendor.statusAt, vendor.createdAt, lastItem?.updatedAt].filter(Boolean).map((d: any) => new Date(d).getTime()));
    const idle = (now.getTime() - last) / DAY;
    if (idle >= days) {
      const busy = await StoreOrder.exists({ paymentStatus: "Paid", status: { $nin: ["Cancelled", "Delivered"] }, parts: { $elemMatch: { vendor: vendor._id, status: { $nin: ["delivered", "cancelled"] } } } });
      if (busy) { await mailAtpTeam(`Vendor inactive with open orders: ${vendor.businessName}`, `<p>${esc(vendor.businessName)} hasn't signed in or changed their items for ${Math.floor(idle)} days, but still has orders to deliver. They weren't paused. Please contact them.</p>`); continue; }
      vendor.status = "suspended";
      vendor.statusNote = `No sign-in or stock update for ${days} days`;
      vendor.statusAt = now; vendor.statusBy = "system";
      vendor.tokenVersion = (vendor.tokenVersion || 0) + 1;
      await vendor.save();
      await Product.updateMany({ vendor: vendor._id }, { $set: { active: false } });
      await mailVendor(vendor, "Your ATP vendor account is paused", `<p>We haven't seen you sign in or update your items for ${days} days, so your account is paused and your items are off sale.</p><p>If you're still selling, contact ATP and we'll turn it back on.</p>`);
      await mailAtpTeam(`Vendor paused for inactivity: ${vendor.businessName}`, `<p>${esc(vendor.businessName)} hadn't signed in or updated their items for ${days} days, so they were paused and their items taken off sale. Turn them back on from Store → Vendors if they're still trading.</p>`);
      paused++;
    } else if (idle >= days - 7 && !vendor.inactivityWarnedAt) {
      vendor.inactivityWarnedAt = now;
      await vendor.save();
      await mailVendor(vendor, "Your ATP vendor account will be paused soon", `<p>You haven't signed in or updated your items for ${Math.floor(idle)} days. If you don't sign in within a week, your account will be paused and your items taken off sale.</p><p>Just sign in to your portal, or update your stock, to keep selling.</p>`);
      warned++;
    }
  }
  return { warned, paused };
}
