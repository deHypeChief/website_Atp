import { tournamentLink } from "../stage"
import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { closeTournament, reopenTournament, type DrawAdmin } from "@/apis/endpoints"
import { Button } from "@/components/ui/button"

const errorText = (e: unknown) => (e as { response?: { data?: { message?: string } } })?.response?.data?.message || "Something went wrong. Try again."
const day = (v?: string | null) => v ? new Date(v).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : ""

/**
 * The last step of a tournament. Once the final's result is in: it leaves the match centre and the
 * score strip, goes into past tournaments (its draw stays public), and its champion and finalist go
 * into Champions, where the admin adds their photos.
 */
export function CloseTournament({ tournamentId, data, embedded = false }: { tournamentId: string, data: DrawAdmin, embedded?: boolean }) {
  const qc = useQueryClient()
  const [confirm, setConfirm] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean, text: string } | null>(null)
  const done = () => { qc.invalidateQueries({ queryKey: ["drawAdmin", tournamentId] }); qc.invalidateQueries({ queryKey: ["honours"] }) }
  const close = useMutation({ mutationFn: () => closeTournament(tournamentId), onSuccess: r => { setMsg({ ok: true, text: r.message }); setConfirm(false); done() }, onError: e => setMsg({ ok: false, text: errorText(e) }) })
  const reopen = useMutation({ mutationFn: () => reopenTournament(tournamentId), onSuccess: r => { setMsg({ ok: true, text: r.message }); done() }, onError: e => setMsg({ ok: false, text: errorText(e) }) })
  const closedAt = data.tournament.closedAt
  const final = data.final

  return (
    <div className={embedded ? "" : "mt-6 border-t pt-5"}>
      {!embedded && <p className="text-sm font-semibold">Close the tournament</p>}
      {closedAt ? (
        <div className="mt-2 rounded-lg border border-[#8bd000]/50 bg-[#8bd000]/10 px-3 py-2.5 text-xs">
          <p><b>Closed on {day(closedAt)}.</b> It's off the match centre and in past tournaments on the website, with its draw.</p>
          {final && <p className="mt-1">Champion: <b>{final.champion.name}</b> · Finalist: <b>{final.finalist.name}</b></p>}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {!embedded && <Button size="sm" asChild><Link {...tournamentLink(tournamentId, "close")}>Add their photos</Link></Button>}
            <Button size="sm" variant="ghost" onClick={() => reopen.mutate()} disabled={reopen.isPending}>{reopen.isPending ? "Reopening…" : "Reopen"}</Button>
          </div>
        </div>
      ) : !final ? (
        <p className="mt-1 text-xs text-muted-foreground">Available once the final's result is in. Closing takes the tournament off the match centre, files it under past tournaments on the website with its draw, and puts the champion and finalist in Champions for their photos.</p>
      ) : (
        <div className="mt-2 space-y-2 text-xs">
          <p>The final is in. Champion: <b>{final.champion.name}</b> · Finalist: <b>{final.finalist.name}</b></p>
          {!confirm
            ? <Button size="sm" variant="outline" onClick={() => setConfirm(true)}>Close tournament…</Button>
            : <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#8bd000]/50 bg-[#8bd000]/10 px-3 py-2">
                <span>Closing takes {data.tournament.name} off the match centre and the score strip, and files it under past tournaments on the website, where its draw stays open to everyone. {final.champion.name} and {final.finalist.name} go into Champions, ready for their photos. You can reopen it.</span>
                <Button size="sm" onClick={() => close.mutate()} disabled={close.isPending}>{close.isPending ? "Closing…" : "Yes, close it"}</Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirm(false)}>Not yet</Button>
              </div>}
        </div>
      )}
      {msg && <p className={`mt-2 text-xs ${msg.ok ? "text-[#4d7a00] dark:text-[#a6e22e]" : "text-red-600 dark:text-red-400"}`}>{msg.text}</p>}
    </div>
  )
}
