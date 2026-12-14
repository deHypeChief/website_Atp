import { ColumnDef } from "@tanstack/react-table"
import { DataTableColumnHeader } from "@/components/table/tableHeader"
import { PlayerName } from "@/features/players/profile/player-profile"
import { PlanBadge, titleCase, type PlanState } from "@/features/players/plan-state"

/** A row from /admin/getUsers. */
export type PlayerRow = {
  _id: string
  fullName: string
  username: string
  email: string
  phoneNumber: string
  picture: string
  level: string
  membership: string
  membershipState?: PlanState
  trainingPlan?: string
  trainingState?: PlanState
  tournamentsEntered?: number
}

export const columns: ColumnDef<PlayerRow>[] = [
  {
    id: "player",
    accessorFn: p => `${p.fullName || ""} ${p.username || ""} ${p.email || ""}`,
    header: ({ column }) => <DataTableColumnHeader column={column} title="Player" />,
    cell: ({ row }) => <PlayerName id={row.original._id} name={row.original.fullName || row.original.username || "Player"} picture={row.original.picture} sub={row.original.email} />,
    sortingFn: (a, b) => (a.original.fullName || "").localeCompare(b.original.fullName || ""),
  },
  {
    accessorKey: "phoneNumber",
    header: "Phone",
    cell: ({ row }) => row.original.phoneNumber || <span className="text-muted-foreground">—</span>,
  },
  {
    accessorKey: "membership",
    header: "Membership",
    cell: ({ row }) => {
      const p = row.original
      return p.membershipState && p.membershipState !== "none"
        ? <div className="flex items-center gap-2"><span className="capitalize">{p.membership || "—"}</span><PlanBadge state={p.membershipState} /></div>
        : <span className="text-muted-foreground">—</span>
    },
  },
  {
    accessorKey: "trainingPlan",
    header: "Training",
    cell: ({ row }) => {
      const p = row.original
      return p.trainingState && p.trainingState !== "none"
        ? <div className="flex items-center gap-2"><span>{titleCase(p.trainingPlan)}</span><PlanBadge state={p.trainingState} /></div>
        : <span className="text-muted-foreground">—</span>
    },
  },
  {
    accessorKey: "tournamentsEntered",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Tournaments" />,
    cell: ({ row }) => <span className={row.original.tournamentsEntered ? "font-medium" : "text-muted-foreground"}>{row.original.tournamentsEntered || 0}</span>,
  },
]
