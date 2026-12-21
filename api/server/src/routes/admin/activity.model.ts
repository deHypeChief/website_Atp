import mongoose from "mongoose";

/** One change made in the admin: who, what and when. Read requests are not logged. */
const activitySchema = new mongoose.Schema({
  admin: { type: mongoose.Schema.Types.ObjectId, ref: "Admin" },
  adminName: String,
  method: String,
  path: String,
  status: Number,
  at: { type: Date, default: Date.now },
});
activitySchema.index({ at: -1 });

export default mongoose.model("AdminActivity", activitySchema);
