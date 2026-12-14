import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { getMatchCustom } from '@/apis/endpoints'
import { ErrorState, LoadingState, PageHeader } from '@/components/page/page'
import { CustomMatchesTab } from '@/features/tournaments/results/dataTable'
import { columns } from '@/features/tournaments/results/columns'

export const Route = createFileRoute('/_admin/tournaments/friendlies')({ component: Friendlies })

/** Matches outside any tournament. Completed ones count on the player rankings. */
function Friendlies() {
  const q = useQuery({ queryKey: ['customMatches'], queryFn: getMatchCustom })
  return (
    <>
      <PageHeader title="Friendlies" description="Matches arranged outside a tournament. Players are told when and where to play; once a result is in, it counts on the rankings." />
      {q.isLoading ? <LoadingState /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : <CustomMatchesTab data={q.data?.matches || []} columns={columns} scope={null} />}
    </>
  )
}
