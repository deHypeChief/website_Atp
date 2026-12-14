import { ReactNode, useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import {
  AlertTriangle, ArrowDownRight, ArrowUpRight, CalendarClock, Download, Dumbbell, Minus, RefreshCw,
  Search, ShoppingBag, Trophy, UserCheck, Users, Wallet, X,
} from 'lucide-react'
import { PageHeader } from '@/components/page/page'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartConfig, ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { getAnalytics, getSignupList, getTournamentRegistrants } from '@/apis/endpoints'
import '@/assets/style/routes/analytics.css'

export const Route = createFileRoute('/_admin/reports')({
  component: () => <Analytics />,
})

/* ---------- Types (mirror GET /admin/analytics) ---------- */
type Series = { key: string; label: string; count: number }
type Stream = 'membership' | 'training' | 'tournaments' | 'store'
type RevenueRow = { key: string; label: string } & Record<Stream, number>
type TournamentRow = { id: string; name: string; category: string; location: string; date: string; time?: string; fee: number; registrations: number; checkedIn: number; registrationsInRange: number; revenue: number; status: 'upcoming' | 'past' }
type AnalyticsData = {
  range: { from: string; to: string; prevFrom: string; prevTo: string; granularity: 'day' | 'week' | 'month' }
  generatedAt: string
  kpis: {
    users: { total: number; new: number; prevNew: number }
    members: { active: number; share: number }
    training: { active: number }
    coached: { players: number; waiting: number }
    registrations: { inRange: number; prev: number }
    revenue: { total: number; prev: number }
  }
  signups: { series: Series[]; bySource: { email: number; google: number }; withPhone: number }
  membership: { byPlan: { plan: string; active: number }[]; active: number; free: number; lapsed: number; autoRenewOn: number; newInRange: number; renewalsPaid: number; renewalsFailed: number; expiringSoon: { name: string; email: string; plan: string; endDate: string; autoRenew: boolean }[] }
  training: { byPackage: { slug: string; name: string; active: number }[]; active: number; lapsed: number; newInRange: number }
  coaches: { assignedPlayers: number; pending: number; orphaned: number; waiting: { name: string; email: string; phone: string; package: string }[]; perCoach: { id: string; name: string; level: string; image: string; rating: number; assigned: number; activeTraining: number }[] }
  tournaments: { list: TournamentRow[]; registrationsInRange: number; series: Series[] }
  revenue: { total: number; prevTotal: number; byStream: Record<Stream, number>; prevByStream: Record<Stream, number>; series: RevenueRow[] }
  store: { paidOrdersInRange: number; revenueInRange: number; byStatus: Record<string, number>; topProducts: { name: string; quantity: number; revenue: number }[] }
  community: { newsletter: { total: number; newInRange: number }; publishedTopics: number; commentsInRange: number; engagement: { items: number; responses: number }; customMatches: Record<string, number> }
}
type Registrant = { name: string; username: string; email: string; phone: string; level: string; registeredAt: string; code: string; checkedIn: boolean; medal: string; member: string; signedUpAt?: string | null; paid?: number | null; reference?: string }

/* ---------- Formatting ---------- */
const DAY = 86_400_000
const nf = new Intl.NumberFormat('en-NG')
const num = (n: number) => nf.format(Math.round(n || 0))
const naira = (n: number) => `₦${num(n)}`
const nairaCompact = (n: number) => {
  const v = Math.abs(n || 0)
  if (v >= 1_000_000) return `₦${(n / 1_000_000).toFixed(v >= 10_000_000 ? 0 : 1).replace(/\.0$/, '')}M`
  if (v >= 1_000) return `₦${(n / 1_000).toFixed(v >= 100_000 ? 0 : 1).replace(/\.0$/, '')}K`
  return `₦${num(n)}`
}
const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0)
const shortDate = (d: string) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s)

const PRESETS = [
  { id: '7d', label: '7 days', days: 7 },
  { id: '30d', label: '30 days', days: 30 },
  { id: '90d', label: '90 days', days: 90 },
  { id: '12m', label: '12 months', days: 365 },
] as const
type PresetId = typeof PRESETS[number]['id']

const STREAMS: { key: Stream; label: string }[] = [
  { key: 'membership', label: 'Membership' },
  { key: 'training', label: 'Training' },
  { key: 'tournaments', label: 'Tournaments' },
  { key: 'store', label: 'Store' },
]
// Categorical slots in fixed order (validated for the admin's dark and light surfaces).
const revenueConfig = {
  membership: { label: 'Membership', color: 'var(--viz-1)' },
  training: { label: 'Training', color: 'var(--viz-2)' },
  tournaments: { label: 'Tournaments', color: 'var(--viz-3)' },
  store: { label: 'Store', color: 'var(--viz-4)' },
} satisfies ChartConfig
const signupConfig = { count: { label: 'Sign-ups', color: 'var(--viz-1)' } } satisfies ChartConfig
const registrationConfig = { count: { label: 'Registrations', color: 'var(--viz-1)' } } satisfies ChartConfig

