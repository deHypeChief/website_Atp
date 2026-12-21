import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { getCoaches, getLinkedPlayers } from '@/apis/endpoints'
import { Button } from '@/components/ui/button'
import { DataTable } from '@/components/table/data-table'
import { ErrorState, LoadingState, PageHeader, StatCard } from '@/components/page/page'
import { columns, type Coaches as CoachRow } from '@/features/coaching/coaches/columns'
import { CoachEditor } from '@/features/coaching/coaches/coachEditor'
import { CoachApplications, CoachFeeCard } from '@/features/coaching/coaches/applications'

export const Route = createFileRoute('/_admin/coaching/coaches')({ component: Coaches })

/** The coaches: website profile, coach portal login, and how many players each has. */
function Coaches() {
  const [adding, setAdding] = useState(false)
  const q = useQuery({ queryKey: ['coaches'], queryFn: getCoaches })
  const links = useQuery({ queryKey: ['linkedPlayers'], queryFn: getLinkedPlayers })
  const coaches: CoachRow[] = q.data || []
  const playerCount = new Map<string, number>()
  for (const a of links.data?.assignments || []) if (a.status === 'Assigned' && a.coachId?._id) playerCount.set(a.coachId._id, (playerCount.get(a.coachId._id) || 0) + 1)
  const rows = coaches.map(c => ({ ...c, players: playerCount.get(c._id) || 0 }))
  const shown = coaches.filter(c => c.active !== false).length
  const noLogin = coaches.filter(c => c.active !== false && !c.portalAccess).length
  return (
    <>
      <PageHeader title="Coaches" description="Each coach's website profile, their coach portal login, and their players. Assign players to coaches under Coach assignments."
        actions={<Button onClick={() => setAdding(true)}><Plus className="mr-2 h-4 w-4" />Add coach</Button>} />
      <CoachEditor open={adding} onOpenChange={setAdding} />
      {q.isLoading ? <LoadingState text="Loading coaches…" /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard label="Coaches" value={coaches.length} hint={`${shown} shown on the website`} />
            <StatCard label="Players coached" value={[...playerCount.values()].reduce((a, b) => a + b, 0)} to="/players/coach-assignments" />
            <StatCard label="Without a portal login" value={noLogin} tone={noLogin ? 'attention' : 'default'} hint="Set one in each coach's editor" />
          </div>
          <CoachApplications />
          <DataTable data={rows} columns={columns} search={{ placeholder: 'Search coaches…' }} empty="No coaches yet. Add the first one." />
          <CoachFeeCard />
        </div>
      )}
    </>
  )
}
