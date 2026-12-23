import crypto from "crypto";
import StoreOrder from "./order.model";
import StoreSettings from "./settings.model";
import User from "../user/model";
import { holdStock, releaseStock } from "./stock";
import { refundTransaction, verifyTransaction } from "../../lib/paystackApi";
import { sendNotification } from "../notifications/service";
import { emailButton, emailNote, emailPanel, orderSummary, sendAtpMail, shopEmail } from "../../middleware/sendMail";
import { shopOriginSetting } from "../../lib/env";
import { dropoffNote, esc, mailAtpTeam, mailVendor, notifyVendorsCancelled, notifyVendorsPaid, recordSale, settleItemRefund, settleRefund } from "../vendor/service";
import Vendor from "../vendor/vendor.model";
import StoreComplaint from "./complaint.model";
import { raiseAlert, resolveAlert } from "../../lib/alerts";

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
/** Nigeria's 36 states and the FCT. The delivery fee follows the state: FCT pays the Abuja fee, the rest the outside-Abuja fee. */
export const NIGERIAN_STATES = ["FCT (Abuja)", "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno", "Cross River", "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu", "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi", "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo", "Plateau", "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara"];
export const methodForState = (state: string) => state === "FCT (Abuja)" ? "abuja" : "nationwide";
/** Most unpaid orders one buyer can have at a time, each holding stock for 30 minutes. */
export const MAX_UNPAID_ORDERS = 3;

const norm = (v: string) => String(v || "").trim().toLowerCase();
const DEFAULT_NOTE = (state: string) => state === "FCT (Abuja)" ? "1–2 working days" : "3–5 working days";

/**
 * Delivery prices by location, set in Store → Settings: a price for a city (Port Harcourt), else
 * for its state (Rivers), else the price for anywhere else in Nigeria. A place with no price
 * isn't delivered to. The older single Abuja price counts as the FCT's.
 */
function zonesOf(s: any) {
  const zones = (s.deliveryZones || []).map((z: any) => ({ state: z.state, city: z.city || "", fee: z.fee, note: z.note || "" }));
  if (s.abujaDeliveryFee != null && !zones.some((z: any) => z.state === "FCT (Abuja)" && !z.city)) zones.push({ state: "FCT (Abuja)", city: "", fee: s.abujaDeliveryFee, note: "" });
  return zones;
}

/** The delivery price to a state (and city, if it has its own price), or null if ATP doesn't deliver there. */
export function deliveryQuote(s: any, itemsTotal: number, state: string, city = "") {
  if (!NIGERIAN_STATES.includes(state)) return null;
  const zones = zonesOf(s);
  const cityZone = city ? zones.find((z: any) => z.state === state && z.city && norm(z.city) === norm(city)) : null;
  const zone = cityZone || zones.find((z: any) => z.state === state && !z.city);
  const fee = zone ? zone.fee : s.nationwideDeliveryFee;
  if (fee == null) return null;
  const free = state === "FCT (Abuja)" && s.freeAbujaDeliveryOver != null && itemsTotal >= s.freeAbujaDeliveryOver;
  return {
    method: methodForState(state) as "abuja" | "nationwide",
    label: `Delivery to ${cityZone ? cityZone.city : state}`,
    fee: free ? 0 : fee,
    note: free ? "Free on this order" : zone?.note || DEFAULT_NOTE(state),
  };
}

/** Where ATP delivers, for the checkout's lists: each state with a price, and its cities that have their own. */
export function deliveryAreas(s: any) {
  const zones = zonesOf(s);
  const states = NIGERIAN_STATES.filter(state => s.nationwideDeliveryFee != null || zones.some((z: any) => z.state === state));
  return states.map(state => ({ state, cities: zones.filter((z: any) => z.state === state && z.city).map((z: any) => z.city), wholeState: s.nationwideDeliveryFee != null || zones.some((z: any) => z.state === state && !z.city) }));
}

export async function deliveryOptions(itemsTotal: number, opts: { fromVendors?: boolean, state?: string, city?: string } = {}) {
  const s: any = (await StoreSettings.findOne({ key: "primary" }).lean()) || {};
  const options: Array<{ method: "abuja" | "nationwide" | "collection", label: string, fee: number, note: string }> = [];
  if (opts.state) { const quote = deliveryQuote(s, itemsTotal, opts.state, opts.city); if (quote) options.push(quote); }
  // Everything goes out from ATP (vendors bring their items in first), so collection works for any order.
  if (s.collectionEnabled) options.push({ method: "collection", label: "Collect from ATP", fee: 0, note: s.collectionNote || "We'll message you when it's ready" });
  return options;
}

