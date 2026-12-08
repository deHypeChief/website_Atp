import { ColumnDef } from "@tanstack/react-table"
import { DataTableColumnHeader } from "../components/tableHeader"
import { Checkbox } from "@/components/ui/checkbox"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { UserDetails } from "./userDetails"

export type Users = {
  _id: string
  email: string
  username: string
  level: string
  phoneNumber: string
  membership: string
  membershipState?: "active" | "grace" | "expired" | "unpaid" | "none"
  trainingPlan?: string
  trainingState?: "active" | "grace" | "expired" | "unpaid" | "none"
  tournamentsEntered?: number
  fullName: string
  picture: string
}

const plain = (s?: string) => s ? s.charAt(0).toUpperCase() + s.slice(1).replace(/-/g, " ") : ""

export const columns: ColumnDef<Users>[] = [
  {
    id: "select",
    header: ({ table }) => (
      <Checkbox
        checked={
          table.getIsAllPageRowsSelected() ||
          (table.getIsSomePageRowsSelected() && "indeterminate")
        }
        onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
        aria-label="Select all"
      />
    ),
    cell: ({ row }) => (
      <Checkbox
        checked={row.getIsSelected()}
        onCheckedChange={(value) => row.toggleSelected(!!value)}
        aria-label="Select row"
      />
    ),
    enableSorting: false,
    enableHiding: false,
  },
  {
    accessorKey: "email",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Email" />
    ),
  },
  {
    accessorKey: "username",
    header: "Username",
  },
  {
    accessorKey: "level",
    header: "Level",
  },
  {
    accessorKey: "phoneNumber",
    header: "Phone Number",
  },
  {
    accessorKey: "membership",
    header: "Membership",
    cell: ({ row }) => {
      const u = row.original
      if (u.membership) return <span className="capitalize">{u.membership}{u.membershipState === "grace" ? " (grace)" : ""}</span>
      return <span className="text-muted-foreground">{u.membershipState === "expired" ? "Expired" : "--"}</span>
    }
  },
  {
    accessorKey: "trainingPlan",
    header: "Training",
    cell: ({ row }) => {
      const u = row.original
      if (u.trainingPlan) return <span>{plain(u.trainingPlan)}</span>
      return <span className="text-muted-foreground">{u.trainingState === "expired" ? "Expired" : "--"}</span>
    }
  },
  {
    accessorKey: "tournamentsEntered",
    header: "Tournaments",
    cell: ({ row }) => <span className={row.original.tournamentsEntered ? "font-semibold" : "text-muted-foreground"}>{row.original.tournamentsEntered || 0}</span>
  },
  {
    id: "actions",
    cell: ({ row }) => {
      const user = row.original

      return (
        <div className="dropRight float-right">
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="default">
                View details
              </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[92vh] overflow-y-auto p-0 sm:max-w-[620px]">
              <DialogHeader className="relative bg-[#0b3353] px-7 pb-7 pt-8 text-left text-white">
                <div className="absolute inset-x-0 top-0 h-1.5 bg-[#8bd000]" />
                <div className="flex items-center gap-5">
                  <div className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-full border-4 border-white/15 bg-[#7895ad] text-3xl font-black uppercase shadow-lg">
                    {user.picture ? <img src={user.picture} alt={`${user.fullName || user.username} profile`} className="h-full w-full object-cover" /> : (user.fullName || user.username || "A").charAt(0)}
                  </div>
                  <div className="min-w-0 pr-6">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#8bd000] px-2.5 py-1 text-[10px] font-black uppercase tracking-[.14em] text-[#0b3353]">ATP player</span>
                      <span className="rounded-full border border-white/25 px-2.5 py-1 text-[10px] font-bold capitalize tracking-wide">{user.membership ? `${user.membership} member` : "No membership"}</span>
                    </div>
                    <DialogTitle className="truncate text-2xl font-bold text-white">{user.fullName || user.username}</DialogTitle>
                    <DialogDescription className="mt-1 text-sm text-white/65">Sign-ups, plans and payments</DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <UserDetails user={user} />
            </DialogContent>
          </Dialog>
        </div>
      )
    },
  },
]
