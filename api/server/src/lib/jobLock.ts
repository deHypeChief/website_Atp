import mongoose from "mongoose";

/**
 * Makes a scheduled job run once per time slot, even if two copies of the API are running (for
 * example for a minute during a deploy). The first copy to record the slot runs the job; the
 * other finds the record already there and skips. Records delete themselves after a week.
 */
const jobRunSchema = new mongoose.Schema({
    name: { type: String, required: true },
    slot: { type: String, required: true },
    at: { type: Date, default: Date.now, expires: 7 * 24 * 3600 },
});
jobRunSchema.index({ name: 1, slot: 1 }, { unique: true });
const JobRun = mongoose.models.JobRun || mongoose.model("JobRun", jobRunSchema);

/** Runs `fn` unless another copy already ran `name` in this slot (default: this minute). */
export async function onceAcrossServers<T>(name: string, fn: () => Promise<T>, slot = new Date().toISOString().slice(0, 16)): Promise<T | undefined> {
    try {
        await JobRun.create({ name, slot });
    } catch (error: any) {
        if (error?.code === 11000) return undefined;   // another copy has it
        throw error;
    }
    return fn();
}
