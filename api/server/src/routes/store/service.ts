import crypto from "crypto";
import StoreOrder from "./order.model";
import StoreSettings from "./settings.model";
import User from "../user/model";
import { holdStock, releaseStock } from "./stock";
import { refundTransaction, verifyTransaction } from "../../lib/paystackApi";
import { sendNotification } from "../notifications/service";
import { atpEmail, sendAtpMail } from "../../middleware/sendMail";
import { notifyVendorsCancelled, notifyVendorsPaid, settleRefund } from "../vendor/service";

/**
 * Everything that changes a store order after checkout lives here, so the buyer's return
 * from Paystack, Paystack's own notification, the background job and the admin all follow
 * the same rules and can't double-count a payment.
 */

export const HOLD_MINUTES = 30;
export const isStoreReference = (reference: string) => String(reference || "").startsWith("ATP-STORE-");
const naira = (n: number) => `₦${Math.round(n).toLocaleString("en-NG")}`;

/** "R-7KQ2MX": short, readable, no 0/O or 1/I. */
export function newOrderNumber() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(6);
  return "R-" + Array.from(bytes, b => alphabet[b % alphabet.length]).join("");
}

export function addHistory(order: any, status: string, by = "system", note = "") {
  order.history = [...(order.history || []), { status, at: new Date(), by, note }];
}

/** Delivery choices for a basket, with the fee for each. Only options with a price set are offered. */
export async function deliveryOptions(itemsTotal: number, opts: { fromVendors?: boolean } = {}) {
  const s: any = (await StoreSettings.findOne({ key: "primary" }).lean()) || {};
  const options: Array<{ method: "abuja" | "nationwide" | "collection", label: string, fee: number, note: string }> = [];
  if (s.abujaDeliveryFee != null) {
    const free = s.freeAbujaDeliveryOver != null && itemsTotal >= s.freeAbujaDeliveryOver;
    options.push({ method: "abuja", label: "Delivery in Abuja", fee: free ? 0 : s.abujaDeliveryFee, note: free ? "Free on this order" : "1–2 working days" });
  }
  if (s.nationwideDeliveryFee != null) options.push({ method: "nationwide", label: "Delivery outside Abuja", fee: s.nationwideDeliveryFee, note: "3–5 working days" });
  // Vendors send straight to the buyer, so collecting from ATP isn't offered for their items.
  if (s.collectionEnabled && !opts.fromVendors) options.push({ method: "collection", label: "Collect from ATP", fee: 0, note: s.collectionNote || "We'll message you when it's ready" });
  return options;
}

type Kind = "paid" | "shipped" | "part_shipped" | "delivered" | "cancelled" | "refund_started" | "refunded" | "out_of_stock" | "complaint_received" | "complaint_answered";
const MESSAGES: Record<Kind, (o: any, extra?: string) => { title: string, body: string }> = {
  paid: o => ({ title: `Order ${o.orderNumber} confirmed`, body: `We've received your payment of ${naira(o.total)}. We'll let you know when your order is on its way.` }),
  shipped: o => ({ title: `Order ${o.orderNumber} is on its way`, body: o.deliveryMethod === "collection" ? "Your order is ready to collect from ATP." : "Your order has left us and is on its way to you." }),
  part_shipped: (o, extra) => ({ title: `Part of order ${o.orderNumber} is on its way`, body: `${extra || "Some of your items"} ${extra?.includes(",") ? "are" : "is"} on the way to you. The rest will follow separately.` }),
  delivered: o => ({ title: `Order ${o.orderNumber} delivered`, body: "Your order has been delivered. If anything is wrong with it, report a problem from your orders page within 30 days." }),
  cancelled: (o, why) => ({ title: `Order ${o.orderNumber} cancelled`, body: `Your order has been cancelled${why ? `: ${why}` : ""}.` }),
  refund_started: o => ({ title: `Refund started for ${o.orderNumber}`, body: `We've asked Paystack to refund ${naira(o.refund?.amount || o.total)} to the card or account you paid with. Banks usually take a few working days.` }),
  refunded: o => ({ title: `Refund completed for ${o.orderNumber}`, body: `Paystack has refunded ${naira(o.refund?.amount || o.total)} to the card or account you paid with.` }),
  out_of_stock: o => ({ title: `Order ${o.orderNumber} refunded`, body: `Your payment arrived after the item you chose had sold out, so we've refunded ${naira(o.total)} in full. Sorry about that.` }),
  complaint_received: (o, extra) => ({ title: `We've received your report on ${o.orderNumber}`, body: `Thanks for telling us. We'll reply by ${extra}. Reference: ${o.orderNumber}.` }),
  complaint_answered: (o, extra) => ({ title: `Update on your report for ${o.orderNumber}`, body: extra || "We've reviewed your report." }),
};

