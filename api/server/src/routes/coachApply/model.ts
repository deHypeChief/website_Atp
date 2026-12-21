import mongoose from "mongoose";

/**
 * Independent coaches pay ATP to be listed and find students. ATP's own contracted coaches don't.
 * The admin sets the fee: an amount and whether it is paid once or every year.
 */
const settingsSchema = new mongoose.Schema({
  key: { type: String, default: "primary", unique: true },
  amount: { type: Number, default: 0, min: 0 },                 // naira
  period: { type: String, enum: ["one_off", "yearly"], default: "yearly" },
  open: { type: Boolean, default: false },                      // taking applications
  note: { type: String, default: "" },                          // what the fee covers, shown on the apply page
  updatedBy: { type: String, default: "" },
}, { timestamps: true });
export const CoachFeeSettings = mongoose.model("CoachFeeSettings", settingsSchema);
export async function feeSettings() {
  return (await CoachFeeSettings.findOne({ key: "primary" }).lean()) as any || { amount: 0, period: "yearly", open: false, note: "" };
}

const applicationSchema = new mongoose.Schema({
  coachName: { type: String, required: true, trim: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  phone: { type: String, default: "", trim: true },
  title: { type: String, default: "" },
  bioInfo: { type: String, default: "" },
  imageUrl: { type: String, default: "" },
  experienceYears: { type: Number, default: 0 },
  specialties: { type: [String], default: [] },
  certifications: { type: [String], default: [] },
  venues: { type: [String], default: [] },
  availability: { type: String, default: "" },
  status: { type: String, enum: ["awaiting_payment", "submitted", "approved", "rejected", "expired"], default: "awaiting_payment", index: true },
  fee: { amount: Number, period: String },
  paymentReference: { type: String, index: true },
  paidAt: Date,
  paidAmount: Number,
  refund: { status: String, amount: Number, at: Date, error: String },
  reviewedBy: String,
  reviewedAt: Date,
  reason: String,
  coach: { type: mongoose.Schema.Types.ObjectId, ref: "Coach" },
}, { timestamps: true });
export const CoachApplication = mongoose.model("CoachApplication", applicationSchema);

/** One Paystack charge for a coach: the application fee, or a yearly renewal. */
const paymentSchema = new mongoose.Schema({
  kind: { type: String, enum: ["application", "renewal"], required: true },
  reference: { type: String, required: true, unique: true },
  amount: { type: Number, required: true },                     // naira
  application: { type: mongoose.Schema.Types.ObjectId, ref: "CoachApplication" },
  coach: { type: mongoose.Schema.Types.ObjectId, ref: "Coach" },
  status: { type: String, enum: ["pending", "paid", "short"], default: "pending" },
  paidAt: Date,
}, { timestamps: true });
export const CoachFeePayment = mongoose.model("CoachFeePayment", paymentSchema);
