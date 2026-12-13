// A membership or training plan is only active until its end date. The stored status says "Paid"
// until the expiry job marks it "Expired", so anything that decides access or price reads the
// status through here, and an ended plan never counts as active, even before the job has run.

type Plan = { status?: string, endDate?: Date | string | null } | null | undefined;

/** "Paid" while the plan is running; "Expired" once its end date has passed; otherwise as stored. */
export function effectiveStatus(plan: Plan, now = new Date()): string {
    const status = plan?.status || "Not Paid";
    if (status === "Paid" && plan?.endDate && new Date(plan.endDate).getTime() <= now.getTime()) return "Expired";
    return status;
}

export const isActive = (plan: Plan, now = new Date()) => effectiveStatus(plan, now) === "Paid";

/** Mongo filter for plans that are paid and still running (field is "membership" or "training"). */
export const activeFilter = (field: "membership" | "training", now = new Date()) => ({
    [`${field}.status`]: "Paid",
    $or: [{ [`${field}.endDate`]: { $gt: now } }, { [`${field}.endDate`]: null }, { [`${field}.endDate`]: { $exists: false } }],
});
