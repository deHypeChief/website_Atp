import { useEffect, useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Plus, Radio, Save, Trash2 } from "lucide-react"
import { getMatchCentreAdmin, saveMatchCentre } from "@/apis/endpoints"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { EmptyState, ErrorState, LoadingState, Panel } from "@/components/page/page"

type Player = { _id: string, fullName?: string, username?: string, email?: string }
type Court = { _id?: string, playerOne: string, playerTwo: string, court: string, status: "scheduled" | "live" | "finished", scoreOne: number[], scoreTwo: number[] }
type Draft = { stage: string, status: "upcoming" | "live" | "completed", published: boolean, matches: Court[] }

const empty = (): Draft => ({ stage: "Main draw", status: "upcoming", published: false, matches: [] })
const idOf = (p: Player | string | undefined) => typeof p === "string" ? p : p?._id || ""
const nameOf = (p: Player) => p.fullName || p.username || p.email || "ATP player"
const sets = (v: string) => v.split(/[ ,]+/).filter(Boolean).map(Number).filter(Number.isFinite).map(n => Math.max(0, Math.trunc(n)))
const select = "h-9 w-full rounded-md border bg-background px-2 text-sm"

/**
 * Live scores for the website's score strip and the players' Match Centre: courts with
 * the two players, set scores and whether each is scheduled, live or finished. Private
 * until "Show to players" is on.
 */