type Kind = "paid" | "shipped" | "part_shipped" | "item_refund" | "delivered" | "cancelled" | "refund_started" | "refunded" | "out_of_stock" | "complaint_received" | "complaint_answered";
const MESSAGES: Record<Kind, (o: any, extra?: string) => { title: string, body: string }> = {
  paid: o => ({ title: `Order ${o.orderNumber} confirmed`, body: `We've received your payment of ${naira(o.total)}. We'll let you know when your order is on its way.` }),
  shipped: o => ({ title: `Order ${o.orderNumber} is on its way`, body: o.deliveryMethod === "collection" ? "Your order is ready to collect from ATP." : "Your order has left us and is on its way to you." }),
  part_shipped: (o, extra) => ({ title: `Part of order ${o.orderNumber} is on its way`, body: `${extra || "Some of your items"} ${extra?.includes(",") ? "are" : "is"} on the way to you. The rest will follow separately.` }),
  item_refund: (o, what) => ({ title: `Refund for part of order ${o.orderNumber}`, body: `We couldn't supply ${what || "an item"}, so we've refunded it. The money goes back to the card or account you paid with; banks usually take a few working days.` }),
  delivered: o => ({ title: `Order ${o.orderNumber} delivered`, body: "Your order has been delivered. Once you've checked it, tap \"I got it and it's fine\" in your orders. If anything is wrong, report a problem from the same page instead." }),
  cancelled: (o, why) => ({ title: `Order ${o.orderNumber} cancelled`, body: `Your order has been cancelled${why ? `: ${why}` : ""}.` }),
  refund_started: o => ({ title: `Refund started for ${o.orderNumber}`, body: `We've asked Paystack to refund ${naira(o.refund?.amount || o.total)} to the card or account you paid with. Banks usually take a few working days.` }),
  refunded: o => ({ title: `Refund completed for ${o.orderNumber}`, body: `Paystack has refunded ${naira(o.refund?.amount || o.total)} to the card or account you paid with.` }),
  out_of_stock: o => ({ title: `Order ${o.orderNumber} refunded`, body: `Your payment arrived after the item you chose had sold out, so we've refunded ${naira(o.total)} in full. Sorry about that.` }),
  complaint_received: (o, extra) => ({ title: `We've received your return claim on ${o.orderNumber}`, body: `Thanks for telling us. Every return claim is processed within 30 days, and we aim to reply by ${extra}. Once it's processed we take the right action: we replace the item, take it back, or refund you. Reference: ${o.orderNumber}.` }),
  complaint_answered: (o, extra) => ({ title: `Update on your return claim for ${o.orderNumber}`, body: extra || "We've processed your return claim." }),
};

