import { useState } from "react"
import { useNavigate } from "@tanstack/react-router"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { CalendarDays, Clock, MapPin, Tag, Wallet } from "lucide-react"
import { delTour, openTournamentRegistration, type TournamentSummary } from "@/apis/endpoints"
import { Button } from "@/components/ui/button"
import { Panel, StatCard } from "@/components/page/page"
import { levelName, naira, tournamentDate } from "../stage"

const errorText = (e: any) => e?.response?.data?.message || "Something went wrong. Try again."

/** The tournament at a glance: details, who can register, progress, and deleting it. */
export function OverviewTab({ t, go }: { t: TournamentSummary, go: (tab: string) => void }) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [msg, setMsg] = useState<{ ok: boolean, text: string } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<null | { force: boolean, text: string }>(null)
  const refresh = () => { qc.invalidateQueries({ queryKey: ["tournament", t._id] }); qc.invalidateQueries({ queryKey: ["tournaments"] }) }
  const open = useMutation({ mutationFn: () => openTournamentRegistration(t._id), onSuccess: r => { setMsg({ ok: true, text: r.message }); refresh() }, onError: e => setMsg({ ok: false, text: errorText(e) }) })
  const remove = useMutation({
    mutationFn: (force: boolean) => delTour(t._id, force),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["tournaments"] }); navigate({ to: "/tournaments" }) },
    onError: (e: any) => {
      // With registrations the server asks for an explicit second confirmation (or refuses before the date).
      if (e?.response?.status === 409 && e.response.data?.canForce) setConfirmDelete({ force: true, text: e.response.data.message })
      else { setConfirmDelete(null); setMsg({ ok: false, text: errorText(e) }) }
    },
  })
  const details: Array<[typeof CalendarDays, string]> = [
    [CalendarDays, tournamentDate(t.date)], [Clock, t.time || "Time not set"], [MapPin, t.location], [Tag, levelName(t.category)], [Wallet, `${naira(t.price)} entry`],
  ]
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Registered" value={t.registered} hint="Paid entries" />
        <StatCard label="Checked in" value={`${t.checkedIn}/${t.registered}`} />
        <StatCard label="Draw" value={t.draw ? `${t.draw.size} players` : "Not made"} hint={t.draw ? (t.draw.released ? "Released to players" : "Hidden from players") : "Make it under Draw & results"} />
        <StatCard label="Results in" value={`${t.results}/${t.matches}`} hint="Matches with a result" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Details">
          <ul className="space-y-2 text-sm">{details.map(([Icon, text]) => <li key={text} className="flex items-center gap-2"><Icon className="h-4 w-4 text-muted-foreground" />{text}</li>)}</ul>
          {t.image && <img src={t.image} alt="" className="mt-4 max-h-48 rounded-md border object-cover" />}
        </Panel>
        <Panel title="Who can register" description="Premium members get a head start (set under Membership perks); then registration opens to everyone.">
          {t.stage === "closed" ? <p className="text-sm text-muted-foreground">Closed. Registration is over.</p>
            : t.membersOnlyUntil ? (
              <div className="space-y-3 text-sm">
                <p>Premium members only until <b>{new Date(t.membersOnlyUntil).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</b>.</p>
                <Button size="sm" variant="outline" disabled={open.isPending} onClick={() => { if (window.confirm(`Open ${t.name} to everyone now? Premium members' head start ends.`)) open.mutate() }}>Open to everyone now</Button>
              </div>
            ) : <p className="text-sm">Open to everyone.</p>}
          {msg && <p role="status" className={`mt-3 text-sm ${msg.ok ? "text-[#4d7a00] dark:text-[#a6e22e]" : "text-red-600 dark:text-red-400"}`}>{msg.text}</p>}
        </Panel>
      </div>
      <Panel title="Next steps">
        <ol className="list-decimal space-y-1.5 pl-5 text-sm">
          <li><button className="underline underline-offset-2" onClick={() => go("registrations")}>Registrations</button>: check players in with their ticket on the day.</li>
          <li><button className="underline underline-offset-2" onClick={() => go("draw")}>Draw & results</button>: place players, release the draw, then record each result.</li>
          <li><button className="underline underline-offset-2" onClick={() => go("live")}>Live scores</button>: optional court-by-court scores for the website's score strip.</li>
          <li><button className="underline underline-offset-2" onClick={() => go("close")}>Close & champions</button>: once the final is in, close it and add the champion's and finalist's photos.</li>
        </ol>
      </Panel>
      <Panel title="Delete tournament" description="Removes it from the website. A tournament with paid entries can't be deleted before its date.">
        {!confirmDelete ? (
          <Button variant="outline" className="text-red-600" onClick={() => setConfirmDelete({ force: false, text: `Delete ${t.name}? This can't be undone.` })}>Delete tournament…</Button>
        ) : (
          <div className="space-y-3 rounded-md border border-red-500/40 bg-red-500/5 p-3 text-sm">
            <p>{confirmDelete.text}{confirmDelete.force && " Delete it and permanently remove all of them?"}</p>
            <div className="flex gap-2">
              <Button variant="destructive" size="sm" disabled={remove.isPending} onClick={() => remove.mutate(confirmDelete.force)}>{remove.isPending ? "Deleting…" : "Yes, delete"}</Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(null)}>Keep it</Button>
            </div>
          </div>
        )}
      </Panel>
    </div>
  )
}
