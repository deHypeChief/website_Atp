import mongoose, { Schema } from "mongoose";

/**
 * A one-time code that lets a coach set their password: sent when the admin invites them
 * (valid for 7 days) or when they ask to reset it (valid for 30 minutes). Only a hash is stored.
 */
const coachCodeSchema = new Schema({
    coach: { type: Schema.Types.ObjectId, ref: "Coach", required: true, index: true },
    token: { type: String, required: true },
    purpose: { type: String, enum: ["invite", "reset"], default: "reset" },
    attempts: { type: Number, default: 0 },
    createdAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
});
export const CoachCode = mongoose.model("CoachCode", coachCodeSchema);

/**
 * A class on a coach's schedule. The coach sets the date, time and venue; the players on it
 * see it under "My coach". Recurring classes are stored as one record per date, linked by series.
 */
const trainingClassSchema = new Schema({
    coach: { type: Schema.Types.ObjectId, ref: "Coach", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 80 },
    startsAt: { type: Date, required: true, index: true },
    minutes: { type: Number, default: 60, min: 15, max: 480 },
    venue: { type: String, default: "", trim: true, maxlength: 120 },
    notes: { type: String, default: "", trim: true, maxlength: 1000 },
    players: [{ type: Schema.Types.ObjectId, ref: "User" }],
    status: { type: String, enum: ["scheduled", "done", "cancelled"], default: "scheduled" },
    attended: [{ type: Schema.Types.ObjectId, ref: "User" }],
    series: { type: String, default: "" },
    remindedAt: { type: Date, default: null },     // the automatic "class tomorrow" reminder
}, { timestamps: true });
trainingClassSchema.index({ players: 1, startsAt: 1 });
export const TrainingClass = mongoose.model("TrainingClass", trainingClassSchema);

/** A reminder or message a coach sent, kept so they can see what went out. */
const coachMessageSchema = new Schema({
    coach: { type: Schema.Types.ObjectId, ref: "Coach", required: true, index: true },
    players: [{ type: Schema.Types.ObjectId, ref: "User" }],
    trainingClass: { type: Schema.Types.ObjectId, ref: "TrainingClass", default: null },
    audience: { type: String, default: "" },        // "All my players", a class title or player names
    title: { type: String, required: true, maxlength: 80 },
    message: { type: String, required: true, maxlength: 1000 },
    emailed: { type: Boolean, default: false },
}, { timestamps: true });
export const CoachMessage = mongoose.model("CoachMessage", coachMessageSchema);

/** What a coach scores in an assessment, 1 (starting out) to 5 (excellent). */
export const SKILLS = [
    { key: "forehand", label: "Forehand" },
    { key: "backhand", label: "Backhand" },
    { key: "serve", label: "Serve" },
    { key: "return", label: "Return" },
    { key: "volley", label: "Volleys & net play" },
    { key: "footwork", label: "Footwork & movement" },
    { key: "fitness", label: "Fitness" },
    { key: "tactics", label: "Tactics & shot choice" },
    { key: "mental", label: "Focus & match temperament" },
] as const;
export const SKILL_KEYS = SKILLS.map((s) => s.key);

/** A coach's assessment of one player on one day: scores for the skills they looked at, and notes. */
const assessmentSchema = new Schema({
    coach: { type: Schema.Types.ObjectId, ref: "Coach", required: true, index: true },
    player: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    date: { type: Date, default: Date.now },
    scores: { type: Map, of: Number, default: {} },
    strengths: { type: String, default: "", trim: true, maxlength: 1000 },
    workOn: { type: String, default: "", trim: true, maxlength: 1000 },
    notes: { type: String, default: "", trim: true, maxlength: 2000 },
}, { timestamps: true });
assessmentSchema.index({ player: 1, date: -1 });
export const Assessment = mongoose.model("Assessment", assessmentSchema);

/** Keeps only known skills with whole scores 1–5. */
export function cleanScores(input: unknown): Record<string, number> {
    const out: Record<string, number> = {};
    if (!input || typeof input !== "object") return out;
    for (const key of SKILL_KEYS) {
        const n = Math.round(Number((input as any)[key]));
        if (n >= 1 && n <= 5) out[key] = n;
    }
    return out;
}
