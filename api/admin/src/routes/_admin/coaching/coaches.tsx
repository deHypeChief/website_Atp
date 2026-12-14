import { PageHeader, StatCard } from '@/components/page/page'
import { createFileRoute } from '@tanstack/react-router'
import { User } from "lucide-react"
import { CoachTable } from '@/features/coaching/coaches/dataTable'
import { columns } from '@/features/coaching/coaches/columns'
import { CoachEditor } from '@/features/coaching/coaches/coachEditor'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { getCoaches } from '@/apis/endpoints'

export const Route = createFileRoute('/_admin/coaching/coaches')({
	component: () => <Coaches />,
})


function Coaches() {
	const [adding, setAdding] = useState(false)
	const { data } = useQuery({ queryFn: getCoaches, queryKey: ["coaches"] })
	const shown = (data || []).filter((c: { active?: boolean }) => c.active !== false).length

	return (
		<div className="coaches">
			<PageHeader title='Coaches' description='Add coaches and keep every detail on their website profile up to date' actions={<><Button variant="default" onClick={() => setAdding(true)}>Add coach</Button>
				<CoachEditor open={adding} onOpenChange={setAdding} /></>} />

			<div className="space-y-6">
				<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
					<StatCard label="Coaches" value={data?.length ?? "–"} hint={`${shown} shown on the website`} icon={<><User className="h-4 w-4 text-muted-foreground" /></>} />
				</div>

				<div>
					<CoachTable data={data ? data : []} columns={columns} />
				</div>
			</div>
		</div>
	)
}
