import { useEffect, useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { getDrawAdmin, getMatchTournaments, releaseDraw, saveDraw } from "@/apis/endpoints"
import { importDraw, readPdf, type DrawImport, type TextItem } from "@/lib/drawImport"
import { PasteResults } from "./pasteResults"
import { CloseTournament } from "./closeTournament"
import { Button } from "@/components/ui/button"

const SITE = (import.meta.env.VITE_SITE_URL as string | undefined) || "https://atpinternational.org"
const LEVEL: Record<string, string> = { "adult professional": "Adult performance", "adult mid-level": "Adult developing", "adult amatuer": "Adult foundation", "kids professional": "Junior performance", "kids mid-level": "Junior developing", "kids amatuer": "Junior foundation" }
const firstRound = (size: number) => size === 8 ? "Quarter-finals" : size === 16 ? "Round of 16" : "Round 1"

// The organisers' draw: line 1 plays line 2, 3 plays 4 ... An empty line is a bye.
// Players see nothing until it's released; then each can reveal who they're drawn against.
// Inside a tournament's workspace `tournamentId` is given and the tournament picker is hidden.
export function DrawSheet({ tournamentId }: { tournamentId?: string } = {}) {
  const qc = useQueryClient()
  const tours = useQuery({ queryKey: ["matchTournaments"], queryFn: getMatchTournaments, enabled: !tournamentId })
  const [picked, setTid] = useState("")
  const tid = tournamentId || picked
  useEffect(() => { if (!tournamentId && !picked && tours.data?.tournaments.length) setTid(tours.data.tournaments[0].id) }, [tours.data, picked, tournamentId])
  const sheet = useQuery({ queryKey: ["drawAdmin", tid], queryFn: () => getDrawAdmin(tid), enabled: !!tid })
  const [size, setSize] = useState(16)
  const [slots, setSlots] = useState<Array<string | null>>(Array(16).fill(null))
  const [dirty, setDirty] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean, text: string } | null>(null)
  const [confirmRelease, setConfirmRelease] = useState(false)
  // The organisers' PDF, read here only to fill in the lines. It isn't uploaded or shown to players.
  const [pdf, setPdf] = useState<{ name: string, items: TextItem[], result: DrawImport } | null>(null)
  const [reading, setReading] = useState(false)
  useEffect(() => { setPdf(null); setMsg(null) }, [tid])

  useEffect(() => {
    if (!sheet.data) return
    const d = sheet.data.draw
    setSize(d?.size || 16)
    setSlots(d ? [...d.slots] : Array(16).fill(null))
    setDirty(false); setConfirmRelease(false)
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

  const applyImport = (name: string, items: TextItem[], twoSided?: boolean) => {
    const result = importDraw(items, sheet.data?.entrants || [], { twoSided })
    setPdf({ name, items, result })
    if (result.lines.some(Boolean)) {
      if (!released) setSize(result.size)
      const n = released ? size : result.size
      setSlots([...result.lines.slice(0, n), ...Array(Math.max(0, n - result.lines.length)).fill(null)])
      setDirty(true)
    }
    setMsg(null)
  }
  const readFile = async (file: File) => {
    setReading(true); setMsg(null)
    try {
      if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) throw new Error("Choose the draw as a PDF file.")
      applyImport(file.name, await readPdf(file))
    } catch (e) {
      setPdf(null)
      setMsg({ ok: false, text: e instanceof Error && e.message.startsWith("Choose") ? e.message : "Couldn't read that PDF. Check it opens on your computer, or fill in the lines by hand." })
    } finally { setReading(false) }
  }
  const imp = pdf?.result
  const found = imp ? imp.lines.filter(Boolean).length : 0
  // A name from the PDF that isn't registered leaves a hole; releasing then would hand their opponent a bye.
  const holes = [...(imp?.unregistered || []), ...(imp?.ambiguous || [])].filter(u => u.line <= size && !slots[u.line - 1]).sort((a, b) => a.line - b.line)

  // Picking a player who's already on another line swaps the two.
  const setLine = (i: number, v: string) => {
    const next = [...slots]
    const from = v ? next.findIndex((s, k) => s === v && k !== i) : -1
    if (from >= 0) next[from] = next[i]
    next[i] = v || null
    setSlots(next); setDirty(true)
    setMsg(from >= 0 ? { ok: true, text: `Swapped lines ${i + 1} and ${from + 1}. Save the draw to keep it.` } : null)
  }
  const saved = sheet.data?.draw?.slots || []
  const changedLine = (i: number) => !!sheet.data?.draw && (saved[i] || null) !== (slots[i] || null)
  const resize = (n: number) => { setSize(n); setSlots(prev => [...prev.slice(0, n), ...Array(Math.max(0, n - prev.length)).fill(null)]); setDirty(true) }

  if (!tournamentId && !tours.data?.tournaments.length) return null
  return (
    <section className="rounded-lg border bg-card p-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h2 className="text-base font-bold">Tournament draw</h2>
          <p className="text-xs text-muted-foreground">Place each paid player on a line. Line 1 plays line 2, 3 plays 4, and so on; an empty line is a bye. Pick a player who is already on another line to swap the two.</p>
        </div>
        {!tournamentId && <select aria-label="Tournament" className="rounded-md border bg-background px-2 py-1.5 text-sm" value={tid} onChange={e => setTid(e.target.value)}>
          {tours.data?.tournaments.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>}
        <select aria-label="Draw size" className="rounded-md border bg-background px-2 py-1.5 text-sm" value={size} onChange={e => resize(Number(e.target.value))} disabled={released}>
          {[8, 16, 32].map(n => <option key={n} value={n}>{n}-player draw</option>)}
        </select>
        <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${released ? "bg-[#8bd000]/15 text-[#4d7a00] dark:text-[#a6e22e]" : "bg-muted text-muted-foreground"}`}>{released ? "Released to players" : "Hidden from players"}</span>
      </div>

      {sheet.isLoading ? <p className="mt-4 text-sm text-muted-foreground">Loading the draw…</p> : <>
        <div className="mt-4 rounded-lg border border-dashed p-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="mr-auto min-w-0">
              <p className="text-sm font-semibold">Import from your draw PDF</p>
              <p className="text-xs text-muted-foreground">The names are read from the PDF and placed on the lines below, in the PDF's order. Players never see the PDF: they see the site's own draw page.</p>
            </div>
            <label className={`cursor-pointer rounded-md border bg-background px-3 py-1.5 text-xs font-bold ${reading ? "pointer-events-none opacity-50" : ""}`}>
              {reading ? "Reading…" : pdf ? "Import another PDF" : "Import PDF"}
              <input type="file" accept="application/pdf,.pdf" className="sr-only" disabled={reading || !tid} onChange={e => { const f = e.target.files?.[0]; if (f) readFile(f); e.target.value = "" }} />
            </label>
          </div>
          {imp && pdf && (
            <div className="mt-3 space-y-1.5 border-t pt-3 text-xs">
              {found === 0
                ? <p className="text-red-600 dark:text-red-400">No registered player's name was found in <b>{pdf.name}</b>. If it's a scanned picture there's no text to read, so fill in the lines by hand.</p>
                : <p><b>{pdf.name}</b>: {found} registered player{found === 1 ? "" : "s"} placed on a {imp.size}-line draw.{released && imp.size !== size ? ` The draw is already released as ${size} lines, so only the first ${size} were used.` : ""}</p>}
              {imp.unregistered.map(u => (
                <p key={u.line} className="rounded-md bg-red-500/10 px-2 py-1.5 text-red-700 dark:text-red-300">Line {u.line} says <b>“{u.text}”</b>, but no one by that name has paid for this tournament, so the line is empty for now. Register them first (Users → View details), then import the PDF again.</p>
              ))}
              {imp.ambiguous.map(a => (
                <p key={a.line} className="rounded-md bg-amber-500/10 px-2 py-1.5 text-amber-800 dark:text-amber-300">Line {a.line} says <b>“{a.text}”</b>, which could be {a.options.join(" or ")}. Pick the right one on line {a.line}.</p>
              ))}
              {imp.matchedAs.length > 0 && (
                <details className="rounded-md bg-muted/40 px-2 py-1.5" open>
                  <summary className="cursor-pointer font-semibold">How the PDF's names were matched ({imp.matchedAs.length})</summary>
                  <ul className="mt-1.5 gap-x-6 sm:columns-2 [&>li]:break-inside-avoid">
                    {imp.matchedAs.map(m => <li key={m.line}><span className="font-mono text-muted-foreground">{m.line}.</span> “{m.text}” → <b>{m.name}</b></li>)}
                  </ul>
                </details>
              )}
              {imp.byes.length > 0 && <p className="text-muted-foreground">Bye on line{imp.byes.length > 1 ? "s" : ""} {imp.byes.join(", ")}.</p>}
              {imp.missing.length > 0 && found > 0 && <p className="text-amber-700 dark:text-amber-400">Paid but not in the PDF: {imp.missing.map(e => e.name).join(", ")}.</p>}
              {imp.tooMany && <p className="text-amber-700 dark:text-amber-400">The PDF has more than 32 names; only the first 32 were used.</p>}
              <label className="flex items-center gap-2 text-muted-foreground">
                <input type="checkbox" checked={imp.twoSided} onChange={e => applyImport(pdf.name, pdf.items, e.target.checked)} />
                The draw is printed in two halves facing each other (left half first, then right half)
              </label>
              {found > 0 && <p className="font-semibold">Check each match-up below against the PDF, then click Save draw.</p>}
            </div>
          )}
        </div>

        <p className="mt-4 text-xs text-muted-foreground">These lines decide who each player sees when they reveal their opponent, and what the public draw page shows. You can change any line by hand.</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: size / 2 }, (_, m) => (
            <div key={m} className="rounded-lg border bg-muted/25 p-2.5">
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[.1em] text-muted-foreground">{firstRound(size)} · Match {m + 1}</p>
              {[2 * m, 2 * m + 1].map((line, k) => (
                <div key={line}>
                  {k === 1 && <p className="my-0.5 text-center text-[10px] font-bold text-muted-foreground">vs</p>}
                  <label className="flex items-center gap-2 text-xs">
                    <span className="w-6 shrink-0 text-right font-mono text-muted-foreground">{line + 1}</span>
                    <select aria-label={`Line ${line + 1}`} className={`min-w-0 flex-1 rounded-md border bg-background px-1.5 py-1 text-xs ${changedLine(line) ? "border-amber-500 ring-1 ring-amber-500/40" : ""}`} value={slots[line] || ""} onChange={e => setLine(line, e.target.value)}>
                      <option value="">Empty (bye)</option>
                      {(sheet.data?.entrants || []).map(e => { const at = slots.indexOf(e._id); return <option key={e._id} value={e._id}>{e.name}{e.level ? ` · ${LEVEL[e.level] || e.level}` : ""}{at >= 0 && at !== line ? ` (line ${at + 1}, swap)` : ""}</option> })}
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
              ? <Button size="sm" variant="outline" onClick={() => setConfirmRelease(true)} disabled={dirty || !sheet.data?.draw || holes.length > 0}>Release to players…</Button>
              : <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#8bd000]/50 bg-[#8bd000]/10 px-3 py-2 text-xs">
                  <span>Every registered player for this tournament ({sheet.data?.entrants.length || 0}) gets a notification on their dashboard that the draw has been posted, and placed players can reveal their opponent. The {firstRound(size)} matches are added to the table below.</span>
                  <Button size="sm" onClick={() => release.mutate(true)} disabled={release.isPending}>{release.isPending ? "Releasing…" : "Yes, release"}</Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirmRelease(false)}>Not yet</Button>
                </div>)
            : <>
                <Button size="sm" variant="outline" onClick={() => window.open(`${SITE}/draw/${tid}`, "_blank", "noopener")}>Open public draw</Button>
                <Button size="sm" variant="ghost" onClick={() => release.mutate(false)} disabled={release.isPending}>Hide from players</Button>
              </>}
          {dirty && <span className="text-xs text-amber-600 dark:text-amber-400">Unsaved changes</span>}
          {holes.length > 0 && <span className="text-xs text-red-600 dark:text-red-400">Can't release yet: line {holes.map(h => h.line).join(", ")} still needs {holes.length > 1 ? "a player" : <>“{holes[0].text}”</>}. Register them and import again, or pick the player on the line by hand.</span>}
        </div>
        {released && <p className="mt-2 text-xs text-muted-foreground">Changes you save show straight away, and players whose first-round match changes are notified and can reveal their new opponent. Matches that already have a result are never changed. Changed lines are outlined until you save. {sheet.data?.draw?.revealed || 0} player(s) have revealed their opponent.</p>}
        {msg && <p className={`mt-2 text-xs ${msg.ok ? "text-[#4d7a00] dark:text-[#a6e22e]" : "text-red-600 dark:text-red-400"}`}>{msg.text}</p>}
        {sheet.data?.draw && <PasteResults tournamentId={tid} />}
        {sheet.data?.draw?.released && !tournamentId && <CloseTournament tournamentId={tid} data={sheet.data} />}
      </>}
    </section>
  )
}
