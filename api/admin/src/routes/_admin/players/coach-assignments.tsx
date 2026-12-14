import { getLinkedPlayers } from '@/apis/endpoints'
import { columns } from '@/features/players/assignments/columns'
import { DataTable } from '@/components/table/data-table'
import { PageHeader, StatCard } from '@/components/page/page'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { Link2 } from 'lucide-react'

export const Route = createFileRoute('/_admin/players/coach-assignments')({
  component: () => <LinkedPlayer />,
})

function LinkedPlayer() {
  const { data } = useQuery({
    queryFn: () => getLinkedPlayers(),
    queryKey: ["linkedPlayers"]
  })

  return (
    <div>
      <PageHeader title='Coach assignments' description='Which coach each player trains with.' />
      <div className="space-y-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">

          <StatCard label="Players with a coach" value={data?.assignments?.length ?? "–"} icon={<><Link2 className="h-4 w-4 text-muted-foreground" /></>} />

        </div>

        <div>
          <DataTable columns={columns} data={data ? data.assignments : []} search={{ column: "player", placeholder: "Search by player…" }} empty="No players are linked to a coach yet." />
        </div>
      </div>
    </div>
  )
}