/** Email and an in-app note to the buyer. Never fails the action that triggered it. */
export async function notifyBuyer(order: any, kind: Kind, extra?: string) {
  try {
    const { title, body } = MESSAGES[kind](order, extra);
    const user: any = await User.findById(order.user).select("email fullName").lean();
    await sendNotification({ userID: order.user, title, message: body, type: kind === "out_of_stock" || kind === "cancelled" ? "alert" : "info", category: "billing" });
    if (user?.email) await sendAtpMail(user.email, title, atpEmail({ title, content: `<p>Hi ${user.fullName || "there"},</p><p>${body}</p>` }));
  } catch (error) {
    console.error("Store notification failed", error);
  }
}

/**
 * Marks an order paid once Paystack says it succeeded. Safe to call twice (browser and
 * webhook): only the first call does anything. If the stock was let go because the payment
 * came too late and it has since sold out, the buyer is refunded automatically.
 */
export async function confirmStoreOrder(reference: string, amountKobo: number, by = "paystack") {
  const order: any = await StoreOrder.findOne({ paymentReference: reference });
  if (!order) return { ok: false as const, reason: "not_found" };
  if (order.paymentStatus === "Paid" || order.paymentStatus === "Refunded") return { ok: true as const, order, already: true };
  if (Number(amountKobo) !== Math.round(order.total * 100)) {
    console.error(`Store payment ${reference}: Paystack amount ${amountKobo} does not match order total ${order.total * 100}`);
    return { ok: false as const, reason: "amount_mismatch", order };
  }
  // Claim it, so a second caller arriving at the same moment stops here.
  const claimed: any = await StoreOrder.findOneAndUpdate(
    { _id: order._id, paymentStatus: { $nin: ["Paid", "Refunded"] } },
    { $set: { paymentStatus: "Paid", paidAt: new Date() } }, { new: true });
  if (!claimed) return { ok: true as const, order: await StoreOrder.findById(order._id), already: true };

  if (!claimed.stockHeld) {
    const held = await holdStock(claimed.items);
    if (!held.ok) {
      claimed.status = "Cancelled";
      claimed.cancelReason = `${held.line.name || "An item"} sold out before the payment arrived`;
      addHistory(claimed, "Cancelled", "system", claimed.cancelReason);
      await claimed.save();
      await refundStoreOrder(claimed, { reason: claimed.cancelReason, by: "system", restock: false, notify: false });
      await notifyBuyer(claimed, "out_of_stock");
      return { ok: true as const, order: claimed, refunded: true };
    }
    claimed.stockHeld = true;
  }
  claimed.status = "Processing";
  claimed.holdExpiresAt = undefined;
  addHistory(claimed, "Paid", by);
  await claimed.save();
  await notifyBuyer(claimed, "paid");
  await notifyVendorsPaid(claimed);
  return { ok: true as const, order: claimed };
}

/** A payment that Paystack says failed: the stock goes back and the order closes. */
export async function failStoreOrder(order: any, note = "Payment failed") {
  if (order.paymentStatus === "Paid" || order.paymentStatus === "Refunded") return order;
  if (order.stockHeld) { await releaseStock(order.items); order.stockHeld = false; }
  order.paymentStatus = "Failed";
  order.status = "Cancelled";
  order.cancelReason = note;
  addHistory(order, "Cancelled", "paystack", note);
  await order.save();
  return order;
}

/**
 * Refunds a paid order in full through Paystack. `restock` returns the items to stock,
 * which is right unless the buyer still has them. The order is cancelled unless it was
 * already delivered (then it stays delivered, with the refund recorded on it).
 */
