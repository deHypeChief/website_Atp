import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ColumnDef } from '@tanstack/react-table'
import { getRankings } from '@/apis/endpoints'
import { DataTable } from '@/components/table/data-table'
import { ErrorState, LoadingState, PageHeader } from '@/components/page/page'
import { PlayerName } from '@/features/players/profile/player-profile'

export const Route = createFileRoute('/_admin/tournaments/rankings')({ component: Rankings })

type Ranking = { rank: number, userId: string, points: number, wins: number, losses: number, gamesPlayed: number, gameDifference: number, tournamentPoints: number, friendlyPoints: number, player?: { fullName?: string, username?: string, picture?: string } }

const columns: ColumnDef<Ranking>[] = [
  { id: 'rank', header: '#', cell: ({ row }) => <span className="font-semibold tabular-nums">{row.original.rank}</span> },
  {
    id: 'player', accessorFn: r => `${r.player?.fullName || ''} ${r.player?.username || ''}`, header: 'Player',
    cell: ({ row }) => <PlayerName id={row.original.userId} name={row.original.player?.fullName || row.original.player?.username || 'Player'} picture={row.original.player?.picture} />,
  },
  { id: 'points', header: 'Points', cell: ({ row }) => <span className="font-semibold tabular-nums">{row.original.points}</span> },
  { id: 'played', header: 'Played', cell: ({ row }) => <span className="tabular-nums">{row.original.gamesPlayed}</span> },
  { id: 'record', header: 'Won–lost', cell: ({ row }) => <span className="tabular-nums">{row.original.wins}–{row.original.losses}</span> },
  { id: 'diff', header: 'Game difference', cell: ({ row }) => <span className="tabular-nums">{row.original.gameDifference > 0 ? '+' : ''}{row.original.gameDifference}</span> },
  { id: 'split', header: 'Tournament / friendly points', cell: ({ row }) => <span className="text-sm text-muted-foreground tabular-nums">{row.original.tournamentPoints} / {row.original.friendlyPoints}</span> },
]

/** The player rankings, exactly as the website's leaderboard shows them. Read-only: they come from recorded results. */
function Rankings() {
  const q = useQuery({ queryKey: ['rankings'], queryFn: getRankings })
  return (
    <>
      <PageHeader title="Rankings" description="The leaderboard as players see it on the website, worked out from every completed tournament match and friendly. To change it, correct the match result." />
      {q.isLoading ? <LoadingState text="Working out the rankings…" /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : (
        <DataTable data={q.data || []} columns={columns} search={{ placeholder: 'Search players…' }} empty="No one has played a recorded match yet." pageSize={25} />
      )}
    </>
  )
}
