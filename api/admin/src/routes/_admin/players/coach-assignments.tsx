import { useMemo } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ColumnDef } from '@tanstack/react-table'
import { CheckCircle2 } from 'lucide-react'
import { getCoaches, getLinkedPlayers, getPlans, getTrainingPackages, type PlanRow } from '@/apis/endpoints'
import { DataTable } from '@/components/table/data-table'
import { DataTableColumnHeader } from '@/components/table/tableHeader'
import { ErrorState, LoadingState, PageHeader, Panel, StatCard } from '@/components/page/page'
import { PlayerName } from '@/features/players/profile/player-profile'
import { PlanBadge, shortDate, titleCase } from '@/features/players/plan-state'
import { AssignCoach, coachesFor, type CoachOption, type PackageInfo } from '@/features/players/assignments/assign'

export const Route = createFileRoute('/_admin/players/coach-assignments')({ component: CoachAssignments })

type Assignment = {
  _id: string
  status: 'Assigned' | 'Pending'
  createdAt?: string
  updatedAt?: string
  playerId: { _id: string, fullName?: string, username?: string, email?: string, picture?: string } | null
  coachId: { _id: string, coachName: string, level?: string, imageUrl?: string } | null
}
type Row = { playerId: string, name: string, email?: string, picture?: string, since?: string, plan?: PlanRow, coach?: Assignment['coachId'] }

/**
 * Which coach each player trains with. Players who paid for training but have no coach are
 * listed first, with the coaches on their training plan suggested.
 */
function CoachAssignments() {
  const assignments = useQuery({ queryKey: ['linkedPlayers'], queryFn: getLinkedPlayers })
  const plans = useQuery({ queryKey: ['plans'], queryFn: getPlans })
  const coaches = useQuery({ queryKey: ['coaches'], queryFn: getCoaches })
  const packages = useQuery({ queryKey: ['training-packages'], queryFn: getTrainingPackages })

  const coachList: CoachOption[] = coaches.data || []
  const planOf = useMemo(() => new Map((plans.data || []).map(p => [p.player._id, p])), [plans.data])
  const packageOf = useMemo(() => new Map<string, PackageInfo>(((packages.data || []) as PackageInfo[]).map(p => [p.slug, p])), [packages.data])
  const suggestFor = (row: Row) => coachesFor(packageOf.get(row.plan?.training.plan || ''), coachList)

  const list: Assignment[] = assignments.data?.assignments || []
  const toRow = (a: Assignment): Row => ({
    playerId: a.playerId!._id, name: a.playerId!.fullName || a.playerId!.username || 'Player', email: a.playerId!.email, picture: a.playerId!.picture,
    since: a.updatedAt || a.createdAt, plan: planOf.get(a.playerId!._id), coach: a.coachId,
  })
  const assigned = list.filter(a => a.status === 'Assigned' && a.playerId).map(toRow)
  // Waiting: paid and marked pending, plus anyone in training with no assignment at all.
  const pending = list.filter(a => a.status === 'Pending' && a.playerId).map(toRow)
  const known = new Set(list.map(a => String(a.playerId?._id)))
  const unlinked: Row[] = (plans.data || []).filter(p => p.training.state === 'active' && !known.has(p.player._id))
    .map(p => ({ playerId: p.player._id, name: p.player.name, email: p.player.email, picture: p.player.picture, plan: p }))
  const waiting = [...pending, ...unlinked]

  const columns: ColumnDef<Row>[] = [
    {
      id: 'player', accessorFn: r => `${r.name} ${r.email || ''} ${r.coach?.coachName || ''} ${r.plan?.training.name || ''}`,
      header: ({ column }) => <DataTableColumnHeader column={column} title="Player" />,
      cell: ({ row }) => <PlayerName id={row.original.playerId} name={row.original.name} picture={row.original.picture} sub={row.original.email} />,
      sortingFn: (a, b) => a.original.name.localeCompare(b.original.name),
    },
    {
      id: 'coach', header: 'Coach',
      cell: ({ row }) => <span className="font-medium">{row.original.coach?.coachName?.trim() || '—'}</span>,
    },
    {
      id: 'training', header: 'Training',
      cell: ({ row }) => {
        const t = row.original.plan?.training
        return t?.plan ? <div className="flex items-center gap-2"><span>{titleCase(t.name)}</span><PlanBadge state={t.state} /></div> : <span className="text-muted-foreground">—</span>
      },
    },
    { id: 'since', header: 'Since', cell: ({ row }) => <span className="text-sm text-muted-foreground">{shortDate(row.original.since)}</span> },
    {
      id: 'change', header: '',
      cell: ({ row }) => <AssignCoach mode="change" playerId={row.original.playerId} coaches={coachList} suggested={suggestFor(row.original)} current={row.original.coach?._id} />,
    },
  ]

  const loading = assignments.isLoading || plans.isLoading || coaches.isLoading
  const failed = assignments.error || plans.error || coaches.error
  return (
    <>
      <PageHeader title="Coach assignments" description="Which coach each player trains with. Players who paid for training but have no coach are at the top; the coaches on their training plan are suggested first. The player is told by notification and email." />
      {loading ? <LoadingState text="Loading assignments…" /> : failed ? <ErrorState error={failed} retry={() => { assignments.refetch(); plans.refetch(); coaches.refetch() }} /> : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard label="Waiting for a coach" value={waiting.length} tone={waiting.length ? 'attention' : 'default'} />
            <StatCard label="Players with a coach" value={assigned.length} />
            <StatCard label="Coaches" value={coachList.filter(c => c.active !== false).length} to="/coaching/coaches" />
          </div>

          <Panel title="Waiting for a coach" description="Paid for training, no coach yet.">
            {!waiting.length ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground"><CheckCircle2 className="h-4 w-4 text-[#9be229]" />Everyone in training has a coach.</p>
            ) : (
              <ul className="divide-y">
                {waiting.map(r => (
                  <li key={r.playerId} className="flex flex-wrap items-center gap-4 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-[14rem] flex-1"><PlayerName id={r.playerId} name={r.name} picture={r.picture} sub={[r.plan?.training.name && titleCase(r.plan.training.name), r.since && `waiting since ${shortDate(r.since)}`].filter(Boolean).join(' · ') || r.email} /></div>
                    <AssignCoach mode="assign" playerId={r.playerId} coaches={coachList} suggested={suggestFor(r)} />
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="All assignments">
            <DataTable data={assigned} columns={columns} search={{ placeholder: 'Search player, coach or plan…' }} empty="No players have a coach yet." pageSize={20} />
          </Panel>
        </div>
      )}
    </>
  )
}
