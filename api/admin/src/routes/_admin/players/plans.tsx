import { getSubedPlayers } from '@/apis/endpoints'
import { columns } from '@/features/players/plans/columns'
import { DataTable } from '@/components/table/data-table'
import { PageHeader, StatCard } from '@/components/page/page'
import { CardStackPlusIcon } from '@radix-ui/react-icons'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_admin/players/plans')({
    component: () => <Subscriptions />,
})


function Subscriptions() {
    const { data } = useQuery({
        queryFn: () => getSubedPlayers(),
        queryKey: ["subedPlayers"]
    })

    return (
        <div>
            <PageHeader title='Memberships & training' description='Every player with a membership or training plan, and when it ends.' />
            <div className="space-y-6">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">

                    <StatCard label="Players with a plan" value={data?.payments?.length ?? "–"} icon={<><CardStackPlusIcon className="h-4 w-4 text-muted-foreground" /></>} />

                </div>
                <div>
                    <DataTable columns={columns} data={data ? data.payments : []} search={{ column: "player", placeholder: "Search by player…" }} empty="No memberships or training plans yet." />
                </div>
            </div>

        </div>
    )
}