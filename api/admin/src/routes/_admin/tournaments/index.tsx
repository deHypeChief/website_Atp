import { useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ColumnDef } from '@tanstack/react-table'
import { Plus } from 'lucide-react'
import { getTournamentSummaries, type TournamentSummary } from '@/apis/endpoints'
import { Button } from '@/components/ui/button'
import { DataTable } from '@/components/table/data-table'
import { DataTableColumnHeader } from '@/components/table/tableHeader'
import { ErrorState, LoadingState, PageHeader, StatCard } from '@/components/page/page'
import { CreateTournament } from '@/features/tournaments/create-tournament'
import { StageBadge, levelName, naira, tournamentDate, tournamentLink } from '@/features/tournaments/stage'

export const Route = createFileRoute('/_admin/tournaments/')({ component: Tournaments })

const columns: ColumnDef<TournamentSummary>[] = [
  {
    id: 'name', accessorFn: t => `${t.name} ${t.location} ${levelName(t.category)}`,
    header: ({ column }) => <DataTableColumnHeader column={column} title="Tournament" />,
    cell: ({ row }) => <Link {...tournamentLink(row.original._id)} className="block min-w-[14rem]">
      <span className="font-medium hover:underline">{row.original.name}</span>
      <span className="block text-xs text-muted-foreground">{[levelName(row.original.category), row.original.location].filter(Boolean).join(' · ')}</span>
    </Link>,
    sortingFn: (a, b) => a.original.name.localeCompare(b.original.name),
  },
  {
    id: 'date', accessorFn: t => new Date(t.date).getTime(),
    header: ({ column }) => <DataTableColumnHeader column={column} title="Date" />,
    cell: ({ row }) => <span className="whitespace-nowrap text-sm">{tournamentDate(row.original.date)}</span>,
  },
  { id: 'stage', header: 'Stage', cell: ({ row }) => <StageBadge stage={row.original.stage} /> },
  { id: 'registered', header: 'Registered', cell: ({ row }) => <span className="tabular-nums">{row.original.registered}</span> },
  { id: 'results', header: 'Results in', cell: ({ row }) => row.original.matches ? <span className="tabular-nums">{row.original.results}/{row.original.matches}</span> : <span className="text-muted-foreground">—</span> },
  {
    id: 'registration', header: 'Registration',
    cell: ({ row }) => {
      const t = row.original
      if (t.stage === 'closed') return <span className="text-sm text-muted-foreground">Closed</span>
      return t.membersOnlyUntil ? <span className="text-sm">Premium only until {new Date(t.membersOnlyUntil).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span> : <span className="text-sm text-muted-foreground">Open to everyone</span>
    },
  },
  { id: 'fee', header: 'Entry', cell: ({ row }) => <span className="text-sm">{naira(row.original.price)}</span> },
]

/** Every tournament, newest first. Open one to run it from start to finish. */
function Tournaments() {
  const [creating, setCreating] = useState(false)
  const q = useQuery({ queryKey: ['tournaments'], queryFn: getTournamentSummaries })
  const list = q.data || []
  const count = (s: TournamentSummary['stage']) => list.filter(t => t.stage === s).length
  return (
    <>
      <PageHeader title="Tournaments" description="Open a tournament to run it from start to finish: registrations and check-in, the draw and results, live scores, then closing it and its champion card."
        actions={<Button onClick={() => setCreating(true)}><Plus className="mr-2 h-4 w-4" />Create tournament</Button>} />
      <CreateTournament open={creating} onOpenChange={setCreating} />
      {q.isLoading ? <LoadingState text="Loading tournaments…" /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard label="Upcoming" value={count('upcoming')} />
            <StatCard label="Underway" value={count('underway')} tone={count('underway') ? 'attention' : 'default'} />
            <StatCard label="Closed" value={count('closed')} />
          </div>
          <DataTable data={list} columns={columns} search={{ placeholder: 'Search tournaments…' }} empty="No tournaments yet. Create the first one." />
        </div>
      )}
    </>
  )
}
