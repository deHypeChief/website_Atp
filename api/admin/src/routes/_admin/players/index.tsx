import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { getUsers } from '@/apis/endpoints'
import { DataTable } from '@/components/table/data-table'
import { ErrorState, LoadingState, PageHeader, StatCard } from '@/components/page/page'
import { columns, type PlayerRow } from '@/features/players/users/columns'

export const Route = createFileRoute('/_admin/players/')({ component: AllPlayers })

/** Everyone with an ATP account. Click a name for their profile. */
function AllPlayers() {
  const q = useQuery({ queryKey: ['user'], queryFn: getUsers })
  const players: PlayerRow[] = q.data || []
  const count = (fn: (p: PlayerRow) => boolean) => players.filter(fn).length
  return (
    <>
      <PageHeader title="All players" description="Everyone with an ATP account. Click a name to see their contact details, plans, coach, tournaments and payments, and to fix their email or level." />
      {q.isLoading ? <LoadingState text="Loading players…" /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard label="Players" value={players.length} />
            <StatCard label="Premium members" value={count(p => p.membershipState === "active")} to="/players/plans" />
            <StatCard label="In training" value={count(p => p.trainingState === "active")} to="/players/plans" />
            <StatCard label="Played a tournament" value={count(p => (p.tournamentsEntered || 0) > 0)} />
          </div>
          <DataTable data={players} columns={columns} search={{ placeholder: "Search name, username or email…" }} empty="No players match." pageSize={20} />
        </div>
      )}
    </>
  )
}