/** Email and an in-app note to the buyer. Never fails the action that triggered it. */
export async function notifyBuyer(order: any, kind: Kind, extra?: string) {
  try {
    const { title, body } = MESSAGES[kind](order, extra);
    const [user, keyed]: any = await Promise.all([
      User.findById(order.user).select("email fullName password").lean(),
      StoreOrder.findById(order._id).select("+accessKey guest").lean(),
    ]);
    const shop = shopOriginSetting();
    // A guest's emails open the order through its private link; everyone else signs in to Your orders.
    const orderLink = keyed?.guest && keyed?.accessKey ? `${shop}/order/${order._id}?key=${keyed.accessKey}` : `${shop}/orders`;
    await sendNotification({ userID: order.user, title, message: body, type: kind === "out_of_stock" || kind === "cancelled" ? "alert" : "info", category: "billing" });
    if (user?.email) {
      // The order's items and totals where it helps the buyer: when it's paid, sent and delivered.
      const summary = ["paid", "shipped", "part_shipped", "delivered"].includes(kind) ? orderSummary(order) : "";
      const content = `<p>Hi ${esc(String(user.fullName || "there").split(" ")[0])},</p><p>${esc(body)}</p>${summary}`
        + emailButton("View your order", orderLink, "shop")
        // Bought without a password: their account is ready, and choosing one is up to them.
        + (kind === "paid" && !user.password ? emailPanel(`<p><strong>Your ATP ROYALE account is ready</strong></p><p>We've kept this order under ${esc(user.email)}, so all your orders stay in one place. Choose a password to sign in next time, or don't: the button above always opens this order.</p>`
          + emailButton("Choose a password", `${shop}/account/reset?email=${encodeURIComponent(user.email)}`, "shop", "outline"), "shop") : "")
        + emailNote(`Order ${esc(order.orderNumber)}. Keep this email as your record.`, "shop");
      await sendAtpMail(user.email, title, shopEmail({ title, content, preheader: body }), "ATP ROYALE");
    }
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
  if (by === "paystack") await resolveAlert("webhook_missed");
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
  // After single-item refunds, only what's left of the payment goes back.
  const already = itemRefundTotal(order);
  const amount = order.total - already;
  if (amount <= 0) throw new Error("Everything on this order has already been refunded");
  try {
    await refundTransaction(order.paymentReference, already ? Math.round(amount * 100) : undefined, `${order.orderNumber}: ${opts.reason}`.slice(0, 200));
    order.refund = { status: "pending", amount, reason: opts.reason, requestedAt: new Date(), by: opts.by, error: "" };
  } catch (error: any) {
    order.refund = { status: "failed", amount, reason: opts.reason, requestedAt: new Date(), by: opts.by, error: error.message };
    addHistory(order, "Refund failed", opts.by, error.message);
    await order.save();
    throw error;
  }
  if (opts.restock !== false && order.stockHeld) {
    // Items already put back by a single-item refund aren't put back twice.
    await releaseStock(order.items.map((i: any) => ({ ...(i.toObject?.() || i), quantity: i.quantity - (i.restockedQuantity || 0) })).filter((i: any) => i.quantity > 0));
    order.stockHeld = false;
  }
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
  // A single-item refund is matched by its amount; anything else is the whole order's refund.
  const kobo = Number(data?.amount);
  const item = order.refund?.status !== "pending" || (order.refund?.amount || 0) * 100 !== kobo
    ? (order.itemRefunds || []).find((r: any) => r.status === "pending" && Math.round(r.amount * 100) === kobo)
    : null;
  if (item) {
    if (status === "processed") { item.status = "processed"; item.processedAt = new Date(); addHistory(order, "Item refunded", "paystack", `${item.quantity}× ${item.name}`); }
    else if (status === "failed") { item.status = "failed"; item.error = data?.reason || "Paystack could not complete the refund"; addHistory(order, "Item refund failed", "paystack", item.error); }
    await order.save();
    return true;
  }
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
  let unreachable = 0;
  for (const order of due) {
    let payment: any;
    try { payment = await verifyTransaction(order.paymentReference); } catch { payment = undefined; unreachable++; }
    if (payment?.status === "success") { await confirmStoreOrder(order.paymentReference, payment.amount, "check"); confirmed++; continue; }
    // If Paystack can't be asked, keep the order: it may still have been paid.
    if (!payment && unreachable) continue;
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
  // A payment only this check caught means Paystack's notification didn't reach the website.
  if (confirmed) await raiseAlert("webhook_missed", "Payment notifications from Paystack aren't arriving",
    `${confirmed} store payment${confirmed > 1 ? "s were" : " was"} only confirmed by the background check, not by Paystack's notification. Buyers wait up to 30 minutes longer. Check the webhook address in the Paystack dashboard (Settings, API Keys & Webhooks) and that the website is reachable.`);
  if (unreachable >= 3) await raiseAlert("paystack_unreachable", "The website can't reach Paystack",
    `The website couldn't check ${unreachable} payments with Paystack. Unpaid orders are kept until it can. Check the Paystack secret key on the server and Paystack's status page.`);
  else if (due.length && !unreachable) await resolveAlert("paystack_unreachable");
  return { confirmed, expired, closed: stale.modifiedCount };
}

/** Monday to Friday; public holidays are not counted out. */
export function addBusinessDays(from: Date, days: number) {
  const d = new Date(from);
  let left = days;
  while (left > 0) { d.setDate(d.getDate() + 1); const wd = d.getDay(); if (wd !== 0 && wd !== 6) left--; }
  return d;
}

/**
 * The buyer has their order and it's right: said by the buyer in their orders, or by staff after
 * calling them. Vendors were already paid when ATP checked their items; this closes the order.
 * Refused while a problem report on the order is open.
 */
export async function confirmReceipt(order: any, by: string, note = "") {
  if (order.paymentStatus !== "Paid" || order.status === "Cancelled") throw new Error("Only paid orders can be confirmed as received");
  if (order.receivedAt) throw new Error("Already confirmed as received");
  if (!["Shipped", "Delivered"].includes(order.status)) throw new Error("This order hasn't been sent yet");
  if (await StoreComplaint.exists({ order: order._id, status: "open" })) throw new Error("There's an open problem report on this order. Answer it first.");
  const changed = order.status !== "Delivered";
  order.status = "Delivered";
  if (!order.deliveredAt) order.deliveredAt = new Date();
  order.receivedAt = new Date();
  order.receivedBy = by;
  addHistory(order, "Buyer confirmed receipt", by, note);
  await order.save();
  return { order, changed };
}

const vendorLines = (order: any, vendor: any) => (order.items || []).map((item: any, index: number) => ({ item, index })).filter(({ item }: any) => item.vendor && String(item.vendor?._id || item.vendor) === String(vendor?._id || vendor) && item.quantity - (item.refundedQuantity || 0) > 0);

/** Refunds everything a vendor was to supply; if nothing is left on the order, the rest (delivery) too. */
async function refundVendorPart(order: any, vendor: any, reason: string, by: string) {
  for (const { index, item } of vendorLines(order, vendor)) await refundStoreItem(order, { index, quantity: item.quantity - (item.refundedQuantity || 0), reason, by, restock: false });
  const anythingLeft = (order.items || []).some((i: any) => i.quantity - (i.refundedQuantity || 0) > 0);
  if (!anythingLeft && order.total - itemRefundTotal(order) > 0) await refundStoreOrder(order, { reason, by, restock: false });
}

/**
 * ATP has received a vendor's items for an order and checked them. Passed: the vendor is owed from
 * now. Failed: the item goes back to the vendor, who brings a replacement, or the buyer is refunded.
 */
export async function recordCheck(order: any, vendor: any, opts: { ok: boolean, note: string, by: string, failAction?: "replace" | "refund" }) {
  if (order.paymentStatus !== "Paid" || order.status === "Cancelled") throw new Error("This order isn't paid, or was cancelled");
  const part = (order.parts || []).find((p: any) => p.vendor && String(p.vendor?._id || p.vendor) === String(vendor?._id || vendor));
  if (!part) throw new Error("That vendor has nothing on this order");
  if (part.status !== "to_send") throw new Error(part.status === "checked" ? "Already checked" : "This vendor's part is closed");
  const now = new Date();
  part.checks.push({ at: now, ok: opts.ok, note: opts.note, by: opts.by });
  const vendorId = part.vendor?._id || part.vendor;
  if (opts.ok) {
    part.status = "checked"; part.checkedAt = now; part.checkedBy = opts.by;
    addHistory(order, "Checked at ATP", opts.by, opts.note || "Passed");
    await order.save();
    const sale: any = await recordSale(order, vendorId);
    if (sale) await mailVendor(vendorId, `Order ${order.orderNumber}: received and checked`, `<p>ATP has received and checked your items for order ${order.orderNumber}. ATP now owes you ${naira(sale.amount)}, shown in your portal under Money.</p>`);
    return { order, sale };
  }
  addHistory(order, "Failed ATP's check", opts.by, opts.note);
  if (opts.failAction === "refund") {
    await order.save();
    await refundVendorPart(order, vendorId, `Didn't pass ATP's quality check: ${opts.note}`, opts.by);
    await order.save();
    return { order };
  }
  // Replace: the clock starts again for the vendor to bring a good one.
  part.dueFrom = now; part.droppedAt = undefined; part.remindedAt = undefined; part.lateAlertAt = undefined;
  await order.save();
  await mailVendor(vendorId, `Order ${order.orderNumber}: item didn't pass ATP's check`, `<p>Your item for order ${order.orderNumber} didn't pass ATP's check: ${opts.note}</p><p>Please collect it and bring a replacement to ATP within 2 working days: ${await dropoffNote()}</p>`);
  return { order };
}

/**
 * Hourly: vendors who haven't confirmed a paid order within 24 hours have it refunded; vendors who
 * haven't brought it after 2 days get a reminder, and after 3 days ATP's team is alerted.
 */
/** Vendors bring paid items to ATP within this many days (calendar days, weekends included). */
export const VENDOR_BRING_DAYS = 2;
const DAY_MS = 864e5;

export async function runVendorDeadlines(now = new Date()) {
  const orders: any[] = await StoreOrder.find({ paymentStatus: "Paid", status: "Processing", parts: { $elemMatch: { vendor: { $ne: null }, status: "to_send" } } });
  let refunded = 0, reminded = 0, late = 0;
  for (const order of orders) {
    for (const part of order.parts) {
      if (!part.vendor || part.status !== "to_send") continue;
      const start = new Date(part.dueFrom || order.paidAt || order.createdAt);
      if (!part.confirmedAt && now.getTime() - start.getTime() > 24 * 3600_000) {
        addHistory(order, "Vendor didn't confirm in 24 hours", "system");
        await order.save();
        try { await refundVendorPart(order, part.vendor, "The supplier couldn't confirm the item was available", "system"); refunded++; }
        catch (error: any) { await mailAtpTeam(`Couldn't refund unconfirmed items on ${order.orderNumber}`, `<p>A vendor didn't confirm their items in 24 hours, and the automatic refund failed: ${esc(error.message)}. Please refund the buyer from the order.</p>`); }
        continue;
      }
      if (part.confirmedAt && !part.remindedAt && now.getTime() > start.getTime() + VENDOR_BRING_DAYS * DAY_MS) {
        part.remindedAt = now; reminded++;
        await mailVendor(part.vendor, `Reminder: bring order ${order.orderNumber} to ATP`, `<p>ATP hasn't received your items for order ${order.orderNumber} yet. They were due within ${VENDOR_BRING_DAYS} days. ${esc(await dropoffNote())}</p>`);
      } else if (part.confirmedAt && !part.lateAlertAt && now.getTime() > start.getTime() + (VENDOR_BRING_DAYS + 1) * DAY_MS) {
        part.lateAlertAt = now; late++;
        const v: any = await Vendor.findById(part.vendor).select("businessName phone").lean();
        await mailAtpTeam(`Vendor late with order ${order.orderNumber}`, `<p>${esc(v?.businessName || "A vendor")} (${esc(v?.phone || "")}) hasn't brought their items for order ${order.orderNumber}, 3 days after the order was paid. Call them, or refund the buyer for those items from the order.</p>`);
      }
    }
    if (order.isModified()) await order.save();
  }
  return { refunded, reminded, late };
}

/** How many days after delivery a buyer can report a faulty item (Store → Settings; 30 by default). */
export async function problemReportDays() {
  const s: any = await StoreSettings.findOne({ key: "primary" }).select("problemReportDays").lean();
  const days = Number(s?.problemReportDays);
  return Number.isInteger(days) && days >= 1 && days <= 365 ? days : 30;
}

/** Money already refunded (or on its way back) one item at a time. */
export const itemRefundTotal = (order: any) => (order.itemRefunds || []).filter((r: any) => r.status !== "failed").reduce((s: number, r: any) => s + r.amount, 0);

/** What the buyer paid for one of this line: the Premium price on ATP's own items, the full price on vendors'. */
export const paidEach = (order: any, item: any) => !item.vendor && order.memberDiscount ? Math.round(item.price * (1 - order.memberDiscount / 100)) : item.price;

/** Refunds some of one line of an order through Paystack, for when it can't be supplied. */
export async function refundStoreItem(order: any, opts: { index: number, quantity: number, reason: string, by: string, restock?: boolean }) {
  if (order.paymentStatus !== "Paid") throw new Error("Only paid orders can be refunded");
  if (order.refund?.status === "pending" || order.refund?.status === "processed") throw new Error("This order is already being refunded in full");
  const item = order.items?.[opts.index];
  if (!item) throw new Error("That item isn't on this order");
  const left = item.quantity - (item.refundedQuantity || 0);
  const quantity = Math.floor(Number(opts.quantity));
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > left) throw new Error(left ? `Choose 1 to ${left}` : "This item has already been refunded");
  const amount = paidEach(order, item) * quantity;
  if (itemRefundTotal(order) + amount > order.total) throw new Error("That's more than the buyer paid");
  try {
    await refundTransaction(order.paymentReference, Math.round(amount * 100), `${order.orderNumber}: ${quantity}x ${item.name}: ${opts.reason}`.slice(0, 200));
  } catch (error: any) {
    addHistory(order, "Item refund failed", opts.by, error.message);
    await order.save();
    throw error;
  }
  item.refundedQuantity = (item.refundedQuantity || 0) + quantity;
  order.itemRefunds.push({ index: opts.index, name: item.name, quantity, amount, reason: opts.reason, by: opts.by, status: "pending", requestedAt: new Date() });
  if (opts.restock !== false && order.stockHeld) { await releaseStock([{ ...(item.toObject?.() || item), quantity }]); item.restockedQuantity = (item.restockedQuantity || 0) + quantity; }
  addHistory(order, "Item refund started", opts.by, `${quantity}× ${item.name}, ${naira(amount)}: ${opts.reason}`);
  await settleItemRefund(order, item, quantity, opts.reason);
  await order.save();
  await notifyBuyer(order, "item_refund", `${quantity > 1 ? `${quantity}× ` : ""}${item.name}`);
  return { order, amount };
}
