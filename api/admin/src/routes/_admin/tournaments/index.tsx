import { getTours } from '@/apis/endpoints'
import { columns } from '@/features/tournaments/list/columns'
import { TourTable } from '@/features/tournaments/list/dataTable'
import { PageHeader } from '@/components/page/page'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_admin/tournaments/')({
  component: () => <Tournaments/>,
})

function Tournaments() {
  const tour = useQuery({ queryKey: ['tour'], queryFn: getTours })
  return (
    <div className="tournament">
      <PageHeader title='Tournaments' description='Create tournaments and control who can register.' />

      <div className="tourtable">
        <TourTable data={tour?.data?.length ? tour.data : []} columns={columns}/>
      </div>
    </div>
  )
}