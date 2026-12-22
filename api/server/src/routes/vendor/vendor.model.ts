import mongoose from "mongoose";

/**
 * A business that supplies stock to the ATP store. Vendors apply, ATP approves them, then they
 * list items at their own price. ATP sets the price buyers pay and sells under its own name;
 * the vendor keeps the stock and delivers to the buyer, and ATP pays them outside the app.
 */
const vendorSchema = new mongoose.Schema({
  businessName: { type: String, required: true, trim: true },
  contactName: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  phone: { type: String, required: true, trim: true },
  city: { type: String, default: "", trim: true },
  address: { type: String, default: "", trim: true },
  sells: { type: String, default: "", trim: true },
  cacNumber: { type: String, default: "", trim: true },      // CAC registration number (RC/BN), if they gave it          // what they sell, from the application
  password: { type: String, required: true, select: false },  // Bun.password hash
  status: { type: String, enum: ["pending", "approved", "suspended", "rejected"], default: "pending", index: true },
  statusNote: { type: String, default: "" },
  statusAt: Date,
  statusBy: String,
  agreementAcceptedAt: Date,
  // Where ATP sends their money. A change is flagged to ATP before the next payout.
  bank: {
    bankName: { type: String, default: "" },
    accountNumber: { type: String, default: "" },
    accountName: { type: String, default: "" },
    updatedAt: Date,
  },
  bankConfirmedAt: Date,   // when ATP last confirmed the bank details with the vendor
  // Raised on password change or suspension, so older sign-ins stop working.
  tokenVersion: { type: Number, default: 0 },
  // Wrong passwords in a row, and when sign-in reopens after too many (kept in the database, so a restart doesn't reset it).
  loginFails: { type: Number, default: 0 },
  lockedUntil: { type: Date, default: null },
  lastLoginAt: Date,
  // When we warned them that their account will be paused for inactivity.
  inactivityWarnedAt: Date,
}, { timestamps: true });

export default mongoose.model("Vendor", vendorSchema);
