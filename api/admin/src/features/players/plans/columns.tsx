import { ColumnDef } from "@tanstack/react-table"
import { Link } from "@tanstack/react-router"
import { MessageCircle } from "lucide-react"
import type { PlanRow } from "@/apis/endpoints"
import { DataTableColumnHeader } from "@/components/table/tableHeader"
import { PlayerName } from "@/features/players/profile/player-profile"
import { PlanBadge, daysUntil, shortDate, titleCase, type PlanState } from "@/features/players/plan-state"

/** "until 3 Jan" / "ended 3 Jan" / "ends in 4 days", for a plan's state and end date. */
function endLine(state: PlanState, endDate: string | null) {
  if (!endDate) return null
  const d = daysUntil(endDate)!
  if (state === "active") return d <= 14 ? `ends in ${Math.max(d, 0)} day${d === 1 ? "" : "s"}` : `until ${shortDate(endDate)}`
  return `ended ${shortDate(endDate)}`
}

export const whatsapp = (phone?: string) => {
  const digits = String(phone || "").replace(/\D/g, "")
  return digits ? `https://wa.me/${digits.startsWith("0") ? `234${digits.slice(1)}` : digits}` : ""
}

export const columns: ColumnDef<PlanRow>[] = [
  {
    id: "player",
    accessorFn: r => `${r.player.name} ${r.player.email} ${r.membership.plan || ""} ${r.training.name || ""} ${r.coach?.name || ""}`,
    header: ({ column }) => <DataTableColumnHeader column={column} title="Player" />,
    cell: ({ row }) => <PlayerName id={row.original.player._id} name={row.original.player.name} picture={row.original.player.picture} sub={row.original.player.email} />,
    sortingFn: (a, b) => a.original.player.name.localeCompare(b.original.player.name),
  },
  {
    id: "membership",
    header: "Membership",
    cell: ({ row }) => {
      const m = row.original.membership
      if (!m.plan) return <span className="text-muted-foreground">—</span>
      return <div className="space-y-1">
        <div className="flex items-center gap-2"><span className="capitalize">{m.plan}</span><PlanBadge state={m.state} /></div>
        <p className="text-xs text-muted-foreground">{[endLine(m.state, m.endDate), m.state === "active" && m.autoRenew ? "auto-renews" : null].filter(Boolean).join(" · ")}</p>
      </div>
    },
  },
  {
    id: "training",
    header: "Training",
    cell: ({ row }) => {
      const t = row.original.training
      if (!t.plan) return <span className="text-muted-foreground">—</span>
      return <div className="space-y-1">
        <div className="flex items-center gap-2"><span>{titleCase(t.name)}</span><PlanBadge state={t.state} /></div>
        <p className="text-xs text-muted-foreground">{endLine(t.state, t.endDate)}</p>
      </div>
    },
  },
  {
    id: "coach",
    header: "Coach",
    cell: ({ row }) => {
      const { coach, training } = row.original
      if (coach?.status === "Assigned" && coach.name) return coach.name
      if (training.state === "active") return <Link to="/players/coach-assignments" className="text-sm font-medium text-amber-600 hover:underline dark:text-amber-400">Needs a coach</Link>
      return <span className="text-muted-foreground">—</span>
    },
  },
  {
    id: "contact",
    header: "",
    cell: ({ row }) => {
      const link = whatsapp(row.original.player.phone)
      return link ? <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground" title={`WhatsApp ${row.original.player.phone}`}><MessageCircle className="h-4 w-4" />WhatsApp</a> : null
    },
  },
]
