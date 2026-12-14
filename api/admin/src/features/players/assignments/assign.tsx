import { useMemo, useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { assignCoach, changeCoach } from "@/apis/endpoints"
import { Button } from "@/components/ui/button"

export type CoachOption = { _id: string, coachName: string, level?: string, active?: boolean }
export type PackageInfo = { slug: string, name: string, coachIds?: (string | { _id: string })[], coachLevels?: string[] }

/** Coaches offered with a training package (its chosen coaches, else its coach levels, else everyone). */
export function coachesFor(pkg: PackageInfo | undefined, coaches: CoachOption[]) {
  const ids = (pkg?.coachIds || []).map(c => typeof c === "string" ? c : c._id)
  if (ids.length) return coaches.filter(c => ids.includes(c._id))
  if (pkg?.coachLevels?.length) return coaches.filter(c => pkg.coachLevels!.includes(c.level || ""))
  return []
}

/**
 * Pick a coach and save. Coaches on the player's training package are listed first.
 * `mode` is "assign" for a player without a coach and "change" for one who has one.
 */
export function AssignCoach({ playerId, coaches, suggested, current, mode }: {
  playerId: string
  coaches: CoachOption[]
  suggested: CoachOption[]
  current?: string
  mode: "assign" | "change"
}) {
  const qc = useQueryClient()
  const [coachId, setCoachId] = useState("")
  const [note, setNote] = useState<{ ok: boolean, text: string } | null>(null)
  const others = useMemo(() => coaches.filter(c => !suggested.some(s => s._id === c._id)), [coaches, suggested])
  const save = useMutation({
    mutationFn: () => (mode === "assign" ? assignCoach : changeCoach)(playerId, coachId),
    onSuccess: () => {
      const name = coaches.find(c => c._id === coachId)?.coachName?.trim()
      setNote({ ok: true, text: `${name} is now their coach. The player has been told.` })
      setCoachId("")
      qc.invalidateQueries({ queryKey: ["linkedPlayers"] }); qc.invalidateQueries({ queryKey: ["plans"] }); qc.invalidateQueries({ queryKey: ["today"] })
    },
    onError: (e: any) => setNote({ ok: false, text: e?.response?.data?.message || "Couldn't save. Try again." }),
  })
  const label = (c: CoachOption) => `${c.coachName?.trim()}${c.active === false ? " (hidden)" : ""}`
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Coach" value={coachId} onChange={e => { setCoachId(e.target.value); setNote(null) }}
          className="h-9 min-w-[12rem] rounded-md border bg-background px-2 text-sm">
          <option value="">{mode === "assign" ? "Choose a coach…" : "Change to…"}</option>
          {suggested.length > 0 && <optgroup label="On their training plan">{suggested.filter(c => c._id !== current).map(c => <option key={c._id} value={c._id}>{label(c)}</option>)}</optgroup>}
          <optgroup label={suggested.length ? "Other coaches" : "Coaches"}>{others.filter(c => c._id !== current).map(c => <option key={c._id} value={c._id}>{label(c)}</option>)}</optgroup>
        </select>
        <Button size="sm" variant={mode === "assign" ? "default" : "outline"} disabled={!coachId || save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? "Saving…" : mode === "assign" ? "Assign" : "Change"}
        </Button>
      </div>
      {note && <p role="status" className={`text-xs ${note.ok ? "text-[#4d7a00] dark:text-[#a6e22e]" : "text-red-600 dark:text-red-400"}`}>{note.text}</p>}
    </div>
  )
}
