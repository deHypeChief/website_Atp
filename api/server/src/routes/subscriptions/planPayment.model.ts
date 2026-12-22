import mongoose from "mongoose";

/**
 * A membership or training payment ATP started.
 *
 * The record is written before the player is sent to Paystack, with the exact amount in kobo.
 * When Paystack confirms a payment, the webhook looks the reference up here and only grants the
 * plan if the record exists, the amount and currency match, and it hasn't been used yet. A
 * reference ATP didn't create, or a payment for the wrong amount, grants nothing.
 */
const planPaymentSchema = new mongoose.Schema({
    reference: { type: String, required: true, unique: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    kind: { type: String, enum: ["membership", "training", "renewal", "ticket"], required: true },
    plan: { type: String, required: true },          // membership plan, training package slug or tournament id
    months: { type: Number, required: true, min: 1 },
    amountKobo: { type: Number, required: true, min: 1 },
    currency: { type: String, default: "NGN" },
    coachId: { type: String },
    autoRenew: { type: Boolean, default: false },
    status: { type: String, enum: ["pending", "paid", "short", "failed"], default: "pending", index: true },
    paidAt: Date,
    note: String,
}, { timestamps: true });

export const PlanPayment = mongoose.model("PlanPayment", planPaymentSchema);
export default PlanPayment;
