/** Shared by the admin user list and user details. */
export type PlanState = "active" | "grace" | "expired" | "unpaid" | "none";

/** Whether a membership or training plan is in force right now. */
export function planState(part: { status?: string; plan?: string; endDate?: Date | string; gracePeriod?: Date | string } | undefined, now = new Date()): PlanState {
    if (!part || !part.plan || part.plan === "none") return "none";
    if (part.status !== "Paid") return part.status === "Expired" ? "expired" : "unpaid";
    const end = part.endDate ? new Date(part.endDate).getTime() : Infinity;
    if (end > now.getTime()) return "active";
    const grace = part.gracePeriod ? new Date(part.gracePeriod).getTime() : 0;
    return grace > now.getTime() ? "grace" : "expired";
}
