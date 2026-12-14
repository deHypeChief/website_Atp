import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { MOVED } from '@/app/navigation'
import { useQuery } from '@tanstack/react-query'
import { getMatchCustom, getTournamentSummary } from '@/apis/endpoints'
import { ErrorState, LoadingState, PageHeader, Panel } from '@/components/page/page'
import { StageBadge, levelName, tournamentDate } from '@/features/tournaments/stage'
import { OverviewTab } from '@/features/tournaments/workspace/overview'
import { RegistrationsTab } from '@/features/tournaments/workspace/registrations'
import { LiveScoresTab } from '@/features/tournaments/workspace/live-scores'
import { CloseTab } from '@/features/tournaments/workspace/close'
import { DrawSheet } from '@/features/tournaments/results/drawSheet'
import { CustomMatchesTab } from '@/features/tournaments/results/dataTable'
import { columns as matchColumns } from '@/features/tournaments/results/columns'
import { cn } from '@/lib/utils'

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'registrations', label: 'Registrations' },
  { id: 'draw', label: 'Draw & results' },
  { id: 'live', label: 'Live scores' },
  { id: 'close', label: 'Close & champions' },
] as const
type Tab = typeof TABS[number]['id']

export const Route = createFileRoute('/_admin/tournaments/$tournamentId')({
  // Old pages that lived at /tournaments/<name> would otherwise be read as a tournament id.
  beforeLoad: ({ params }) => {
    const to = MOVED[`/tournaments/${params.tournamentId}`]
    if (to) throw redirect({ to, replace: true })
  },
  validateSearch: (s: Record<string, unknown>): { tab?: Tab } => ({ tab: TABS.some(t => t.id === s.tab) ? s.tab as Tab : undefined }),
  component: Workspace,
})

/** One tournament, from registration to champions. Each tab is one stage of running it. */
function Workspace() {
  const { tournamentId } = Route.useParams()
  const { tab = 'overview' } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const go = (id: string) => navigate({ search: { tab: id as Tab } } as any)
  const q = useQuery({ queryKey: ['tournament', tournamentId], queryFn: () => getTournamentSummary(tournamentId) })
  const t = q.data
  return (
    <>
      <PageHeader back={{ to: '/tournaments', label: 'All tournaments' }} title={t?.name || 'Tournament'}
        description={t ? <span className="inline-flex flex-wrap items-center gap-2"><StageBadge stage={t.stage} />{tournamentDate(t.date)} · {levelName(t.category)} · {t.location}</span> : undefined} />
      {q.isLoading ? <LoadingState /> : q.isError || !t ? <ErrorState error={q.error} retry={() => q.refetch()} /> : (
        <>
          <nav className="mb-6 flex gap-1 overflow-x-auto border-b" role="tablist" aria-label="Tournament stages">
            {TABS.map(x => (
              <button key={x.id} role="tab" aria-selected={tab === x.id} onClick={() => go(x.id)}
                className={cn('-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm', tab === x.id ? 'border-foreground font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground')}>
                {x.label}{x.id === 'registrations' ? ` (${t.registered})` : ''}
              </button>
            ))}
          </nav>
          {tab === 'overview' && <OverviewTab t={t} go={go} />}
          {tab === 'registrations' && <RegistrationsTab tournamentId={tournamentId} />}
          {tab === 'draw' && <DrawAndResults tournamentId={tournamentId} />}
          {tab === 'live' && <LiveScoresTab tournamentId={tournamentId} />}
          {tab === 'close' && <CloseTab tournamentId={tournamentId} />}
        </>
      )}
    </>
  )
}

function DrawAndResults({ tournamentId }: { tournamentId: string }) {
  const matches = useQuery({ queryKey: ['customMatches'], queryFn: getMatchCustom })
  return (
    <div className="space-y-6">
      <DrawSheet tournamentId={tournamentId} />
      <Panel title="Matches" description="Every match in this tournament. Record a result here, or paste several at once in the draw above. Each completed result counts on the player rankings.">
        {matches.isLoading ? <LoadingState /> : <CustomMatchesTab data={matches.data?.matches || []} columns={matchColumns} scope={tournamentId} />}
      </Panel>
    </div>
  )
}
