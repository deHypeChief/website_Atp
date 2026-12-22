import mongoose from "mongoose";

/**
 * A buyer's report of a problem with an order. Kept for at least five years, as the
 * FCCPC's draft consumer regulations ask. The buyer gets an automatic acknowledgement when
 * they report; `respondBy` is 15 business days later.
 */
const complaintSchema = new mongoose.Schema({
  order: { type: mongoose.Schema.Types.ObjectId, ref: "StoreOrder", required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  type: { type: String, enum: ["not_received", "faulty", "not_as_described", "wrong_item", "other"], required: true },
  message: { type: String, required: true, trim: true, maxlength: 2000 },
  // Photos the buyer sent as proof (required for faulty, wrong or misdescribed items).
  photos: [String],
  // What the buyer asked for on a faulty, wrong or misdescribed item. The choice is theirs (FCCPA s.122).
  wants: { type: String, enum: ["", "refund", "replacement"], default: "" },
  status: { type: String, enum: ["open", "resolved", "rejected"], default: "open" },
  acknowledgedAt: Date,
  respondBy: Date,
  resolution: { type: String, default: "", trim: true },
  outcome: { type: String, enum: ["", "refund", "replacement", "partial", "no_action"], default: "" },
  resolvedAt: Date,
  resolvedBy: String,
}, { timestamps: true });

complaintSchema.index({ status: 1, respondBy: 1 });

export default mongoose.model("StoreComplaint", complaintSchema);
