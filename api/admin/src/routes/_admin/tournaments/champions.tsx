import { EmptyState, LoadingState, PageHeader } from '@/components/page/page'
import { getHonours } from '@/apis/endpoints'
import { HonourCard } from '@/features/tournaments/honour-card'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_admin/tournaments/champions')({ component: Champions })


/**
 * The championship archive on the website's Tournaments page ("Earned on court"). Closing a
 * tournament adds its card here with the champion's and finalist's names; add their photos and
 * the card appears on the website.
 */
function Champions() {
  const { data: honours = [], isLoading } = useQuery({ queryKey: ['honours'], queryFn: getHonours })
  return (
    <div className="space-y-6">
      <PageHeader title="Champions" description="The champion and finalist cards on the website's Tournaments page, newest first. Each tournament's card is also under its Close & champions tab." />
      {isLoading ? <LoadingState text="Loading champions…" />
        : !honours.length ? <EmptyState title="No champion cards yet." text="When you close a tournament (open it under Tournaments → Close & champions), its champion and finalist get a card here. Add both photos and it shows on the website." />
        : <div className="grid gap-5 lg:grid-cols-2">{honours.map(h => <HonourCard key={h.id} honour={h} />)}</div>}
      <p className="text-xs text-muted-foreground">The six cards from 2023 and 2024 are built into the website and aren't listed here.</p>
    </div>
  )
}

