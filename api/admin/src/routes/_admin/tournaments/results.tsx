import { getMatchCustom } from '@/apis/endpoints'
import { columns } from '@/features/tournaments/results/columns'
import { CustomMatchesTab } from '@/features/tournaments/results/dataTable'
import { DrawSheet } from '@/features/tournaments/results/drawSheet'
import { PageHeader } from '@/components/page/page'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_admin/tournaments/results')({
    component: () => <CustomMatches />,
})


function CustomMatches() {
    const { data } = useQuery({
        queryFn: () => getMatchCustom(),
        queryKey: ["customMatches"]
    })
    return (
        <div className="matches">
            <PageHeader title='Draws & results' description='Record every tournament match round by round, plus friendlies. Each completed result counts on the player rankings.' />

            <DrawSheet />

            <div>
                <CustomMatchesTab data={data?.matches || []} columns={columns} />
            </div>
        </div>
    )
}