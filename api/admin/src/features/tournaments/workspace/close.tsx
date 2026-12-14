import { useQuery } from "@tanstack/react-query"
import { getDrawAdmin, getHonours } from "@/apis/endpoints"
import { EmptyState, ErrorState, LoadingState, Panel } from "@/components/page/page"
import { CloseTournament } from "../results/closeTournament"
import { HonourCard } from "../honour-card"

/** The end of a tournament: close it once the final is in, then add the champion's and finalist's photos. */
export function CloseTab({ tournamentId }: { tournamentId: string }) {
  const draw = useQuery({ queryKey: ["drawAdmin", tournamentId], queryFn: () => getDrawAdmin(tournamentId) })
  const honours = useQuery({ queryKey: ["honours"], queryFn: getHonours })
  const card = (honours.data || []).find(h => h.tournament === tournamentId)
  if (draw.isLoading) return <LoadingState />
  if (draw.isError) return <ErrorState error={draw.error} retry={() => draw.refetch()} />
  return (
    <div className="space-y-6">
      <Panel title="Close the tournament">
        {draw.data?.draw?.released ? <CloseTournament tournamentId={tournamentId} data={draw.data} embedded /> : <p className="text-sm text-muted-foreground">Make and release the draw first (Draw & results). Closing becomes available once the final's result is in.</p>}
      </Panel>
      <Panel title="Champion card" description="Shown on the website's Tournaments page once both photos are added.">
        {card ? <HonourCard honour={card} /> : <EmptyState title="No card yet." text="Closing the tournament makes its champion card here." />}
      </Panel>
    </div>
  )
}
