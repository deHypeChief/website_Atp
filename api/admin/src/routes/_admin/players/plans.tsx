import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { getPlans, type PlanRow } from '@/apis/endpoints'
import { DataTable } from '@/components/table/data-table'
import { ErrorState, LoadingState, PageHeader, StatCard } from '@/components/page/page'
import { columns } from '@/features/players/plans/columns'
import { daysUntil } from '@/features/players/plan-state'

export const Route = createFileRoute('/_admin/players/plans')({ component: Plans })

const soon = (state: string, end: string | null) => state === 'active' && end !== null && (daysUntil(end) ?? 99) <= 14
const VIEWS: { id: string, label: string, keep: (r: PlanRow) => boolean, empty: string }[] = [
  { id: 'members', label: 'Premium members', keep: r => r.membership.state === 'active', empty: 'No active Premium members.' },
  { id: 'training', label: 'In training', keep: r => r.training.state === 'active', empty: 'No one is in training right now.' },
  { id: 'ending', label: 'Ending in 14 days', keep: r => soon(r.membership.state, r.membership.endDate) || soon(r.training.state, r.training.endDate), empty: 'Nothing ends in the next 14 days.' },
  { id: 'lapsed', label: 'Lapsed', keep: r => ['grace', 'expired'].includes(r.membership.state) || ['grace', 'expired'].includes(r.training.state), empty: 'No lapsed plans.' },
  { id: 'all', label: 'Everyone', keep: () => true, empty: 'No plans yet.' },
]

/** Who has a membership or training plan, where each stands, and who needs a reminder or a coach. */
function Plans() {
  const q = useQuery({ queryKey: ['plans'], queryFn: getPlans })
  const [view, setView] = useState('members')
  const rows = q.data || []
  const counts = useMemo(() => Object.fromEntries(VIEWS.map(v => [v.id, rows.filter(v.keep).length])), [rows])
  const current = VIEWS.find(v => v.id === view)!
  const needCoach = rows.filter(r => r.training.state === 'active' && r.coach?.status !== 'Assigned').length
  return (
    <>
      <PageHeader title="Memberships & training" description="Every player with a membership or training plan, where it stands and when it ends. Message players whose plan is ending from here." />
      {q.isLoading ? <LoadingState text="Loading plans…" /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard label="Premium members" value={counts.members} />
            <StatCard label="In training" value={counts.training} />
            <StatCard label="Ending in 14 days" value={counts.ending} tone={counts.ending ? 'attention' : 'default'} />
            <StatCard label="Training, no coach yet" value={needCoach} tone={needCoach ? 'attention' : 'default'} to="/players/coach-assignments" />
          </div>
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Show">
            {VIEWS.map(v => (
              <button key={v.id} role="tab" aria-selected={view === v.id} onClick={() => setView(v.id)}
                className={`rounded-full border px-3 py-1.5 text-sm ${view === v.id ? 'border-foreground bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'}`}>
                {v.label} <span className="ml-1 tabular-nums opacity-70">{counts[v.id]}</span>
              </button>
            ))}
          </div>
          <DataTable key={view} data={rows.filter(current.keep)} columns={columns} search={{ placeholder: 'Search player, plan or coach…' }} empty={current.empty} pageSize={20} />
        </div>
      )}
    </>
  )
}
