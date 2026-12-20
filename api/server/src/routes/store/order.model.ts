import mongoose from "mongoose";

/**
 * A store order. Stock is held from checkout until payment or until the hold runs out
 * (see stock.ts and service.ts), so an order that is paid always has its stock.
 * Statuses: Awaiting payment → Processing → Shipped → Delivered, or Cancelled / Expired.
 */
const orderSchema = new mongoose.Schema({
  orderNumber: { type:String, required:true, unique:true },
  user: { type:mongoose.Schema.Types.ObjectId, ref:"User", required:true },
  items: [{
    product: { type:mongoose.Schema.Types.ObjectId, ref:"Product", required:true },
    name: String, image: String, price: Number, quantity: Number, size: String, color: String,
  }],
  subtotal: { type:Number, required:true },
  // What the buyer pays: subtotal less the member discount, plus delivery.
  total: { type:Number, required:true },
  memberDiscount: { type:Number, default:0 },  // % off the items for a Premium member
  deliveryMethod: { type:String, enum:["abuja","nationwide","collection",""], default:"" },
  deliveryFee: { type:Number, default:0 },
  delivery: { name:String, phone:String, address:String, note:String },
  paymentReference: { type:String, required:true, unique:true },
  paymentStatus: { type:String, enum:["Pending","Paid","Failed","Refunded"], default:"Pending" },
  status: { type:String, enum:["Awaiting payment","Processing","Shipped","Delivered","Cancelled","Expired"], default:"Awaiting payment" },
  paidAt: Date,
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

export default mongoose.model("StoreOrder", orderSchema);
