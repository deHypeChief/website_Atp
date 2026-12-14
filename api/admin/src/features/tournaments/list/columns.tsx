import { ColumnDef } from "@tanstack/react-table"
import { DataTableColumnHeader } from "@/components/table/tableHeader"
import { Button } from "@/components/ui/button"
import { toast } from "@/hooks/use-toast"
import { delTour, openTournamentRegistration } from "@/apis/endpoints"
import { useQueryClient } from "@tanstack/react-query"



export type Tour = {
	_id: string
	name: string
	category: string
	location: string
	date: string
	tournamentImgURL: string
	price: string
	publicRegistrationAt?: string | null
}


export const columns: ColumnDef<Tour>[] = [
	{
		accessorKey: "name",
		header: ({ column }) => (
			<DataTableColumnHeader column={column} title="Tour Title" />
		),
	},
	{
		accessorKey: "category",
		header: "Category",
	},
	{
		accessorKey: "location",
		header: "Location",
	},
	{
		accessorKey: "date",
		header: "Tour Date",
		cell: ({ row }) => <>{row.original.date.split("T")[0]}</>
	},
	{
		accessorKey: "price",
		header: "Tour Price"
	},
	{
		id: "registration",
		header: "Registration",
		cell: ({ row }) => <RegistrationCell tour={row.original} />
	},
	{
		accessorKey: "actionDel",
		header: "Action",
		cell: ({ row }) => {
			return (
				<DelTourComponent row={row} />
			)
		}
	}
]


function DelTourComponent({ row }) {
	const queryClient = useQueryClient()

	const errorMessage = (err) =>
		err?.response?.data?.message ?? err?.message ?? "Something went wrong. Please try again."

	const remove = async (force = false) => {
		const result = await delTour(row.original._id, force)
		await queryClient.invalidateQueries({ queryKey: ['tour'] })
		toast({
			variant: "default",
			title: "Tournament deleted",
			description: result?.message,
		})
	}

	return (
		<>
			<Button onClick={async () => {
				toast({
					variant: "default",
					title: "Deleting Tournament ....",
				})
				try {
					await remove()
				} catch (err) {
					// A tournament with player registrations needs a second, explicit confirmation.
					// The server refuses outright for upcoming tournaments (canForce: false).
					if (err?.response?.status === 409 && err.response.data?.canForce) {
						const count = err.response.data?.registrations ?? "some"
						const ok = window.confirm(
							`"${row.original.name}" has ${count} player registration(s): their paid entries, ticket codes and results.\n\n` +
							"Delete the tournament AND permanently remove all of them? This cannot be undone."
						)
						if (!ok) {
							toast({ variant: "default", title: "Tournament not deleted" })
							return
						}
						try {
							await remove(true)
						} catch (forceErr) {
							toast({
								variant: "destructive",
								title: "Error deleting Tournament",
								description: errorMessage(forceErr),
							})
						}
						return
					}
					toast({
						variant: "destructive",
						title: "Error deleting Tournament",
						description: errorMessage(err),
					})
				}
			}}>Delete</Button>
		</>
	)
}


/** Members-first: shows when registration opens to everyone, with a button to open it now. */
function RegistrationCell({ tour }: { tour: Tour }) {
	const queryClient = useQueryClient()
	const opensAt = tour.publicRegistrationAt ? new Date(tour.publicRegistrationAt) : null
	if (!opensAt || opensAt.getTime() <= Date.now()) return <span className="text-xs text-muted-foreground">Open to everyone</span>
	const openNow = async () => {
		if (!window.confirm(`Open ${tour.name} to everyone now? Premium members' head start ends.`)) return
		try {
			const r = await openTournamentRegistration(tour._id)
			toast({ title: r.message })
			queryClient.invalidateQueries({ queryKey: ["tour"] })
		} catch (err: any) {
			toast({ variant: "destructive", title: err?.response?.data?.message || "Could not open registration" })
		}
	}
	return (
		<div className="grid gap-1 text-xs">
			<span>Premium only until {opensAt.toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
			<Button size="sm" variant="outline" className="h-7 w-fit text-xs" onClick={openNow}>Open to everyone now</Button>
		</div>
	)
}
