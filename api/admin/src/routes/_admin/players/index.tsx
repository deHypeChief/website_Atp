import { PageHeader, StatCard } from '@/components/page/page'
import { createFileRoute } from '@tanstack/react-router'
import { 
  useQuery
} from "@tanstack/react-query"
import { User } from "lucide-react"
import { DataTable } from '@/components/table/data-table'
import { columns } from '@/features/players/users/columns'
import { getUsers } from '@/apis/endpoints'


export const Route = createFileRoute('/_admin/players/')({
  component: () => <Users />,
})


function Users() {
  const users = useQuery({ queryKey: ['user'], queryFn: getUsers })


  return (
    <div className="users">
      <PageHeader title='All players' description='Everyone with an ATP account. Open a player to see their plans, coach and matches.' />

      <div className="space-y-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">

          <StatCard label='Players' value={users?.data?.length ?? "–"} hint='With an ATP account' icon={<><User className="h-4 w-4 text-muted-foreground" /></>} />
        </div>

        <div>
          <DataTable data={users?.data?.length ? users.data : []} columns={columns} search={{ column: "email", placeholder: "Search by email…" }} empty="No players yet." />
        </div>
      </div>
    </div>
  )
}