import type { TournamentSummary } from "@/apis/endpoints"

const STAGE: Record<TournamentSummary["stage"], { label: string, cls: string }> = {
  upcoming: { label: "Upcoming", cls: "bg-sky-500/15 text-sky-700 dark:text-sky-300" },
  underway: { label: "Underway", cls: "bg-[#9be229]/20 text-[#3d6600] dark:text-[#a6e22e]" },
  closed: { label: "Closed", cls: "bg-muted text-muted-foreground" },
}

/** Where a tournament stands: Upcoming → Underway (draw released or the day has come) → Closed. */
export function StageBadge({ stage }: { stage: TournamentSummary["stage"] }) {
  const s = STAGE[stage]
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${s.cls}`}>{s.label}</span>
}

export const tournamentDate = (d: string) => new Date(d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })
export const naira = (v: string | number) => { const n = Number(String(v).replace(/[₦,\s]/g, "")); return Number.isFinite(n) && n > 0 ? `₦${n.toLocaleString("en-NG")}` : String(v || "—") }
export const LEVELS: Array<[string, string]> = [
  ["kids amatuer", "Junior foundation"], ["kids mid-level", "Junior developing"], ["kids professional", "Junior performance"],
  ["adult amatuer", "Adult foundation"], ["adult mid-level", "Adult developing"], ["adult professional", "Adult performance"],
]
export const levelName = (v?: string) => LEVELS.find(([value]) => value === v)?.[1] || v || ""

/**
 * Link props for one tournament's workspace, optionally on a tab: <Link {...tournamentLink(id, "close")}>.
 * Kept in one place because this router version types the $tournamentId parameter as `never`;
 * the cast is safe (the route is /_admin/tournaments/$tournamentId).
 */
export const tournamentLink = (tournamentId: string, tab?: "overview" | "registrations" | "draw" | "live" | "close") =>
  ({ to: "/tournaments/$tournamentId", params: { tournamentId }, search: tab ? { tab } : {} }) as any