/* ---------- CSV ---------- */
function downloadCsv(filename: string, rows: (string | number)[][]) {
  const escape = (v: string | number) => {
    const s = String(v ?? '')
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const blob = new Blob(['﻿' + rows.map(r => r.map(escape).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = filename; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/* ====================================================================== */

function Analytics() {
  const [preset, setPreset] = useState<PresetId>('30d')
  const range = useMemo(() => {
    const days = PRESETS.find(p => p.id === preset)!.days
    const to = new Date()
    return { from: new Date(to.getTime() - days * DAY).toISOString(), to: to.toISOString(), days }
  }, [preset])
  const query = useQuery<AnalyticsData>({ queryKey: ['analytics', preset], queryFn: async () => { const d = await getAnalytics(range); if (!d?.range) throw new Error('The reports came back incomplete.'); return d }, staleTime: 60_000 })
  const [openTournament, setOpenTournament] = useState<TournamentRow | null>(null)
  const data = query.data
  const periodLabel = `previous ${PRESETS.find(p => p.id === preset)!.label}`

  const [exporting, setExporting] = useState(false)
  const exportSummary = async () => {
    if (!data) return
    setExporting(true)
    // The people behind the numbers: each tournament's paid players, and every new sign-up with
    // whether they've paid for each tournament. Fetched now so the file matches the database.
    let people: (string | number)[][] = []
    try {
      const [regs, signups] = await Promise.all([
        Promise.all(data.tournaments.list.map(t => getTournamentRegistrants(t.id).then(r => ({ t, r })))),
        getSignupList({ from: data.range.from, to: data.range.to }),
      ])
      for (const { t, r } of regs) {
        people.push([], [`Paid registrations: ${t.name} (${shortDate(t.date)})`, `${r.registrants.length} players`],
          ['Name', 'Username', 'Email', 'Phone', 'Level', 'Signed up', 'Registered', 'Paid', 'Ticket', 'Paystack reference', 'Checked in'],
          ...r.registrants.map((p: Registrant) => [p.name, p.username, p.email, p.phone, p.level, p.signedUpAt ? shortDate(p.signedUpAt) : '', shortDate(p.registeredAt), p.paid ?? '', p.code, p.reference || '', p.checkedIn ? 'Yes' : 'No']))
      }
      const tours = data.tournaments.list
      people.push([], ['New sign-ups in range', `${signups.players.length} players`],
        ['Name', 'Username', 'Email', 'Phone', 'Level', 'Signed up', ...tours.map(t => `${t.name} (${shortDate(t.date)})`)],
        ...signups.players.map(p => [p.name, p.username, p.email, p.phone, p.level, shortDate(p.signedUpAt),
          ...tours.map(t => { const e = p.entries.find(x => x.tournamentId === t.id); return e ? `Paid (ticket ${e.code})` : 'Not paid' })]))
    } catch {
      people = [[], ['Player lists could not be loaded. Try the export again.']]
    } finally {
      setExporting(false)
    }
    const rows: (string | number)[][] = [
      ['ATP analytics', `${shortDate(data.range.from)} to ${shortDate(data.range.to)}`],
      [],
      ['Players', 'Value'],
      ['Total players', data.kpis.users.total], ['New sign-ups in range', data.kpis.users.new], ['New sign-ups previous period', data.kpis.users.prevNew],
      ['Signed up with Google', data.signups.bySource.google], ['Signed up with email', data.signups.bySource.email], ['Players with a phone number', data.signups.withPhone],
      [],
      ['Membership', 'Players'],
      ...data.membership.byPlan.map(p => [`Active ${p.plan}`, p.active]),
      ['Active members (all plans)', data.membership.active], ['Lapsed members', data.membership.lapsed], ['Free players', data.membership.free],
      ['Auto-renew on', data.membership.autoRenewOn], ['New memberships in range', data.membership.newInRange], ['Renewals paid in range', data.membership.renewalsPaid], ['Renewals failed in range', data.membership.renewalsFailed],
      [],
      ['Training package', 'Active players'],
      ...data.training.byPackage.map(p => [p.name, p.active]),
      [],
      ['Coach', 'Level', 'Assigned players', 'With active training'],
      ...data.coaches.perCoach.map(c => [c.name, c.level, c.assigned, c.activeTraining]),
      ['Players waiting for a coach', data.coaches.waiting.length], ['Pending assignments', data.coaches.pending],
      [],
      ['Tournament', 'Date', 'Status', 'Registrations', 'Checked in', 'Entry fee', 'Revenue'],
      ...data.tournaments.list.map(t => [t.name, shortDate(t.date), t.status, t.registrations, t.checkedIn, t.fee, t.revenue]),
      [],
      ['Revenue stream', 'This period', 'Previous period'],
      ...STREAMS.map(s => [s.label, data.revenue.byStream[s.key], data.revenue.prevByStream[s.key]]),
      ['Total', data.revenue.total, data.revenue.prevTotal],
      ...people,
    ]
    downloadCsv(`atp-analytics-${data.range.from.slice(0, 10)}-to-${data.range.to.slice(0, 10)}.csv`, rows)
  }

  return (
    <div className="analytics">
      <PageHeader title="Reports" description="Players, memberships, coaching, tournaments and revenue in one place" actions={<><button className="vzButton" onClick={exportSummary} disabled={!data || exporting}><Download size={16} />{exporting ? 'Preparing…' : 'Export CSV'}</button></>} />

      {/* Filters: one row, above everything they scope. */}
      <div className="vzFilters" role="group" aria-label="Date range">
        <div className="vzSegment">
          {PRESETS.map(p => <button key={p.id} className={p.id === preset ? 'active' : ''} aria-pressed={p.id === preset} onClick={() => setPreset(p.id)}>{p.label}</button>)}
        </div>
        {data && <p className="vzRangeNote">{shortDate(data.range.from)} – {shortDate(data.range.to)} · compared with the {periodLabel}</p>}
        <button className="vzIconButton" onClick={() => query.refetch()} aria-label="Refresh" disabled={query.isFetching}><RefreshCw size={16} className={query.isFetching ? 'spin' : ''} /></button>
      </div>

      {query.isLoading ? <LoadingState /> : query.isError || !data ? (
        <Card className="vzState"><AlertTriangle /><h3>Analytics couldn’t load.</h3><p>{(query.error as Error)?.message || 'Please try again.'}</p><button className="vzButton" onClick={() => query.refetch()}>Try again</button></Card>
      ) : (
        <div className="vzBody">
          {/* ---------- KPI row ---------- */}
          <section className="vzKpis">
            <Kpi icon={<Users size={16} />} label="Players" value={num(data.kpis.users.total)} sub={`${num(data.kpis.users.new)} new in this period`} delta={[data.kpis.users.new, data.kpis.users.prevNew]} deltaLabel="new sign-ups" />
            <Kpi icon={<UserCheck size={16} />} label="Active members" value={num(data.kpis.members.active)} sub={`${pct(data.kpis.members.active, data.kpis.users.total)}% of all players`} />
            <Kpi icon={<Dumbbell size={16} />} label="In training" value={num(data.kpis.training.active)} sub={`${num(data.training.newInRange)} new plans this period`} />
            <Kpi icon={<UserCheck size={16} />} label="Players with a coach" value={num(data.kpis.coached.players)} sub={data.kpis.coached.waiting ? `${data.kpis.coached.waiting} paying players waiting` : 'Nobody waiting for a coach'} warn={data.kpis.coached.waiting > 0} />
            <Kpi icon={<Trophy size={16} />} label="Tournament registrations" value={num(data.kpis.registrations.inRange)} sub="this period" delta={[data.kpis.registrations.inRange, data.kpis.registrations.prev]} />
            <Kpi icon={<Wallet size={16} />} label="Revenue" value={nairaCompact(data.kpis.revenue.total)} sub={naira(data.kpis.revenue.total)} delta={[data.kpis.revenue.total, data.kpis.revenue.prev]} />
          </section>

          {/* ---------- Sign-ups ---------- */}
          <section className="vzGrid vzGrid-2-1">
            <ChartCard title="Sign-ups" description={`New player accounts per ${data.range.granularity}`} table={
              <SimpleTable head={['Period', 'Sign-ups']} rows={data.signups.series.filter(r => r.count).map(r => [r.label, num(r.count)])} empty="No sign-ups in this period." />
            }>
              <ChartContainer config={signupConfig} className="vzChart">
                <AreaChart data={data.signups.series} margin={{ left: 0, right: 12, top: 8 }}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={32} />
                  <ChartTooltip cursor={{ strokeWidth: 1 }} content={<ChartTooltipContent indicator="line" />} />
                  <Area dataKey="count" type="monotone" stroke="var(--color-count)" strokeWidth={2} fill="var(--color-count)" fillOpacity={0.1} activeDot={{ r: 4, strokeWidth: 2, stroke: 'hsl(var(--card))' }} />
                </AreaChart>
              </ChartContainer>
            </ChartCard>

            <Card>
              <CardHeader><CardTitle className="vzCardTitle">Who is signing up</CardTitle><CardDescription>All players to date</CardDescription></CardHeader>
              <CardContent className="vzStack">
                <MeterList rows={[
                  { label: 'Email and password', value: data.signups.bySource.email, total: data.kpis.users.total },
                  { label: 'Google', value: data.signups.bySource.google, total: data.kpis.users.total },
                  { label: 'Added a phone number', value: data.signups.withPhone, total: data.kpis.users.total },
                ]} />
                <div className="vzMiniStats">
                  <MiniStat label="Newsletter subscribers" value={num(data.community.newsletter.total)} note={`+${num(data.community.newsletter.newInRange)} this period`} />
                  <MiniStat label="Free players" value={num(data.membership.free)} note="no paid membership yet" />
                </div>
              </CardContent>
            </Card>
          </section>

          {/* ---------- Revenue ---------- */}
          <section className="vzGrid vzGrid-2-1">
            <ChartCard title="Revenue" description={`Confirmed payments per ${data.range.granularity}, by stream`} table={
              <SimpleTable head={['Period', ...STREAMS.map(s => s.label), 'Total']} rows={data.revenue.series.filter(r => STREAMS.some(s => r[s.key])).map(r => [r.label, ...STREAMS.map(s => naira(r[s.key])), naira(STREAMS.reduce((a, s) => a + r[s.key], 0))])} empty="No payments in this period." />
            }>
              <ChartContainer config={revenueConfig} className="vzChart">
                <BarChart data={data.revenue.series} margin={{ left: 0, right: 12, top: 8 }}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} />
                  <YAxis tickLine={false} axisLine={false} width={52} tickFormatter={v => nairaCompact(Number(v))} />
                  <ChartTooltip cursor={{ fill: 'hsl(var(--muted))', opacity: 0.4 }} content={<ChartTooltipContent formatter={(value, name) => <span className="vzTipRow"><span>{revenueConfig[name as Stream]?.label}</span><b>{naira(Number(value))}</b></span>} />} />
                  <ChartLegend content={<ChartLegendContent />} />
                  {STREAMS.map((s, i) => (
                    <Bar key={s.key} dataKey={s.key} stackId="revenue" fill={`var(--color-${s.key})`} maxBarSize={24}
                      stroke="hsl(var(--card))" strokeWidth={2} radius={i === STREAMS.length - 1 ? [4, 4, 0, 0] : 0} />
                  ))}
                </BarChart>
              </ChartContainer>
            </ChartCard>

            <Card>
              <CardHeader><CardTitle className="vzCardTitle">By stream</CardTitle><CardDescription>This period, against the {periodLabel}</CardDescription></CardHeader>
              <CardContent>
                <ul className="vzStreams">
                  {[...STREAMS].sort((a, b) => data.revenue.byStream[b.key] - data.revenue.byStream[a.key]).map(s => {
                    const now = data.revenue.byStream[s.key], before = data.revenue.prevByStream[s.key]
                    const max = Math.max(...STREAMS.map(x => data.revenue.byStream[x.key]), 1)
                    return <li key={s.key}>
                      <div className="vzStreamHead"><span><i style={{ background: `var(--viz-${STREAMS.findIndex(x => x.key === s.key) + 1})` }} />{s.label}</span><b>{naira(now)}</b></div>
                      <div className="vzTrack"><span style={{ width: `${(now / max) * 100}%`, background: `var(--viz-${STREAMS.findIndex(x => x.key === s.key) + 1})` }} /></div>
                      <Delta now={now} before={before} compact />
                    </li>
                  })}
                </ul>
                <p className="vzFootnote">Membership and training come from payments confirmed by Paystack, including auto-renewals. Tournaments are registrations × entry fee. Store is paid orders.</p>
              </CardContent>
            </Card>
          </section>

          {/* ---------- Membership ---------- */}
          <section className="vzGrid vzGrid-1-1">
            <Card>
              <CardHeader><CardTitle className="vzCardTitle">Membership plans</CardTitle><CardDescription>Players with an active paid membership, today</CardDescription></CardHeader>
              <CardContent className="vzStack">
                <RankedBars rows={data.membership.byPlan.map(p => ({ label: cap(p.plan), value: p.active }))} format={num} />
                <div>
                  <p className="vzLabel">All players by membership status</p>
                  <SegmentedBar parts={[
                    { label: 'Active', value: data.membership.active, color: 'var(--viz-1)' },
                    { label: 'Lapsed', value: data.membership.lapsed, color: 'var(--viz-2)' },
                    { label: 'Free', value: data.membership.free, color: 'var(--viz-muted)' },
                  ]} />
                </div>
                <div className="vzMiniStats vzMiniStats-4">
                  <MiniStat label="New memberships" value={num(data.membership.newInRange)} note="this period" />
                  <MiniStat label="Renewals paid" value={num(data.membership.renewalsPaid)} note="this period" />
                  <MiniStat label="Renewals failed" value={num(data.membership.renewalsFailed)} note="card declined" warn={data.membership.renewalsFailed > 0} />
                  <MiniStat label="Auto-renew on" value={num(data.membership.autoRenewOn)} note={`of ${num(data.membership.active)} active`} />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="vzCardHeadRow">
                <div><CardTitle className="vzCardTitle">Memberships ending in 14 days</CardTitle><CardDescription>Players to remind before they lapse</CardDescription></div>
                {data.membership.expiringSoon.length > 0 && <button className="vzButton vzButtonGhost" onClick={() => downloadCsv('atp-memberships-ending-soon.csv', [['Name', 'Email', 'Plan', 'Ends', 'Auto-renew'], ...data.membership.expiringSoon.map(r => [r.name, r.email, r.plan, shortDate(r.endDate), r.autoRenew ? 'On' : 'Off'])])}><Download size={14} />CSV</button>}
              </CardHeader>
              <CardContent>
                {data.membership.expiringSoon.length ? (
                  <div className="vzTableWrap">
                    <Table>
                      <TableHeader><TableRow><TableHead>Player</TableHead><TableHead>Plan</TableHead><TableHead>Ends</TableHead><TableHead>Auto-renew</TableHead></TableRow></TableHeader>
                      <TableBody>{data.membership.expiringSoon.map(r => (
                        <TableRow key={r.email + r.endDate}>
                          <TableCell><div className="vzPerson"><b>{r.name}</b><span>{r.email}</span></div></TableCell>
                          <TableCell>{cap(r.plan)}</TableCell>
                          <TableCell>{shortDate(r.endDate)}</TableCell>
                          <TableCell><StatusPill ok={r.autoRenew} on="On" off="Off" /></TableCell>
                        </TableRow>
                      ))}</TableBody>
                    </Table>
                  </div>
                ) : <EmptyNote icon={<CalendarClock size={18} />} text="No memberships end in the next 14 days." />}
              </CardContent>
            </Card>
          </section>

          {/* ---------- Training & coaches ---------- */}
          <section className="vzGrid vzGrid-1-1">
            <Card>
              <CardHeader><CardTitle className="vzCardTitle">Training packages</CardTitle><CardDescription>Players with an active training plan, today</CardDescription></CardHeader>
              <CardContent className="vzStack">
                <RankedBars rows={data.training.byPackage.map(p => ({ label: p.name, value: p.active }))} format={num} />
                <div className="vzMiniStats vzMiniStats-3">
                  <MiniStat label="In training" value={num(data.training.active)} note="active plans" />
                  <MiniStat label="New plans" value={num(data.training.newInRange)} note="this period" />
                  <MiniStat label="Lapsed" value={num(data.training.lapsed)} note="plan ended" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="vzCardTitle">Coach load</CardTitle><CardDescription>Players assigned to each coach, and how many are in active training</CardDescription></CardHeader>
              <CardContent className="vzStack">
                <ul className="vzCoaches">
                  {data.coaches.perCoach.map(c => {
                    const max = Math.max(...data.coaches.perCoach.map(x => x.assigned), 1)
                    return <li key={c.id}>
                      {c.image ? <img src={c.image} alt="" /> : <span className="vzAvatar">{c.name.replace(/^Coach\s+/i, '')[0]}</span>}
                      <div>
                        <div className="vzStreamHead"><span>{c.name}<small>{cap(c.level || '')}</small></span><b>{num(c.assigned)}</b></div>
                        <div className="vzTrack"><span style={{ width: `${(c.assigned / max) * 100}%`, background: 'var(--viz-1)' }} /></div>
                        <p className="vzMuted">{c.assigned ? `${num(c.activeTraining)} in active training` : 'No players assigned yet'}</p>
                      </div>
                    </li>
                  })}
                </ul>
                <div className="vzMiniStats vzMiniStats-3">
                  <MiniStat label="Coached players" value={num(data.coaches.assignedPlayers)} note="assigned a coach" />
                  <MiniStat label="Pending" value={num(data.coaches.pending)} note="assignment not finished" warn={data.coaches.pending > 0} />
                  <MiniStat label="Deleted coach" value={num(data.coaches.orphaned)} note="need reassigning" warn={data.coaches.orphaned > 0} />
                </div>
              </CardContent>
            </Card>
          </section>

          {data.coaches.waiting.length > 0 && (
            <Card className="vzAlertCard">
              <CardHeader className="vzCardHeadRow">
                <div><CardTitle className="vzCardTitle"><AlertTriangle size={16} />Paying for training, no coach yet</CardTitle><CardDescription>These players have an active training plan but no assigned coach. Assign them in Coaches.</CardDescription></div>
                <button className="vzButton vzButtonGhost" onClick={() => downloadCsv('atp-players-waiting-for-a-coach.csv', [['Name', 'Email', 'Phone', 'Package'], ...data.coaches.waiting.map(r => [r.name, r.email, r.phone, r.package])])}><Download size={14} />CSV</button>
              </CardHeader>
              <CardContent>
                <div className="vzTableWrap">
                  <Table>
                    <TableHeader><TableRow><TableHead>Player</TableHead><TableHead>Phone</TableHead><TableHead>Package</TableHead></TableRow></TableHeader>
                    <TableBody>{data.coaches.waiting.map(r => (
                      <TableRow key={r.email}><TableCell><div className="vzPerson"><b>{r.name}</b><span>{r.email}</span></div></TableCell><TableCell>{r.phone || '—'}</TableCell><TableCell>{r.package}</TableCell></TableRow>
                    ))}</TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          )}

          {/* ---------- Tournaments ---------- */}
          <section className="vzGrid vzGrid-2-1">
            <Card>
              <CardHeader><CardTitle className="vzCardTitle">Tournaments</CardTitle><CardDescription>Every tournament with its registrations. Select one to see who registered.</CardDescription></CardHeader>
              <CardContent>
                {data.tournaments.list.length ? (
                  <div className="vzTableWrap vzTableTall">
                    <Table>
                      <TableHeader><TableRow><TableHead>Tournament</TableHead><TableHead>Date</TableHead><TableHead className="vzNum">Registered</TableHead><TableHead className="vzNum">Checked in</TableHead><TableHead className="vzNum">Revenue</TableHead><TableHead /></TableRow></TableHeader>
                      <TableBody>{data.tournaments.list.map(t => (
                        <TableRow key={t.id} className="vzClickRow" onClick={() => setOpenTournament(t)}>
                          <TableCell><div className="vzPerson"><b>{t.name}</b><span>{t.category} · {t.location}</span></div></TableCell>
                          <TableCell><div className="vzPerson"><b>{shortDate(t.date)}</b><span><StatusPill ok={t.status === 'upcoming'} on="Upcoming" off="Past" /></span></div></TableCell>
                          <TableCell className="vzNum"><div className="vzPerson vzNumStack"><b>{num(t.registrations)}</b>{t.registrationsInRange > 0 && <span>+{num(t.registrationsInRange)} this period</span>}</div></TableCell>
                          <TableCell className="vzNum">{num(t.checkedIn)}</TableCell>
                          <TableCell className="vzNum">{naira(t.revenue)}</TableCell>
                          <TableCell className="vzNum"><button className="vzLinkButton" onClick={e => { e.stopPropagation(); setOpenTournament(t) }}>Players</button></TableCell>
                        </TableRow>
                      ))}</TableBody>
                    </Table>
                  </div>
                ) : <EmptyNote icon={<Trophy size={18} />} text="No tournaments yet." />}
              </CardContent>
            </Card>

            <ChartCard title="Registrations" description={`Tournament sign-ups per ${data.range.granularity}, all tournaments`} table={
              <SimpleTable head={['Period', 'Registrations']} rows={data.tournaments.series.filter(r => r.count).map(r => [r.label, num(r.count)])} empty="No registrations in this period." />
            }>
              <ChartContainer config={registrationConfig} className="vzChart vzChartShort">
                <BarChart data={data.tournaments.series} margin={{ left: 0, right: 8, top: 8 }}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={28} />
                  <ChartTooltip cursor={{ fill: 'hsl(var(--muted))', opacity: 0.4 }} content={<ChartTooltipContent />} />
                  <Bar dataKey="count" fill="var(--color-count)" maxBarSize={24} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ChartContainer>
            </ChartCard>
          </section>

          {/* ---------- Store & community ---------- */}
          <section className="vzGrid vzGrid-1-1">
            <Card>
              <CardHeader><CardTitle className="vzCardTitle"><ShoppingBag size={16} />Store</CardTitle><CardDescription>ATP ROYALE orders</CardDescription></CardHeader>
              <CardContent className="vzStack">
                <div className="vzMiniStats vzMiniStats-3">
                  <MiniStat label="Paid orders" value={num(data.store.paidOrdersInRange)} note="this period" />
                  <MiniStat label="Store revenue" value={nairaCompact(data.store.revenueInRange)} note="this period" />
                  <MiniStat label="To fulfil" value={num((data.store.byStatus['Processing'] || 0) + (data.store.byStatus['Shipped'] || 0))} note="processing or shipped" />
                </div>
                {data.store.topProducts.length ? <>
                  <p className="vzLabel">Best sellers this period</p>
                  <RankedBars rows={data.store.topProducts.map(p => ({ label: p.name, value: p.revenue, note: `${num(p.quantity)} sold` }))} format={nairaCompact} />
                </> : <EmptyNote icon={<ShoppingBag size={18} />} text="No store sales in this period." />}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="vzCardTitle">Community</CardTitle><CardDescription>Clubhouse, quizzes and friendly matches</CardDescription></CardHeader>
              <CardContent>
                <div className="vzMiniStats vzMiniStats-2">
                  <MiniStat label="Clubhouse comments" value={num(data.community.commentsInRange)} note="this period" />
                  <MiniStat label="Published topics" value={num(data.community.publishedTopics)} note="all time" />
                  <MiniStat label="Quiz & poll answers" value={num(data.community.engagement.responses)} note={`across ${num(data.community.engagement.items)} quizzes and polls`} />
                  <MiniStat label="Friendly matches" value={num(Object.values(data.community.customMatches).reduce((a, b) => a + b, 0))} note={['active', 'completed', 'draft'].filter(k => data.community.customMatches[k]).map(k => `${data.community.customMatches[k]} ${k}`).join(' · ') || 'none yet'} />
                </div>
              </CardContent>
            </Card>
          </section>

          <p className="vzFootnote vzUpdated">Updated {new Date(data.generatedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}. “Today” figures (memberships, training, coaches) reflect the current state; “this period” figures follow the date range.</p>
        </div>
      )}

      <RegistrantsDialog tournament={openTournament} onClose={() => setOpenTournament(null)} />
    </div>
  )
}

/* ---------- Pieces ---------- */

function Kpi({ icon, label, value, sub, delta, deltaLabel, warn }: { icon: ReactNode; label: string; value: string; sub: string; delta?: [number, number]; deltaLabel?: string; warn?: boolean }) {
  return (
    <Card className={`vzKpi ${warn ? 'isWarn' : ''}`}>
      <div className="vzKpiHead"><span>{label}</span>{icon}</div>
      <strong>{value}</strong>
      <p className="vzKpiSub">{warn && <AlertTriangle size={13} />}{sub}</p>
      {delta && <Delta now={delta[0]} before={delta[1]} label={deltaLabel} />}
    </Card>
  )
}

function Delta({ now, before, label, compact }: { now: number; before: number; label?: string; compact?: boolean }) {
  if (!before && !now) return <p className="vzDelta isFlat"><Minus size={13} />No change</p>
  if (!before) return <p className="vzDelta isFlat"><Minus size={13} />Nothing to compare with{label && !compact ? ` (${label})` : ''}</p>
  const change = Math.round(((now - before) / before) * 100)
  const cls = change > 0 ? 'isUp' : change < 0 ? 'isDown' : 'isFlat'
  const Icon = change > 0 ? ArrowUpRight : change < 0 ? ArrowDownRight : Minus
  return <p className={`vzDelta ${cls}`}><Icon size={13} />{change > 0 ? '+' : ''}{change}% {compact ? 'vs before' : 'vs previous period'}</p>
}

function ChartCard({ title, description, children, table }: { title: string; description: string; children: ReactNode; table: ReactNode }) {
  const [view, setView] = useState<'chart' | 'table'>('chart')
  return (
    <Card>
      <CardHeader className="vzCardHeadRow">
        <div><CardTitle className="vzCardTitle">{title}</CardTitle><CardDescription>{description}</CardDescription></div>
        <div className="vzSegment vzSegmentSmall" role="group" aria-label={`${title} view`}>
          <button className={view === 'chart' ? 'active' : ''} aria-pressed={view === 'chart'} onClick={() => setView('chart')}>Chart</button>
          <button className={view === 'table' ? 'active' : ''} aria-pressed={view === 'table'} onClick={() => setView('table')}>Table</button>
        </div>
      </CardHeader>
      <CardContent>{view === 'chart' ? children : table}</CardContent>
    </Card>
  )
}

function SimpleTable({ head, rows, empty }: { head: string[]; rows: (string | number)[][]; empty: string }) {
  if (!rows.length) return <EmptyNote text={empty} />
  return (
    <div className="vzTableWrap vzTableTall">
      <Table>
        <TableHeader><TableRow>{head.map((h, i) => <TableHead key={h} className={i ? 'vzNum' : ''}>{h}</TableHead>)}</TableRow></TableHeader>
        <TableBody>{rows.map((r, i) => <TableRow key={i}>{r.map((c, j) => <TableCell key={j} className={j ? 'vzNum' : ''}>{c}</TableCell>)}</TableRow>)}</TableBody>
      </Table>
    </div>
  )
}

/** Ranked horizontal bars, one hue, each with its figure at the end. */
function RankedBars({ rows, format }: { rows: { label: string; value: number; note?: string }[]; format: (n: number) => string }) {
  const max = Math.max(...rows.map(r => r.value), 1)
  if (!rows.length) return <EmptyNote text="Nothing to show yet." />
  return (
    <ul className="vzRanked">
      {rows.map(r => (
        <li key={r.label} title={`${r.label}: ${format(r.value)}`}>
          <span className="vzRankedLabel">{r.label}{r.note && <small>{r.note}</small>}</span>
          <span className="vzTrack"><span style={{ width: `${(r.value / max) * 100}%`, background: 'var(--viz-1)' }} /></span>
          <b>{format(r.value)}</b>
        </li>
      ))}
    </ul>
  )
}

/** Ratios against a whole: name, bar, figure and share. */
function MeterList({ rows }: { rows: { label: string; value: number; total: number }[] }) {
  return (
    <ul className="vzRanked">
      {rows.map(r => (
        <li key={r.label}>
          <span className="vzRankedLabel">{r.label}</span>
          <span className="vzTrack"><span style={{ width: `${pct(r.value, r.total)}%`, background: 'var(--viz-1)' }} /></span>
          <b>{num(r.value)} <small>{pct(r.value, r.total)}%</small></b>
        </li>
      ))}
    </ul>
  )
}

/** One whole split into a few parts, with a legend that names them. */
function SegmentedBar({ parts }: { parts: { label: string; value: number; color: string }[] }) {
  const total = parts.reduce((a, p) => a + p.value, 0)
  return (
    <div className="vzSegmented">
      <div className="vzSegBar" role="img" aria-label={parts.map(p => `${p.label} ${p.value}`).join(', ')}>
        {total ? parts.filter(p => p.value).map(p => <span key={p.label} style={{ flex: p.value, background: p.color }} title={`${p.label}: ${num(p.value)} (${pct(p.value, total)}%)`} />) : <span style={{ flex: 1, background: 'var(--viz-muted)' }} />}
      </div>
      <ul className="vzLegend">{parts.map(p => <li key={p.label}><i style={{ background: p.color }} />{p.label}<b>{num(p.value)}</b><small>{pct(p.value, total)}%</small></li>)}</ul>
    </div>
  )
}

function MiniStat({ label, value, note, warn }: { label: string; value: string; note?: string; warn?: boolean }) {
  return <div className={`vzMini ${warn ? 'isWarn' : ''}`}><span>{label}</span><b>{warn && <AlertTriangle size={14} />}{value}</b>{note && <small>{note}</small>}</div>
}

function StatusPill({ ok, on, off }: { ok: boolean; on: string; off: string }) {
  return <span className={`vzPill ${ok ? 'isOn' : 'isOff'}`}><i />{ok ? on : off}</span>
}

function EmptyNote({ text, icon }: { text: string; icon?: ReactNode }) {
  return <div className="vzEmpty">{icon}<p>{text}</p></div>
}

function LoadingState() {
  return (
    <div className="vzBody" aria-busy="true">
      <section className="vzKpis">{Array.from({ length: 6 }).map((_, i) => <Card key={i} className="vzKpi vzSkeleton" />)}</section>
      <section className="vzGrid vzGrid-2-1"><Card className="vzSkeleton vzSkeletonTall" /><Card className="vzSkeleton vzSkeletonTall" /></section>
    </div>
  )
}

/* ---------- Tournament drill-down ---------- */

function RegistrantsDialog({ tournament, onClose }: { tournament: TournamentRow | null; onClose: () => void }) {
  const [search, setSearch] = useState('')
  const query = useQuery<{ tournament: { name: string; date: string; fee: number }; registrants: Registrant[] }>({
    queryKey: ['registrants', tournament?.id],
    queryFn: () => getTournamentRegistrants(tournament!.id),
    enabled: !!tournament,
  })
  const rows = (query.data?.registrants || []).filter(r => !search || `${r.name} ${r.email} ${r.phone} ${r.code}`.toLowerCase().includes(search.toLowerCase()))
  const all = query.data?.registrants || []
  const members = all.filter(r => r.member).length
  const checked = all.filter(r => r.checkedIn).length

  const exportRows = () => downloadCsv(`${(tournament?.name || 'tournament').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-registrants.csv`, [
    ['Name', 'Username', 'Email', 'Phone', 'Level', 'Membership', 'Signed up', 'Registered', 'Paid', 'Ticket', 'Paystack reference', 'Checked in', 'Medal'],
    ...all.map(r => [r.name, r.username, r.email, r.phone, r.level, r.member || 'Free', r.signedUpAt ? shortDate(r.signedUpAt) : '', shortDate(r.registeredAt), r.paid ?? '', r.code, r.reference || '', r.checkedIn ? 'Yes' : 'No', r.medal]),
  ])

  return (
    <Dialog open={!!tournament} onOpenChange={open => { if (!open) { onClose(); setSearch('') } }}>
      <DialogContent className="vzDialog">
        <DialogHeader>
          <DialogTitle>{tournament?.name}</DialogTitle>
          <DialogDescription>{tournament && `${shortDate(tournament.date)} · ${tournament.location} · Entry ${naira(tournament.fee)}`}</DialogDescription>
        </DialogHeader>
        <div className="vzMiniStats vzMiniStats-3">
          <MiniStat label="Registered" value={num(all.length)} />
          <MiniStat label="Checked in" value={num(checked)} note={`${pct(checked, all.length)}%`} />
          <MiniStat label="Members" value={num(members)} note={`${pct(members, all.length)}% have a membership`} />
        </div>
        <div className="vzDialogTools">
          <label className="vzSearch"><Search size={15} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name, email, phone or code" />{search && <button onClick={() => setSearch('')} aria-label="Clear search"><X size={14} /></button>}</label>
          <button className="vzButton" onClick={exportRows} disabled={!all.length}><Download size={14} />Export CSV</button>
        </div>
        <div className="vzTableWrap vzTableTall">
          {query.isLoading ? <EmptyNote text="Loading registrants…" /> : query.isError ? <EmptyNote icon={<AlertTriangle size={18} />} text="Registrants couldn’t load." /> : rows.length ? (
            <Table>
              <TableHeader><TableRow><TableHead>Player</TableHead><TableHead>Phone</TableHead><TableHead>Membership</TableHead><TableHead>Registered</TableHead><TableHead>Code</TableHead><TableHead>Checked in</TableHead></TableRow></TableHeader>
              <TableBody>{rows.map(r => (
                <TableRow key={r.code || r.email}>
                  <TableCell><div className="vzPerson"><b>{r.name}</b><span>{r.email}</span></div></TableCell>
                  <TableCell>{r.phone || '—'}</TableCell>
                  <TableCell>{r.member ? cap(r.member) : <span className="vzMuted">Free</span>}</TableCell>
                  <TableCell>{shortDate(r.registeredAt)}</TableCell>
                  <TableCell><code>{r.code}</code></TableCell>
                  <TableCell><StatusPill ok={r.checkedIn} on="Yes" off="No" />{r.medal && <span className="vzMedal">{cap(r.medal)}</span>}</TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          ) : <EmptyNote text={all.length ? 'No one matches that search.' : 'No one has registered yet.'} />}
        </div>
      </DialogContent>
    </Dialog>
  )
}
