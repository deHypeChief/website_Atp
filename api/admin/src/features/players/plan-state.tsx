/** Where a membership or training plan stands. Worked out on the server (lib/planState.ts). */
export type PlanState = "active" | "grace" | "expired" | "unpaid" | "none"

const STATE: Record<PlanState, { label: string, cls: string }> = {
  active: { label: "Active", cls: "bg-[#8bd000]/15 text-[#4d7a00] dark:text-[#a6e22e]" },
  grace: { label: "Grace period", cls: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
  expired: { label: "Expired", cls: "bg-red-500/10 text-red-700 dark:text-red-300" },
  unpaid: { label: "Not paid", cls: "bg-muted text-muted-foreground" },
  none: { label: "None", cls: "bg-muted text-muted-foreground" },
}

export function PlanBadge({ state }: { state: PlanState }) {
  const s = STATE[state] || STATE.none
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${s.cls}`}>{s.label}</span>
}

export const shortDate = (d?: string | null) => d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—"
export const daysUntil = (d?: string | null) => d ? Math.ceil((new Date(d).getTime() - Date.now()) / 86_400_000) : null
export const titleCase = (s?: string | null) => s ? s.charAt(0).toUpperCase() + s.slice(1).replace(/-/g, " ") : ""
