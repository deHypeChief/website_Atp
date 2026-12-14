import Header from '@/components/blocks/header/header'
import { createFileRoute } from '@tanstack/react-router'
import InfoCard from '@/components/blocks/infoCard/infoCard'
import { User } from "lucide-react"
import { CoachTable } from '@/assets/tables/coaches/dataTable'
import { columns } from '@/assets/tables/coaches/columns'
import { CoachEditor } from '@/assets/tables/coaches/coachEditor'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { getCoaches } from '@/apis/endpoints'

export const Route = createFileRoute('/_admin/coaches')({
	component: () => <Coaches />,
})


function Coaches() {
	const [adding, setAdding] = useState(false)
	const { data } = useQuery({ queryFn: getCoaches, queryKey: ["coaches"] })
	const shown = (data || []).filter((c: { active?: boolean }) => c.active !== false).length

	return (
		<div className="coaches">
			<Header title='Coaches' subText='Add coaches and keep every detail on their website profile up to date'>
				<Button variant="default" onClick={() => setAdding(true)}>Add coach</Button>
				<CoachEditor open={adding} onOpenChange={setAdding} />
			</Header>

			<div className="userContent">
				<div className="userrDataTop ">
					<InfoCard title="Coaches" info={data?.length} extraInfo={`${shown} shown on the website`}>
						<User className="h-4 w-4 text-muted-foreground" />
					</InfoCard>
				</div>

				<div className="userData">
					<CoachTable data={data ? data : []} columns={columns} />
				</div>
			</div>
		</div>
	)
}
