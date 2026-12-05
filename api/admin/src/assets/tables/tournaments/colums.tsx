import { ColumnDef } from "@tanstack/react-table"
import { DataTableColumnHeader } from "../components/tableHeader"
import { Button } from "@/components/ui/button"
import { toast } from "@/hooks/use-toast"
import { delTour } from "@/apis/endpoints"
import { useQueryClient } from "@tanstack/react-query"



export type Tour = {
	_id: string
	name: string
	category: string
	location: string
	date: string
	tournamentImgURL: string
	price: string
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
