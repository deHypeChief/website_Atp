import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ColumnDef } from '@tanstack/react-table'
import { Download } from 'lucide-react'
import { getPayments, type PaymentRow } from '@/apis/endpoints'
import { Button } from '@/components/ui/button'
import { DataTable } from '@/components/table/data-table'
import { ErrorState, LoadingState, PageHeader, StatCard } from '@/components/page/page'
import { PlayerName } from '@/features/players/profile/player-profile'

export const Route = createFileRoute('/_admin/money/payments')({ component: Payments })

const naira = (n: number) => `₦${Math.round(n || 0).toLocaleString('en-NG')}`
const KIND: Record<PaymentRow['kind'], string> = { membership: 'Membership', renewal: 'Renewal', training: 'Training', tournament: 'Tournament', store: 'Store' }
const KINDS = [
  { id: 'all', label: 'Everything', keep: () => true },
  { id: 'membership', label: 'Memberships', keep: (p: PaymentRow) => p.kind === 'membership' || p.kind === 'renewal' },
  { id: 'training', label: 'Training', keep: (p: PaymentRow) => p.kind === 'training' },
  { id: 'tournament', label: 'Tournaments', keep: (p: PaymentRow) => p.kind === 'tournament' },
  { id: 'store', label: 'Store', keep: (p: PaymentRow) => p.kind === 'store' },
]
const startOf = (monthsBack: number) => { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); d.setMonth(d.getMonth() - monthsBack); return d }
const PERIODS = [
  { id: 'month', label: 'This month', from: () => startOf(0), to: () => null },
  { id: 'last', label: 'Last month', from: () => startOf(1), to: () => startOf(0) },
  { id: '3m', label: 'Last 3 months', from: () => startOf(2), to: () => null },
  { id: 'year', label: 'This year', from: () => new Date(new Date().getFullYear(), 0, 1), to: () => null },
  { id: 'all', label: 'All time', from: () => null, to: () => null },
]

const columns: ColumnDef<PaymentRow>[] = [
  { id: 'date', accessorFn: p => new Date(p.date).getTime(), header: 'Date', cell: ({ row }) => <span className="whitespace-nowrap text-sm">{new Date(row.original.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span> },
  {
    id: 'player', accessorFn: p => `${p.player?.name || ''} ${p.player?.email || ''} ${p.description} ${p.reference}`, header: 'Player',
    cell: ({ row }) => row.original.player ? <PlayerName id={row.original.player._id} name={row.original.player.name} sub={row.original.player.email} /> : <span className="text-muted-foreground">Deleted account</span>,
  },
  {
    id: 'what', header: 'For',
    cell: ({ row }) => <div className="min-w-[12rem]"><span className="mr-2 rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium">{KIND[row.original.kind]}</span>{row.original.description}{row.original.note && <p className="text-xs text-muted-foreground">{row.original.note}</p>}</div>,
  },
  { id: 'amount', accessorFn: p => p.amount, header: 'Amount', cell: ({ row }) => <span className={`whitespace-nowrap font-medium tabular-nums ${row.original.status !== 'paid' ? 'text-muted-foreground line-through' : ''}`}>{naira(row.original.amount)}</span> },
  {
    id: 'status', header: 'Status',
    cell: ({ row }) => row.original.status === 'paid' ? <span className="text-sm text-[#4d7a00] dark:text-[#a6e22e]">Paid</span> : <span className="text-sm text-red-600 dark:text-red-400">{row.original.status === 'failed' ? 'Failed' : 'Pending'}</span>,
  },
  { id: 'reference', header: 'Paystack reference', cell: ({ row }) => <code className="break-all text-xs text-muted-foreground">{row.original.reference || '—'}</code> },
]

/** CSV of the rows on screen, for the accountant. */
function download(rows: PaymentRow[], label: string) {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const lines = [['Date', 'Player', 'Email', 'Type', 'For', 'Amount (NGN)', 'Status', 'Reference', 'Note'].map(esc).join(',')]
  for (const p of rows) lines.push([new Date(p.date).toISOString().slice(0, 10), p.player?.name, p.player?.email, KIND[p.kind], p.description, p.amount, p.status, p.reference, p.note].map(esc).join(','))
  const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }))
  const a = document.createElement('a'); a.href = url; a.download = `ATP payments - ${label}.csv`; a.click(); URL.revokeObjectURL(url)
}

/** Every payment in one place: memberships, renewals, training, tournament entries and store orders. */
function Payments() {
  const q = useQuery({ queryKey: ['payments'], queryFn: getPayments })
  const [period, setPeriod] = useState('month')
  const [kind, setKind] = useState('all')
  const inPeriod = useMemo(() => {
    const p = PERIODS.find(x => x.id === period)!, from = p.from(), to = p.to()
    return (q.data || []).filter(r => { const t = new Date(r.date).getTime(); return (!from || t >= from.getTime()) && (!to || t < to.getTime()) })
  }, [q.data, period])
  const rows = inPeriod.filter(KINDS.find(k => k.id === kind)!.keep)
  const paid = rows.filter(r => r.status === 'paid')
  const totalFor = (keep: (p: PaymentRow) => boolean) => inPeriod.filter(r => r.status === 'paid' && keep(r)).reduce((n, r) => n + r.amount, 0)
  const label = `${PERIODS.find(x => x.id === period)!.label} - ${KINDS.find(k => k.id === kind)!.label}`
  return (
    <>
      <PageHeader title="Payments" description="Every payment: memberships and their renewals, training, tournament entries and store orders. Click a name to open the player."
        actions={<Button variant="outline" disabled={!rows.length} onClick={() => download(rows, label)}><Download className="mr-2 h-4 w-4" />Download CSV</Button>} />
      {q.isLoading ? <LoadingState text="Adding up payments…" /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Period">
            {PERIODS.map(p => <button key={p.id} aria-pressed={period === p.id} onClick={() => setPeriod(p.id)} className={`rounded-full border px-3 py-1.5 text-sm ${period === p.id ? 'border-foreground bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'}`}>{p.label}</button>)}
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <StatCard label="Received" value={naira(totalFor(() => true))} hint={`${inPeriod.filter(r => r.status === 'paid').length} payments`} />
            {KINDS.slice(1).map(k => <StatCard key={k.id} label={k.label} value={naira(totalFor(k.keep))} />)}
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Type">
            {KINDS.map(k => <button key={k.id} aria-pressed={kind === k.id} onClick={() => setKind(k.id)} className={`rounded-full border px-3 py-1.5 text-sm ${kind === k.id ? 'border-foreground bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'}`}>{k.label} <span className="ml-1 tabular-nums opacity-70">{inPeriod.filter(k.keep).length}</span></button>)}
          </div>
          <DataTable key={period + kind} data={rows} columns={columns} search={{ placeholder: 'Search player, item or reference…' }} empty="No payments in this period." pageSize={25} />
          {rows.length > paid.length && <p className="text-xs text-muted-foreground">Failed and pending payments are shown crossed out and aren't counted in the totals.</p>}
        </div>
      )}
    </>
  )
}
