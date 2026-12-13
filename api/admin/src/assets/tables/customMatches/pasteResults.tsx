import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { previewResults, saveResults, type ResultPreview } from "@/apis/endpoints"
import { Button } from "@/components/ui/button"

const errorText = (e: unknown) => (e as { response?: { data?: { message?: string } } })?.response?.data?.message || "Something went wrong. Try again."

/**
 * Paste the scores exactly as they're posted in the WhatsApp group. Each pair of lines is one match;
 * names are matched to the draw, the winner is worked out from the sets, and nothing is saved until
 * the admin has checked the preview.
 */
export function PasteResults({ tournamentId }: { tournamentId: string }) {
  const qc = useQueryClient()
  const [text, setText] = useState("")
  const [round, setRound] = useState<string>("")
  const [preview, setPreview] = useState<ResultPreview | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean, text: string } | null>(null)
  // Walkovers the admin swapped in the preview (W/O written beside the wrong player).
  const [swapped, setSwapped] = useState<Set<number>>(new Set())
  const winnerOf = (it: ResultPreview["items"][number], k: number) =>
    it.walkover && swapped.has(k) ? it.players!.find(p => p.id !== it.winner)!.id : it.winner

  const read = useMutation({
    mutationFn: (r?: string) => previewResults(tournamentId, text, r || undefined),
    onSuccess: p => { setPreview(p); setRound(p.round); setMsg(null); setSwapped(new Set()) },
    onError: e => { setPreview(null); setMsg({ ok: false, text: errorText(e) }) },
  })
  const good = (preview?.items || []).map((it, k) => ({ ...it, winner: it.players ? winnerOf(it, k) : it.winner })).filter(i => !i.error && i.players && i.winner)
  const save = useMutation({
    mutationFn: () => saveResults(tournamentId, preview!.round, good.map(i => ({ players: [i.players![0].id, i.players![1].id], sets: i.sets, ...(i.walkover ? { walkover: i.winner! } : {}) }))),
    onSuccess: r => {
      setMsg({ ok: true, text: r.message }); setPreview(null); setText("")
      qc.invalidateQueries({ queryKey: ["customMatches"] }); qc.invalidateQueries({ queryKey: ["drawAdmin", tournamentId] })
    },
    onError: e => setMsg({ ok: false, text: errorText(e) }),
  })

  return (
    <div className="mt-6 border-t pt-5">
      <p className="text-sm font-semibold">Enter results</p>
      <p className="text-xs text-muted-foreground">Paste the scores as they were posted, for example <span className="font-mono">Rilwan Idris 6 4 7</span> with <span className="font-mono">Joseph 3 6 5</span> on the next line. WhatsApp's time and name at the start of each message are ignored. For a walkover, write W/O beside the player who didn't turn up, like <span className="font-mono">Saddam (W/O)</span>, with the other player's name on the line above or below. You'll see how each match will be saved before anything changes.</p>
      <textarea
        value={text}
        onChange={e => { setText(e.target.value); setPreview(null); setMsg(null) }}
        rows={7}
        placeholder={"Round of 16 Scores\nRilwan Idris   6  4  7\nJoseph         3  6  5\nSaddam   6  6\nJohn Paul   0  0"}
        className="mt-2 w-full rounded-md border bg-background p-2 font-mono text-xs"
        aria-label="Pasted results"
      />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => read.mutate(undefined)} disabled={!text.trim() || read.isPending}>{read.isPending ? "Reading…" : "Read scores"}</Button>
        {preview && (
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            Round
            <select aria-label="Round" value={round} onChange={e => { setRound(e.target.value); read.mutate(e.target.value) }} className="rounded-md border bg-background px-1.5 py-1 text-xs">
              {preview.rounds.map(r => <option key={r} value={r}>{r}</option>)}
            </select>
          </label>
        )}
      </div>

      {preview && (
        <div className="mt-3 space-y-1.5" aria-label="Results preview">
          {preview.items.map((it, k) => it.error || !it.players ? (
            <div key={k} className="rounded-md bg-red-500/10 px-2.5 py-2 text-xs text-red-700 dark:text-red-300">
              <b>“{it.written[0]}” v “{it.written[1]}”</b>: {it.error} This one won't be saved.
            </div>
          ) : (
            <div key={k} className="rounded-md border px-2.5 py-2 text-xs">
              <div className="mb-1 flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground">
                <span className="font-semibold text-foreground">{preview.round} · Match {it.match}</span>
                {it.walkover && <span className="rounded bg-amber-500/15 px-1 py-px text-[10px] font-bold uppercase text-amber-800 dark:text-amber-300">Walkover</span>}
                {it.walkover && (
                  <button type="button" className="ml-auto rounded border px-1.5 py-px text-[11px] text-foreground hover:bg-muted"
                    onClick={() => setSwapped(s => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n })}>
                    Swap who goes through
                  </button>
                )}
                {it.already && <span className="text-amber-700 dark:text-amber-400">Already recorded as {it.already}. Saving replaces it.</span>}
              </div>
              {it.players.map((p, i) => (
                <div key={p.id} className="flex items-center gap-2 py-0.5">
                  <span className={`min-w-0 flex-1 truncate ${winnerOf(it, k) === p.id ? "font-bold" : ""}`}>
                    {p.name}{winnerOf(it, k) === p.id && <span className="ml-1.5 rounded bg-[#8bd000]/20 px-1 py-px text-[10px] font-bold uppercase text-[#3d6600] dark:text-[#a6e22e]">Winner</span>}
                    {p.how === "opponent" && <span className="ml-1.5 font-normal text-amber-700 dark:text-amber-400">{it.written[i] ? `written “${it.written[i]}”, taken from the draw. Check it's the same player.` : "their opponent in the draw"}</span>}
                  </span>
                  {it.walkover
                    ? <span className="text-muted-foreground">{winnerOf(it, k) === p.id ? "goes through" : "did not turn up"}</span>
                    : <span className="flex gap-1 font-mono">{it.sets[i].map((g, s) => <b key={s} className={`w-5 text-center ${g > it.sets[1 - i][s] ? "" : "font-normal text-muted-foreground"}`}>{g}</b>)}</span>}
                </div>
              ))}
            </div>
          ))}
          {preview.leftover && <p className="text-xs text-red-600 dark:text-red-400">{preview.leftover}</p>}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button size="sm" onClick={() => save.mutate()} disabled={!good.length || save.isPending}>{save.isPending ? "Saving…" : `Save ${good.length} result${good.length === 1 ? "" : "s"}`}</Button>
            <span className="text-xs text-muted-foreground">Each player is notified that their result is in. The draw and leaderboard update straight away.</span>
          </div>
        </div>
      )}
      {msg && <p className={`mt-2 text-xs ${msg.ok ? "text-[#4d7a00] dark:text-[#a6e22e]" : "text-red-600 dark:text-red-400"}`}>{msg.text}</p>}
    </div>
  )
}
