import mongoose from "mongoose";

/** A vendor's password reset code: only its hash is stored, it lasts 30 minutes, five wrong tries cancel it. */
export const VENDOR_RESET_MINUTES = 30;
const schema = new mongoose.Schema({
  vendor: { type: mongoose.Schema.Types.ObjectId, ref: "Vendor", required: true, index: true },
  token: { type: String, required: true },
  attempts: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, default: () => new Date(Date.now() + VENDOR_RESET_MINUTES * 60_000) },
});
export default mongoose.model("VendorResetCode", schema);
