import mongoose from "mongoose";

/** Admin-wide security rules, set by an Owner. */
const schema = new mongoose.Schema({
  key: { type: String, unique: true, default: "primary" },
  // Owner and Finance admins must use two-step sign-in before they can do anything else.
  requireTwoStep: { type: Boolean, default: false },
  updatedBy: String,
}, { timestamps: true });
const SecurityPolicy = mongoose.model("AdminSecurityPolicy", schema);
export default SecurityPolicy;

// Read on every admin request, so kept for 30 seconds.
let cached: { at: number, requireTwoStep: boolean } | null = null;
export async function requireTwoStep() {
  if (cached && Date.now() - cached.at < 30_000) return cached.requireTwoStep;
  const doc: any = await SecurityPolicy.findOne({ key: "primary" }).lean();
  cached = { at: Date.now(), requireTwoStep: !!doc?.requireTwoStep };
  return cached.requireTwoStep;
}
export const forgetPolicy = () => { cached = null; };
/** Roles that must use two-step sign-in when the rule is on. */
export const mustUseTwoStep = (role: string) => role === "owner" || role === "finance";