export async function refundStoreOrder(order: any, opts: { reason: string, by: string, restock?: boolean, notify?: boolean }) {
  if (order.paymentStatus !== "Paid") throw new Error("Only paid orders can be refunded");
  if (order.refund?.status === "pending" || order.refund?.status === "processed") throw new Error("A refund is already under way for this order");
  try {
    await refundTransaction(order.paymentReference, undefined, `${order.orderNumber}: ${opts.reason}`.slice(0, 200));
    order.refund = { status: "pending", amount: order.total, reason: opts.reason, requestedAt: new Date(), by: opts.by, error: "" };
  } catch (error: any) {
    order.refund = { status: "failed", amount: order.total, reason: opts.reason, requestedAt: new Date(), by: opts.by, error: error.message };
    addHistory(order, "Refund failed", opts.by, error.message);
    await order.save();
    throw error;
  }
  if (opts.restock !== false && order.stockHeld) { await releaseStock(order.items); order.stockHeld = false; }
  if (order.status !== "Delivered") {
    order.status = "Cancelled"; order.cancelReason = order.cancelReason || opts.reason;
    await notifyVendorsCancelled(order, opts.reason);
  }
  addHistory(order, "Refund started", opts.by, opts.reason);
  await order.save();
  await settleRefund(order, opts.reason);
  if (opts.notify !== false) await notifyBuyer(order, "refund_started");
  return order;
}

/** Paystack's refund.* notifications. */
export async function applyRefundEvent(event: string, data: any) {
  const reference = data?.transaction_reference || data?.transaction?.reference || data?.reference;
  if (!reference || !isStoreReference(reference)) return false;
  const order: any = await StoreOrder.findOne({ paymentReference: reference });
  if (!order) return false;
  const status = event.replace("refund.", "");
  if (status === "processed") {
    order.refund = { ...(order.refund?.toObject?.() || order.refund || {}), status: "processed", processedAt: new Date() };
    order.paymentStatus = "Refunded";
    addHistory(order, "Refunded", "paystack");
    await order.save();
    await notifyBuyer(order, "refunded");
  } else if (status === "failed") {
    order.refund = { ...(order.refund?.toObject?.() || order.refund || {}), status: "failed", error: data?.reason || "Paystack could not complete the refund" };
    addHistory(order, "Refund failed", "paystack", order.refund.error);
    await order.save();
  }
  return true;
}

/** Paystack's charge.dispute.* notifications (chargebacks). */
export async function applyDisputeEvent(event: string, data: any) {
  const reference = data?.transaction?.reference || data?.transaction_reference;
  if (!reference || !isStoreReference(reference)) return false;
  const order: any = await StoreOrder.findOne({ paymentReference: reference });
  if (!order) return false;
  const resolved = event === "charge.dispute.resolve";
  order.dispute = {
    status: resolved ? (data?.resolution || "resolved") : (data?.status || "open"),
    reason: data?.category || data?.reason || order.dispute?.reason || "",
    openedAt: order.dispute?.openedAt || new Date(),
    resolvedAt: resolved ? new Date() : undefined,
  };
  addHistory(order, resolved ? "Dispute resolved" : "Dispute opened", "paystack", order.dispute.reason);
  await order.save();
  return true;
}

/**
 * Runs every few minutes. An unpaid order whose hold has run out is checked with Paystack
 * first, so a payment whose notification went missing is still honoured; otherwise its
 * stock goes back and the order expires.
 */
export async function expireUnpaidOrders(now = new Date()) {
  let confirmed = 0, expired = 0;
  const due: any[] = await StoreOrder.find({ status: "Awaiting payment", stockHeld: true, holdExpiresAt: { $lt: now } }).limit(50);
  for (const order of due) {
    let payment: any;
    try { payment = await verifyTransaction(order.paymentReference); } catch { payment = undefined; }
    if (payment?.status === "success") { await confirmStoreOrder(order.paymentReference, payment.amount, "check"); confirmed++; continue; }
    // A transfer still being processed gets a few hours before we give up on it.
    const stillMoving = ["ongoing", "pending", "processing", "queued"].includes(payment?.status);
    if (stillMoving && now.getTime() - order.holdExpiresAt.getTime() < 6 * 3600_000) continue;
    await releaseStock(order.items);
    order.stockHeld = false;
    order.status = "Expired";
    addHistory(order, "Expired", "system", "Not paid in time; stock returned");
    await order.save();
    expired++;
  }
  // Very old unpaid orders with no stock held are simply closed.
  const stale = await StoreOrder.updateMany(
    { status: "Awaiting payment", stockHeld: { $ne: true }, createdAt: { $lt: new Date(now.getTime() - 24 * 3600_000) } },
    { $set: { status: "Expired" }, $push: { history: { status: "Expired", at: now, by: "system", note: "Not paid within 24 hours" } } });
  return { confirmed, expired, closed: stale.modifiedCount };
}

/** Monday to Friday; public holidays are not counted out. */
export function addBusinessDays(from: Date, days: number) {
  const d = new Date(from);
  let left = days;
  while (left > 0) { d.setDate(d.getDate() + 1); const wd = d.getDay(); if (wd !== 0 && wd !== 6) left--; }
  return d;
}
