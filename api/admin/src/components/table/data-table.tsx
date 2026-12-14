import { ReactNode, useState } from "react"
import {
    ColumnDef, ColumnFiltersState, SortingState, VisibilityState, flexRender, getCoreRowModel,
    getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable,
} from "@tanstack/react-table"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { DataTablePagination } from "@/components/table/pagination"

/**
 * The one table every admin list uses: search, sortable columns, a column picker and pages.
 *   search   — the search box: give `column` to search one column, or leave it out to
 *              search every column (names, emails, plans…)
 *   toolbar  — buttons shown to the right of the search box
 *   empty    — what to say when there are no rows
 */
export function DataTable<TData, TValue>({ columns, data, search, toolbar, empty = "Nothing here yet.", pageSize = 10 }: {
    columns: ColumnDef<TData, TValue>[]
    data: TData[]
    search?: { column?: string, placeholder: string }
    toolbar?: ReactNode
    empty?: ReactNode
    pageSize?: number
}) {
    const [sorting, setSorting] = useState<SortingState>([])
    const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([])
    const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({})
    const [globalFilter, setGlobalFilter] = useState("")
    const table = useReactTable({
        data, columns,
        getCoreRowModel: getCoreRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
        onSortingChange: setSorting,
        onColumnFiltersChange: setColumnFilters,
        onColumnVisibilityChange: setColumnVisibility,
        onGlobalFilterChange: setGlobalFilter,
        globalFilterFn: "includesString",
        state: { sorting, columnFilters, columnVisibility, globalFilter },
        initialState: { pagination: { pageSize } },
    })
    const hideable = table.getAllColumns().filter(c => c.getCanHide() && c.columnDef.header)
    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
                {search && (
                    <Input
                        placeholder={search.placeholder}
                        value={search.column ? (table.getColumn(search.column)?.getFilterValue() as string) ?? "" : globalFilter}
                        onChange={e => search.column ? table.getColumn(search.column)?.setFilterValue(e.target.value) : setGlobalFilter(e.target.value)}
                        className="max-w-xs"
                        aria-label={search.placeholder}
                    />
                )}
                <div className="ml-auto flex flex-wrap items-center gap-2">
                    {toolbar}
                    {hideable.length > 3 && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild><Button variant="outline" size="sm" className="hidden md:inline-flex">Columns</Button></DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                {hideable.map(c => (
                                    <DropdownMenuCheckboxItem key={c.id} checked={c.getIsVisible()} onCheckedChange={v => c.toggleVisibility(!!v)}>
                                        {typeof c.columnDef.header === "string" ? c.columnDef.header : c.id}
                                    </DropdownMenuCheckboxItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                </div>
            </div>
            <div className="overflow-x-auto rounded-md border">
                <Table>
                    <TableHeader>
                        {table.getHeaderGroups().map(group => (
                            <TableRow key={group.id}>
                                {group.headers.map(h => <TableHead key={h.id}>{h.isPlaceholder ? null : flexRender(h.column.columnDef.header, h.getContext())}</TableHead>)}
                            </TableRow>
                        ))}
                    </TableHeader>
                    <TableBody>
                        {table.getRowModel().rows.length ? table.getRowModel().rows.map(row => (
                            <TableRow key={row.id}>
                                {row.getVisibleCells().map(cell => <TableCell key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>)}
                            </TableRow>
                        )) : (
                            <TableRow><TableCell colSpan={columns.length} className="h-24 text-center text-muted-foreground">{empty}</TableCell></TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>
            {table.getPageCount() > 1 && <DataTablePagination table={table} />}
        </div>
    )
}
