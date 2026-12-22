import mongoose from "mongoose";

const topicSchema = new mongoose.Schema({
  author: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  title: { type: String, required: true, trim: true },
  prompt: { type: String, required: true, trim: true },
  tag: { type: String, default: "Open court", trim: true },
  status: { type: String, enum: ["draft", "published", "locked"], default: "draft" },
  pinned: { type: Boolean, default: false },
  replyCount: { type: Number, default: 0, min: 0 },
  likeCount: { type: Number, default: 0, min: 0 },
  viewCount: { type: Number, default: 0, min: 0 },
  likedBy: { type: [String], default: [], select: false },
  viewers: { type: [String], default: [], select: false },
  lastActivityAt: { type: Date, default: Date.now },
  // Players who reported the post. Three reports hide it until an admin looks.
  reportedBy: { type: [String], default: [], select: false },
  reportCount: { type: Number, default: 0 },
}, { timestamps: true });

const commentSchema = new mongoose.Schema({
  topic: { type: mongoose.Schema.Types.ObjectId, ref: "CommunityTopic", required: true, index: true },
  author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  parent: { type: mongoose.Schema.Types.ObjectId, ref: "CommunityComment", default: null },
  body: { type: String, required: true, trim: true, maxlength: 1500 },
  status: { type: String, enum: ["visible", "removed"], default: "visible" },
  reportedBy: { type: [String], default: [], select: false },
  reportCount: { type: Number, default: 0 },
}, { timestamps: true });

export const CommunityTopic = mongoose.model("CommunityTopic", topicSchema);
export const CommunityComment = mongoose.model("CommunityComment", commentSchema);
