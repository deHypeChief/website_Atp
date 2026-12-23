import mongoose from "mongoose";

/**
 * A store order. Stock is held from checkout until payment or until the hold runs out
 * (see stock.ts and service.ts), so an order that is paid always has its stock.
 * Statuses: Awaiting payment → Processing → Shipped → Delivered, or Cancelled / Expired.
 */
const orderSchema = new mongoose.Schema({
  orderNumber: { type:String, required:true, unique:true },
  user: { type:mongoose.Schema.Types.ObjectId, ref:"User", required:true },
  // Placed without signing in. The buyer follows it through a private link carrying accessKey,
  // and their account (made from the email at checkout) gets a password only if they choose one.
  guest: { type:Boolean, default:false },
  accessKey: { type:String, select:false },
  items: [{
    product: { type:mongoose.Schema.Types.ObjectId, ref:"Product", required:true },
    name: String, image: String, price: Number, quantity: Number, size: String, color: String,
    // Who supplies this line and what ATP pays them for each. Empty for ATP's own stock.
    vendor: { type:mongoose.Schema.Types.ObjectId, ref:"Vendor" },
    vendorPrice: Number,
    // How many of this line have been refunded on their own (see itemRefunds).
    refundedQuantity: { type:Number, default:0 },
    restockedQuantity: { type:Number, default:0 },
  }],
  // Refunds of single items, for when one item in an order can't be supplied.
  itemRefunds: [{
    index: Number, name: String, quantity: Number, amount: Number, reason: String, by: String,
    status: { type:String, enum:["pending","processed","failed"], default:"pending" },
    requestedAt: Date, processedAt: Date, error: String,
  }],
  // One part per supplier (vendor, or ATP itself when vendor is empty). Each supplier sends
  // their part; the order is Shipped / Delivered once every part is.
  // Vendors bring their items to ATP; ATP checks them, then ships the whole order to the buyer.
  // to_send: waiting for the vendor; checked: at ATP and passed (the vendor is owed from here).
  // shipped/delivered are from orders before this flow.
  parts: [{
    vendor: { type:mongoose.Schema.Types.ObjectId, ref:"Vendor" },
    status: { type:String, enum:["to_send","checked","shipped","delivered","cancelled"], default:"to_send" },
    confirmedAt: Date,        // vendor said "I have it" (within 24 hours of payment)
    droppedAt: Date,          // vendor says they've brought it to ATP
    dueFrom: Date,            // deadlines count from here (payment, or a failed check)
    remindedAt: Date,
    lateAlertAt: Date,
    checkedAt: Date,
    checkedBy: String,
    checks: [{ at: Date, ok: Boolean, note: String, by: String }],
    shippedAt: Date,
    deliveredAt: Date,
    note: { type:String, default:"" },
  }],
  // ATP's proof that the buyer got their order: a photo at the door, and a note.
  deliveryProof: { photo: String, note: String, by: String, at: Date },
  subtotal: { type:Number, required:true },
  // What the buyer pays: subtotal less the member discount, plus delivery.
  total: { type:Number, required:true },
  memberDiscount: { type:Number, default:0 },  // % off the items for a Premium member
  deliveryMethod: { type:String, enum:["abuja","nationwide","collection",""], default:"" },
  deliveryFee: { type:Number, default:0 },
  delivery: { name:String, phone:String, address:String, state:String, city:String, note:String },
  paymentReference: { type:String, required:true, unique:true },
  paymentStatus: { type:String, enum:["Pending","Paid","Failed","Refunded"], default:"Pending" },
  status: { type:String, enum:["Awaiting payment","Processing","Shipped","Delivered","Cancelled","Expired"], default:"Awaiting payment" },
  paidAt: Date,
  // When the buyer said they got their order and it's right (or staff did, after calling them).
  // Vendors are owed for their items only from this point.
  receivedAt: Date,
  receivedBy: String,
  deliveredAt: Date,
  // Stock is held while this is true; holdExpiresAt is when an unpaid order lets it go.
  stockHeld: { type:Boolean, default:false },
  holdExpiresAt: Date,
  cancelReason: { type:String, default:"" },
  refund: {
    status: { type:String, enum:["", "pending", "processed", "failed"], default:"" },
    amount: Number,
    reason: String,
    requestedAt: Date,
    processedAt: Date,
    by: String,
    error: String,
  },
  // A chargeback opened by the buyer's bank, as Paystack reports it.
  dispute: {
    status: { type:String, default:"" },
    reason: String,
    openedAt: Date,
    resolvedAt: Date,
  },
  history: [{ _id:false, status:String, at:{ type:Date, default:Date.now }, by:String, note:String }],
}, { timestamps:true });

orderSchema.index({ status:1, holdExpiresAt:1 });
orderSchema.index({ accessKey:1 }, { unique:true, sparse:true });

export default mongoose.model("StoreOrder", orderSchema);
