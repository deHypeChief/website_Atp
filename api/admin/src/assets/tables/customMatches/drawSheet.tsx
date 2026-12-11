import { useEffect, useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { getDrawAdmin, getMatchTournaments, releaseDraw, removeDrawFile, saveDraw, uploadDrawFile } from "@/apis/endpoints"
import { Button } from "@/components/ui/button"

const SITE = (import.meta.env.VITE_SITE_URL as string | undefined) || "https://atpinternational.org"
const LEVEL: Record<string, string> = { "adult professional": "Adult performance", "adult mid-level": "Adult developing", "adult amatuer": "Adult foundation", "kids professional": "Junior performance", "kids mid-level": "Junior developing", "kids amatuer": "Junior foundation" }
const firstRound = (size: number) => size === 8 ? "Quarter-finals" : size === 16 ? "Round of 16" : "Round 1"

// The organisers' draw: line 1 plays line 2, 3 plays 4 ... An empty line is a bye.
// Players see nothing until it's released; then each can reveal who they're drawn against.
export function DrawSheet() {
  const qc = useQueryClient()
  const tours = useQuery({ queryKey: ["matchTournaments"], queryFn: getMatchTournaments })
  const [tid, setTid] = useState("")
  useEffect(() => { if (!tid && tours.data?.tournaments.length) setTid(tours.data.tournaments[0].id) }, [tours.data, tid])
  const sheet = useQuery({ queryKey: ["drawAdmin", tid], queryFn: () => getDrawAdmin(tid), enabled: !!tid })
  const [size, setSize] = useState(16)
  const [slots, setSlots] = useState<Array<string | null>>(Array(16).fill(null))
  const [dirty, setDirty] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean, text: string } | null>(null)
  const [confirmRelease, setConfirmRelease] = useState(false)

  useEffect(() => {
    if (!sheet.data) return
    const d = sheet.data.draw
    setSize(d?.size || 16)
    setSlots(d ? [...d.slots] : Array(16).fill(null))
    setDirty(false); setMsg(null); setConfirmRelease(false)
  }, [sheet.data])

  const byId = useMemo(() => new Map((sheet.data?.entrants || []).map(e => [e._id, e])), [sheet.data])
  const placed = new Set(slots.filter(Boolean) as string[])
  const unplaced = (sheet.data?.entrants || []).filter(e => !placed.has(e._id))
  const released = !!sheet.data?.draw?.released
  const err = (e: unknown) => (e as { response?: { data?: { message?: string } } })?.response?.data?.message || "Something went wrong. Try again."

  const save = useMutation({
    mutationFn: () => saveDraw(tid, size, slots),
    onSuccess: r => { setMsg({ ok: true, text: r.message }); setDirty(false); qc.invalidateQueries({ queryKey: ["drawAdmin", tid] }); qc.invalidateQueries({ queryKey: ["customMatches"] }) },
    onError: e => setMsg({ ok: false, text: err(e) }),
  })
  const release = useMutation({
    mutationFn: (on: boolean) => releaseDraw(tid, on),
    onSuccess: r => { setMsg({ ok: true, text: r.message }); setConfirmRelease(false); qc.invalidateQueries({ queryKey: ["drawAdmin", tid] }); qc.invalidateQueries({ queryKey: ["customMatches"] }) },
    onError: e => setMsg({ ok: false, text: err(e) }),
  })

  const upload = useMutation({
    mutationFn: (file: File) => uploadDrawFile(tid, file),
    onSuccess: r => { setMsg({ ok: true, text: r.message }); qc.invalidateQueries({ queryKey: ["drawAdmin", tid] }) },
    onError: e => setMsg({ ok: false, text: err(e) }),
  })
  const unload = useMutation({
    mutationFn: () => removeDrawFile(tid),
    onSuccess: r => { setMsg({ ok: true, text: r.message }); qc.invalidateQueries({ queryKey: ["drawAdmin", tid] }) },
    onError: e => setMsg({ ok: false, text: err(e) }),
  })
  const file = sheet.data?.draw?.file

  const setLine = (i: number, v: string) => { const next = [...slots]; next[i] = v || null; setSlots(next); setDirty(true); setMsg(null) }
  const resize = (n: number) => { setSize(n); setSlots(prev => [...prev.slice(0, n), ...Array(Math.max(0, n - prev.length)).fill(null)]); setDirty(true) }

  if (!tours.data?.tournaments.length) return null
  return (
    <section className="mb-6 rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h2 className="text-base font-bold">Tournament draw</h2>
          <p className="text-xs text-muted-foreground">Place each paid player on a line. Line 1 plays line 2, 3 plays 4, and so on; an empty line is a bye.</p>
        </div>
        <select aria-label="Tournament" className="rounded-md border bg-background px-2 py-1.5 text-sm" value={tid} onChange={e => setTid(e.target.value)}>
          {tours.data.tournaments.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <select aria-label="Draw size" className="rounded-md border bg-background px-2 py-1.5 text-sm" value={size} onChange={e => resize(Number(e.target.value))} disabled={released}>
          {[8, 16, 32].map(n => <option key={n} value={n}>{n}-player draw</option>)}
        </select>
        <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${released ? "bg-[#8bd000]/15 text-[#4d7a00] dark:text-[#a6e22e]" : "bg-muted text-muted-foreground"}`}>{released ? "Released to players" : "Hidden from players"}</span>
      </div>

      {sheet.isLoading ? <p className="mt-4 text-sm text-muted-foreground">Loading the draw…</p> : <>
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-dashed p-3">
          <div className="mr-auto min-w-0">
            <p className="text-sm font-semibold">Draw file (PDF)</p>
            <p className="text-xs text-muted-foreground">{file ? <>Showing <b>{file.name}</b> as the full draw on the public draw page.</> : "Upload your draw as a PDF. Players see it when they tap View full draw. Without a file they see the bracket built from the lines below."}</p>
          </div>
          <label className={`cursor-pointer rounded-md border bg-background px-3 py-1.5 text-xs font-bold ${upload.isPending ? "opacity-50" : ""}`}>
            {upload.isPending ? "Uploading…" : file ? "Replace file" : "Upload PDF"}
            <input type="file" accept="application/pdf,image/png,image/jpeg,image/webp" className="sr-only" disabled={upload.isPending || !tid} onChange={e => { const f = e.target.files?.[0]; if (f) upload.mutate(f); e.target.value = "" }} />
          </label>
          {file && released && <Button size="sm" variant="outline" onClick={() => window.open(`${SITE}/draw/${tid}`, "_blank", "noopener")}>View</Button>}
          {file && <Button size="sm" variant="ghost" onClick={() => unload.mutate()} disabled={unload.isPending}>Remove</Button>}
        </div>

        <p className="mt-4 text-xs text-muted-foreground">The lines decide who each player sees when they reveal their opponent, so they must match the PDF.</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: size / 2 }, (_, m) => (
            <div key={m} className="rounded-lg border bg-muted/25 p-2.5">
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[.1em] text-muted-foreground">{firstRound(size)} · Match {m + 1}</p>
              {[2 * m, 2 * m + 1].map((line, k) => (
                <div key={line}>
                  {k === 1 && <p className="my-0.5 text-center text-[10px] font-bold text-muted-foreground">vs</p>}
                  <label className="flex items-center gap-2 text-xs">
                    <span className="w-6 shrink-0 text-right font-mono text-muted-foreground">{line + 1}</span>
                    <select aria-label={`Line ${line + 1}`} className="min-w-0 flex-1 rounded-md border bg-background px-1.5 py-1 text-xs" value={slots[line] || ""} onChange={e => setLine(line, e.target.value)}>
                      <option value="">Empty (bye)</option>
                      {(sheet.data?.entrants || []).map(e => <option key={e._id} value={e._id} disabled={placed.has(e._id) && slots[line] !== e._id}>{e.name}{e.level ? ` · ${LEVEL[e.level] || e.level}` : ""}</option>)}
                    </select>
                  </label>
                </div>
              ))}
            </div>
          ))}
        </div>

        <p className="mt-3 text-xs text-muted-foreground">
          {placed.size} of {sheet.data?.entrants.length || 0} registered players placed.
          {unplaced.length > 0 && <> Not placed yet: {unplaced.map(e => e.name).join(", ")}.</>}
          {slots.some((s, i) => s && !byId.has(s) && i >= 0) && " Some lines hold a player who is no longer registered."}
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => save.mutate()} disabled={!tid || save.isPending || !dirty}>{save.isPending ? "Saving…" : dirty ? "Save draw" : "Saved"}</Button>
          {!released
            ? (!confirmRelease
              ? <Button size="sm" variant="outline" onClick={() => setConfirmRelease(true)} disabled={dirty || !sheet.data?.draw}>Release to players…</Button>
              : <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#8bd000]/50 bg-[#8bd000]/10 px-3 py-2 text-xs">
                  <span>Every placed player gets “The draw is out” and can reveal their opponent. The {firstRound(size)} matches are added to the table below.</span>
                  <Button size="sm" onClick={() => release.mutate(true)} disabled={release.isPending}>{release.isPending ? "Releasing…" : "Yes, release"}</Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirmRelease(false)}>Not yet</Button>
                </div>)
            : <>
                <Button size="sm" variant="outline" onClick={() => window.open(`${SITE}/draw/${tid}`, "_blank", "noopener")}>Open public draw</Button>
                <Button size="sm" variant="ghost" onClick={() => release.mutate(false)} disabled={release.isPending}>Hide from players</Button>
              </>}
          {dirty && <span className="text-xs text-amber-600 dark:text-amber-400">Unsaved changes</span>}
        </div>
        {released && <p className="mt-2 text-xs text-muted-foreground">Changes you save now show straight away. Matches that already have a result are never changed. {sheet.data?.draw?.revealed || 0} player(s) have revealed their opponent.</p>}
        {msg && <p className={`mt-2 text-xs ${msg.ok ? "text-[#4d7a00] dark:text-[#a6e22e]" : "text-red-600 dark:text-red-400"}`}>{msg.text}</p>}
      </>}
    </section>
  )
}