export function LiveScoresTab({ tournamentId }: { tournamentId: string }) {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ["match-centre-admin"], queryFn: getMatchCentreAdmin })
  const tournament = (q.data?.tournaments || []).find((t: any) => t._id === tournamentId)
  const players: Player[] = tournament?.registeredPlayers || []
  const saved = useMemo(() => (q.data?.draws || []).find((d: any) => idOf(d.tournament) === tournamentId), [q.data, tournamentId])
  const [draft, setDraft] = useState<Draft>(empty)
  const [msg, setMsg] = useState<{ ok: boolean, text: string } | null>(null)
  useEffect(() => {
    if (!saved) { setDraft(empty()); return }
    setDraft({
      stage: saved.stage || "Main draw", status: saved.status || "upcoming", published: !!saved.published,
      matches: (saved.matches || []).map((m: any) => ({ _id: m._id, playerOne: idOf(m.playerOne), playerTwo: idOf(m.playerTwo), court: m.court || "C1", status: m.status || "scheduled", scoreOne: m.scoreOne || [], scoreTwo: m.scoreTwo || [] })),
    })
  }, [saved])
  const save = useMutation({
    mutationFn: () => saveMatchCentre({ tournamentId, payload: draft }),
    onSuccess: r => { setMsg({ ok: true, text: draft.published ? "Saved. Players see it within 15 seconds." : r.message || "Saved as a private draft." }); qc.invalidateQueries({ queryKey: ["match-centre-admin"] }); qc.invalidateQueries({ queryKey: ["tournament", tournamentId] }) },
    onError: (e: any) => setMsg({ ok: false, text: e?.response?.data?.message || "Not saved. Check the courts and try again." }),
  })
  const update = (i: number, patch: Partial<Court>) => setDraft(d => ({ ...d, matches: d.matches.map((m, j) => j === i ? { ...m, ...patch } : m) }))
  const add = () => {
    const used = new Set(draft.matches.flatMap(m => [m.playerOne, m.playerTwo]))
    const free = players.filter(p => !used.has(p._id)); const pair = free.length >= 2 ? free : players
    setDraft(d => ({ ...d, matches: [...d.matches, { playerOne: pair[0]._id, playerTwo: pair[1]._id, court: `C${d.matches.length + 1}`, status: "scheduled", scoreOne: [], scoreTwo: [] }] }))
  }
  const pairAll = () => {
    const courts: Court[] = []
    for (let i = 0; i + 1 < players.length; i += 2) courts.push({ playerOne: players[i]._id, playerTwo: players[i + 1]._id, court: `C${courts.length + 1}`, status: "scheduled", scoreOne: [], scoreTwo: [] })
    setDraft(d => ({ ...d, matches: courts }))
  }

  if (q.isLoading) return <LoadingState />
  if (q.isError) return <ErrorState error={q.error} retry={() => q.refetch()} />
  return (
    <div className="space-y-6">
      <Panel title="Live scores" description="Optional: court-by-court scores for the score strip on the website and the players' Match Centre. Final results still go in Draw & results."
        actions={<span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${draft.published ? "bg-[#9be229]/20 text-[#3d6600] dark:text-[#a6e22e]" : "bg-muted text-muted-foreground"}`}><Radio className="h-3 w-3" />{draft.published ? "Shown to players" : "Private draft"}</span>}>
        <div className="grid gap-3 md:grid-cols-[1fr_12rem_auto]">
          <label className="grid gap-1.5 text-sm">Stage<Input value={draft.stage} onChange={e => setDraft({ ...draft, stage: e.target.value })} placeholder="Quarter-finals" /></label>
          <label className="grid gap-1.5 text-sm">Tournament status
            <select className={select} value={draft.status} onChange={e => setDraft({ ...draft, status: e.target.value as Draft["status"] })}>
              <option value="upcoming">Upcoming</option><option value="live">Live</option><option value="completed">Completed</option>
            </select></label>
          <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={draft.published} onChange={e => setDraft({ ...draft, published: e.target.checked })} />Show to players</label>
        </div>
      </Panel>
      <Panel title={`Courts (${draft.matches.length})`} description={`${players.length} registered players · ${draft.matches.filter(m => m.status === "live").length} live now`}
        actions={<><Button size="sm" variant="outline" disabled={players.length < 2} onClick={pairAll}>Pair everyone</Button><Button size="sm" variant="outline" disabled={players.length < 2} onClick={add}><Plus className="mr-1 h-4 w-4" />Add court</Button></>}>
        {!draft.matches.length ? <EmptyState title="No courts yet." text={players.length < 2 ? "Courts need at least two registered players." : "Add a court, or pair everyone in registration order."} /> : (
          <ul className="space-y-3">
            {draft.matches.map((m, i) => (
              <li key={m._id || i} className={`grid gap-3 rounded-md border p-3 md:grid-cols-[5rem_1fr_1fr_9rem_auto] md:items-end ${m.status === "live" ? "border-[#9be229]/60" : ""}`}>
                <label className="grid gap-1 text-xs text-muted-foreground">Court<Input value={m.court} onChange={e => update(i, { court: e.target.value })} /></label>
                {(["playerOne", "playerTwo"] as const).map((k, n) => (
                  <div key={k} className="grid gap-1">
                    <label className="grid gap-1 text-xs text-muted-foreground">Player {n + 1}
                      <select className={select} value={m[k]} onChange={e => update(i, { [k]: e.target.value })}>{players.map(p => <option key={p._id} value={p._id}>{nameOf(p)}</option>)}</select></label>
                    <Input inputMode="numeric" aria-label={`Player ${n + 1} sets`} placeholder="Sets, e.g. 6 4" value={(n ? m.scoreTwo : m.scoreOne).join(" ")} onChange={e => update(i, n ? { scoreTwo: sets(e.target.value) } : { scoreOne: sets(e.target.value) })} />
                  </div>
                ))}
                <label className="grid gap-1 text-xs text-muted-foreground">Status
                  <select className={select} value={m.status} onChange={e => update(i, { status: e.target.value as Court["status"] })}><option value="scheduled">Scheduled</option><option value="live">Live</option><option value="finished">Finished</option></select></label>
                <Button variant="ghost" size="icon" aria-label={`Remove court ${m.court}`} onClick={() => setDraft(d => ({ ...d, matches: d.matches.filter((_, j) => j !== i) }))}><Trash2 className="h-4 w-4" /></Button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
          {msg && <p role="status" className={`text-sm ${msg.ok ? "text-[#4d7a00] dark:text-[#a6e22e]" : "text-red-600 dark:text-red-400"}`}>{msg.text}</p>}
          <Button onClick={() => { setMsg(null); save.mutate() }} disabled={save.isPending}><Save className="mr-2 h-4 w-4" />{save.isPending ? "Saving…" : draft.published ? "Save and show to players" : "Save draft"}</Button>
        </div>
      </Panel>
    </div>
  )
}
