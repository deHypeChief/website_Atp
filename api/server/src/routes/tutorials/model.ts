import mongoose, { Schema } from "mongoose";

/**
 * Free weekly tutorials made by ATP coaches. A coach uploads a video from the coach portal;
 * it waits for the ATP team to review it in the admin, and once approved it appears in the
 * picture vault's Coach tutorials (/vault/tutorials) on the website.
 *
 * uploading → pending → approved
 *                     ↘ changes (sent back with a note; the coach can edit and resubmit)
 */
export const TUTORIAL_TOPICS = ["Forehand", "Backhand", "Serve", "Return", "Volley", "Footwork", "Fitness", "Tactics", "Mindset", "Doubles"] as const;
export const TUTORIAL_LEVELS = ["Everyone", "Juniors", "Beginners", "Intermediate", "Advanced"] as const;
export const VIDEO_TYPES: Record<string, string> = { "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm" };
export const MAX_VIDEO_BYTES = 500 * 1024 * 1024;
export const MAX_VIDEO_SECONDS = 20 * 60;

export type TutorialStatus = "uploading" | "pending" | "approved" | "changes";

export interface ITutorial {
    coach: mongoose.Types.ObjectId;
    title: string;
    description: string;
    topic: string;
    level: string;
    status: TutorialStatus;
    videoKey: string;
    videoUrl: string;
    videoType: string;
    sizeBytes: number;
    durationSec: number;
    posterKey: string;
    posterUrl: string;
    reviewNote: string;
    reviewedBy: mongoose.Types.ObjectId | null;
    reviewedAt: Date | null;
    submittedAt: Date | null;
    publishedAt: Date | null;
    views: number;
    createdAt?: Date;
}

const tutorialSchema = new Schema<ITutorial>({
    coach: { type: Schema.Types.ObjectId, ref: "Coach", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, default: "", maxlength: 1000 },
    topic: { type: String, required: true },
    level: { type: String, required: true },
    status: { type: String, enum: ["uploading", "pending", "approved", "changes"], default: "uploading", index: true },
    videoKey: { type: String, required: true },
    videoUrl: { type: String, required: true },
    videoType: { type: String, required: true },
    sizeBytes: { type: Number, default: 0 },
    durationSec: { type: Number, default: 0 },
    posterKey: { type: String, default: "" },
    posterUrl: { type: String, default: "" },
    reviewNote: { type: String, trim: true, default: "", maxlength: 600 },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
    reviewedAt: { type: Date, default: null },
    submittedAt: { type: Date, default: null },
    publishedAt: { type: Date, default: null, index: true },
    views: { type: Number, default: 0 },
}, { timestamps: true });

const Tutorial = mongoose.model<ITutorial>("Tutorial", tutorialSchema);
export default Tutorial;
