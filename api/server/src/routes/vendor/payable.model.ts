import mongoose from "mongoose";

/**
 * What ATP owes a vendor (or, for a "recover" line, what a vendor owes back after a refund
 * on something ATP had already paid for). A sale line is created when the vendor's part of
 * an order is delivered. ATP pays outside the app and records the bank transfer here.
 *
 * owed → paid. A problem report on the order puts owed lines on hold until it is answered;
 * a refund cancels lines that weren't paid yet.
 */
const payableSchema = new mongoose.Schema({
  vendor: { type: mongoose.Schema.Types.ObjectId, ref: "Vendor", required: true, index: true },
  order: { type: mongoose.Schema.Types.ObjectId, ref: "StoreOrder", required: true, index: true },
  orderNumber: String,
  kind: { type: String, enum: ["sale", "recover"], default: "sale" },
  lines: [{ product: mongoose.Schema.Types.ObjectId, name: String, size: String, color: String, quantity: Number, vendorPrice: Number }],
  amount: { type: Number, required: true },   // naira; negative for "recover"
  status: { type: String, enum: ["owed", "held", "paid", "cancelled"], default: "owed", index: true },
  note: { type: String, default: "" },
  paidAt: Date,
  paidBy: String,
  transferReference: { type: String, default: "" },  // the bank transfer's reference
}, { timestamps: true });

// One sale line per vendor per order, so marking delivered twice can't double what's owed.
payableSchema.index({ order: 1, vendor: 1, kind: 1 }, { unique: true, partialFilterExpression: { kind: "sale" } });

export default mongoose.model("VendorPayable", payableSchema);
