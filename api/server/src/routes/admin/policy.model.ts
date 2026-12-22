import mongoose from "mongoose";

/** Admin-wide security rules, set by an Owner. */
const schema = new mongoose.Schema({
  key: { type: String, unique: true, default: "primary" },
  // Every admin must use two-step sign-in before they can do anything else. On unless an Owner turns it off.
  requireTwoStep: { type: Boolean, default: true },
  updatedBy: String,
}, { timestamps: true });
const SecurityPolicy = mongoose.model("AdminSecurityPolicy", schema);
export default SecurityPolicy;

// Read on every admin request, so kept for 30 seconds.
let cached: { at: number, requireTwoStep: boolean } | null = null;
export async function requireTwoStep() {
  if (cached && Date.now() - cached.at < 30_000) return cached.requireTwoStep;
  const doc: any = await SecurityPolicy.findOne({ key: "primary" }).lean();
  // No saved rule yet means the safe default: required.
  cached = { at: Date.now(), requireTwoStep: doc ? !!doc.requireTwoStep : true };
  return cached.requireTwoStep;
}
export const forgetPolicy = () => { cached = null; };
/** Roles that must use two-step sign-in when the rule is on: every admin. */
export const mustUseTwoStep = (_role: string) => true;
