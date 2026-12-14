import { ColumnDef, FilterFn } from "@tanstack/react-table"
import { format } from "date-fns"

interface Match {
    matchId: string;
    matchType: "1v1" | "2v2";
    totalParticipants: number;
    winners: string[]; // array of userIds or names
    createdAt: string | Date;
    tournament?: { id: string, name: string } | null;
    round?: string;
}

const arrayIncludesText: FilterFn<any> = (row, columnId, filterValue) => {
    const values = row.getValue(columnId) as string[] | undefined;
    if (!values || !Array.isArray(values)) return false;

    return values.some((val) =>
        val.toLowerCase().includes((filterValue as string).toLowerCase())
    );
};
export const columns: ColumnDef<Match>[] = [
    {
        accessorKey: "matchId",
        header: "Match ID",
    },
    {
        id: "competition",
        header: "Competition",
        cell: ({ row }) => row.original.tournament
            ? <span><span className="font-semibold">{row.original.round}</span> <span className="text-muted-foreground">· {row.original.tournament.name}</span></span>
            : <span className="text-muted-foreground">Friendly</span>,
    },
    {
        accessorKey: "matchType",
        header: "Match Type",
    },
    {
        accessorKey: "totalParticipants",
        header: "Total Participants",
    },
    {
        id: "winners",
        accessorKey: "winners",
        header: "Winners",
        filterFn: arrayIncludesText,
        cell: ({ row }) => {
            const winners = row?.original?.winners;
            return winners && winners.length
                ? winners.join(", ")
                : "None";
        }
    },
    {
        accessorKey: "createdAt",
        header: "Created At",
        cell: ({ row }) => {
            const date = new Date(row?.original?.createdAt);
            return format(date, "dd MMM yyyy, HH:mm");
        }
    }
]