import { useState } from "react"
import { ColumnDef } from "@tanstack/react-table"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { CheckCircle2, TicketCheck } from "lucide-react"
import { checkInTicket, getMatches } from "@/apis/endpoints"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { DataTable } from "@/components/table/data-table"
import { ErrorState, LoadingState, Panel } from "@/components/page/page"
import { PlayerName } from "@/features/players/profile/player-profile"

type Registration = {
  _id: string, token: string, tourCheck: boolean, createdAt?: string, manualNote?: string
  user: { _id: string, fullName?: string, username?: string, email?: string, picture?: string } | null
  tournament: { _id: string, name: string } | string | null
}
const tid = (r: Registration) => typeof r.tournament === "string" ? r.tournament : r.tournament?._id

/** Check a player in on the day with the last 6 characters of their ticket. */
function CheckIn({ tournamentId }: { tournamentId: string }) {
  const qc = useQueryClient()
  const [code, setCode] = useState("")
  const [msg, setMsg] = useState<{ ok: boolean, text: string } | null>(null)
  const run = useMutation({
    mutationFn: () => checkInTicket(code, tournamentId),
    onSuccess: r => { setMsg({ ok: true, text: r.message }); setCode(""); qc.invalidateQueries({ queryKey: ["match"] }); qc.invalidateQueries({ queryKey: ["tournament", tournamentId] }) },
    onError: (e: any) => setMsg({ ok: false, text: e?.response?.data?.message || "Couldn't check the ticket. Try again." }),
  })
  return (
    <Panel title="Check in" description="Type the last 6 characters of the player's ticket code (the part after ATP-).">
      <form className="flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); setMsg(null); run.mutate() }}>
        <Input value={code} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="e.g. 7KQ2XA" maxLength={12} className="max-w-[12rem] font-mono uppercase" aria-label="Ticket code" />
        <Button type="submit" disabled={code.trim().length < 4 || run.isPending}><TicketCheck className="mr-2 h-4 w-4" />{run.isPending ? "Checking…" : "Check in"}</Button>
      </form>
      {msg && <p role="status" className={`mt-2 text-sm ${msg.ok ? "text-[#4d7a00] dark:text-[#a6e22e]" : "text-red-600 dark:text-red-400"}`}>{msg.text}</p>}
    </Panel>
  )
}

const columns: ColumnDef<Registration>[] = [
  {
    id: "player", accessorFn: r => `${r.user?.fullName || ""} ${r.user?.username || ""} ${r.user?.email || ""} ${r.token}`,
    header: "Player",
    cell: ({ row }) => row.original.user ? <PlayerName id={row.original.user._id} name={row.original.user.fullName || row.original.user.username || "Player"} picture={row.original.user.picture} sub={row.original.user.email} /> : <span className="text-muted-foreground">Deleted account</span>,
  },
  { id: "ticket", header: "Ticket", cell: ({ row }) => <code className="text-xs">{row.original.token}</code> },
  {
    id: "checked", header: "On the day",
    cell: ({ row }) => row.original.tourCheck ? <span className="inline-flex items-center gap-1 text-sm text-[#4d7a00] dark:text-[#a6e22e]"><CheckCircle2 className="h-4 w-4" />Checked in</span> : <span className="text-sm text-muted-foreground">Not yet</span>,
  },
  // Registrations have no createdAt; the record's id carries the moment it was made.
  { id: "when", header: "Registered", cell: ({ row }) => <span className="text-sm text-muted-foreground">{new Date(parseInt(row.original._id.slice(0, 8), 16) * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}{row.original.manualNote ? " · added by admin" : ""}</span> },
]

/** Who paid to enter this tournament, and checking them in. Players who paid without getting a ticket are added from their profile. */
export function RegistrationsTab({ tournamentId }: { tournamentId: string }) {
  const q = useQuery({ queryKey: ["match"], queryFn: getMatches })
  const rows: Registration[] = (q.data || []).filter((r: Registration) => tid(r) === tournamentId)
  return (
    <div className="space-y-6">
      <CheckIn tournamentId={tournamentId} />
      <Panel title="Registered players" description="Paid entries. If someone paid but has no ticket, open their profile (click their name anywhere) and add it with their Paystack reference.">
        {q.isLoading ? <LoadingState /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : (
          <DataTable data={rows} columns={columns} search={{ placeholder: "Search player or ticket…" }} empty="No one has registered yet." pageSize={25} />
        )}
      </Panel>
    </div>
  )
}
