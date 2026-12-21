import { tournamentLink } from '@/features/tournaments/stage'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, ArrowRight, CheckCircle2, CalendarClock, Gift, Link2, Mail, Package, UserCog, WalletCards } from 'lucide-react'
import { dismissAlert, getMailStatus, getToday } from '@/apis/endpoints'
import { useAuth } from '@/hooks/use-auth'
import { EmptyState, ErrorState, LoadingState, PageHeader, Panel, StatCard } from '@/components/page/page'

export const Route = createFileRoute('/_admin/today')({ component: Today })

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const longDate = (d: string | Date) => new Date(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
const daysUntil = (d: string) => Math.ceil((new Date(d).getTime() - Date.now()) / 86_400_000)

/** The admin's first page: what needs someone now, then the week at a glance. */
function Today() {
    const { admin } = useAuth()
    const today = useQuery({ queryKey: ['today'], queryFn: getToday, refetchInterval: 120_000 })
    const mail = useQuery({ queryKey: ['mailStatus'], queryFn: getMailStatus, staleTime: 10 * 60_000, retry: false })
    const first = admin()?.name?.split(' ')[0]

    const a = today.data?.attention
    const jobs = a ? [
        { n: a.waitingForCoach, icon: Link2, text: plural(a.waitingForCoach, 'player') + ' paid for training and need a coach', to: '/players/coach-assignments', action: 'Assign coaches' },
        { n: a.freeSessionRequests, icon: Gift, text: plural(a.freeSessionRequests, 'free coaching session request') + ' waiting for a time', to: '/coaching/free-sessions', action: 'Book sessions' },
        { n: a.ordersToShip, icon: Package, text: plural(a.ordersToShip, 'paid store order') + ' to pack and ship', to: '/store', search: { tab: 'orders' }, action: 'Open orders' },
        { n: a.problemReports, icon: Package, text: plural(a.problemReports, 'store problem report') + ' to answer', to: '/store', search: { tab: 'complaints' }, action: 'Answer reports' },
        { n: a.coachApplications || 0, icon: UserCog, text: plural(a.coachApplications || 0, 'coach application') + ' to review', to: '/coaching/coaches', action: 'Review' },
        { n: a.vendorItemsLate || 0, icon: Package, text: plural(a.vendorItemsLate || 0, 'vendor order') + " late reaching ATP: call the vendor", to: '/store', search: { tab: 'orders' }, action: 'Open orders' },
        { n: a.vendorItemsToCheck || 0, icon: Package, text: plural(a.vendorItemsToCheck || 0, 'vendor delivery') + ' at ATP to check', to: '/store', search: { tab: 'orders' }, action: 'Check items' },
        { n: a.vendorApplications, icon: Package, text: plural(a.vendorApplications, 'vendor application') + ' to review', to: '/vendors', search: { tab: 'vendors' }, action: 'Review' },
        { n: a.vendorItemsToReview, icon: Package, text: plural(a.vendorItemsToReview, 'vendor item') + ' waiting for a price', to: '/vendors', search: { tab: 'review' }, action: 'Review items' },
        { n: a.vendorsOwed, icon: Package, text: plural(a.vendorsOwed, 'vendor') + ' to pay for checked items', to: '/vendors', search: { tab: 'payouts' }, action: 'Open payouts' },
        { n: a.refundsFailed, icon: Package, text: plural(a.refundsFailed, 'store refund') + " that didn't go through", to: '/store', search: { tab: 'orders' }, action: 'Open orders' },
        { n: a.coachesWithoutLogin, icon: UserCog, text: plural(a.coachesWithoutLogin, 'coach', 'coaches') + " can't sign in to the coach portal yet", to: '/coaching/coaches', action: 'Set up logins' },
        { n: a.membershipsEnding + a.trainingEnding, icon: CalendarClock, text: [a.membershipsEnding && plural(a.membershipsEnding, 'membership'), a.trainingEnding && plural(a.trainingEnding, 'training plan')].filter(Boolean).join(' and ') + ' end in the next 7 days', to: '/players/plans', action: 'See who' },
    ].filter(j => j.n > 0) : []
    const mailDown = mail.data && !mail.data.ok
    // Things that stopped working (payments not being confirmed, Paystack unreachable). Emailed to owners too.
    const alerts = today.data?.alerts || []
    const qc = useQueryClient()
    const dismiss = useMutation({ mutationFn: dismissAlert, onSuccess: () => qc.invalidateQueries({ queryKey: ['today'] }) })

    return (
        <>
            <PageHeader title={first ? `Good to see you, ${first}` : 'Today'} description={`${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}. What needs you, and the week at a glance.`} />
            {today.isLoading ? <LoadingState text="Checking what needs you…" /> : today.isError ? <ErrorState error={today.error} retry={() => today.refetch()} /> : (
                <div className="space-y-6">
                    <Panel title="Needs you">
                        {!jobs.length && !mailDown && !alerts.length ? (
                            <p className="flex items-center gap-2 text-sm text-muted-foreground"><CheckCircle2 className="h-4 w-4 text-[#9be229]" />Nothing waiting. All caught up.</p>
                        ) : (
                            <ul className="divide-y">
                                {alerts.map(al => (
                                    <li key={al.kind} className="flex flex-wrap items-start gap-3 py-3 first:pt-0">
                                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
                                        <span className="min-w-0 flex-1 text-sm"><b>{al.title}.</b> {al.message} <span className="text-muted-foreground">Last seen {new Date(al.lastAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{al.count > 1 ? `, ${al.count} times` : ''}.</span></span>
                                        <button type="button" className="text-sm font-medium hover:underline" disabled={dismiss.isPending} onClick={() => dismiss.mutate(al.kind)}>Dismiss</button>
                                    </li>
                                ))}
                                {mailDown && (
                                    <li className="flex flex-wrap items-center gap-3 py-3 first:pt-0">
                                        <Mail className="h-4 w-4 shrink-0 text-red-500" />
                                        <span className="min-w-0 flex-1 text-sm"><b>Email isn't working.</b> Players can't get password reset codes or receipts.</span>
                                        <Link to="/settings" className="inline-flex items-center gap-1 text-sm font-medium hover:underline">Fix it<ArrowRight className="h-4 w-4" /></Link>
                                    </li>
                                )}
                                {jobs.map(j => (
                                    <li key={j.to + j.text} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
                                        <j.icon className="h-4 w-4 shrink-0 text-[#9be229]" />
                                        <span className="min-w-0 flex-1 text-sm">{j.text}</span>
                                        <Link to={j.to} search={('search' in j ? j.search : undefined) as any} className="inline-flex items-center gap-1 text-sm font-medium hover:underline">{j.action}<ArrowRight className="h-4 w-4" /></Link>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Panel>

                    <Panel title="Tournaments" actions={<Link to="/tournaments" className="text-sm text-muted-foreground hover:text-foreground">All tournaments</Link>}>
                        {!today.data!.tournaments.length ? (
                            <EmptyState title="No tournament coming up." text="Create one when the next event is set." action={<Link to="/tournaments" className="text-sm font-medium hover:underline">Create a tournament</Link>} />
                        ) : (
                            <ul className="grid gap-3 md:grid-cols-3">
                                {today.data!.tournaments.map(t => {
                                    const d = daysUntil(t.date)
                                    return (
                                        <li key={t._id} className="rounded-md border p-4">
                                            <p className="font-medium">{t.name}</p>
                                            <p className="text-sm text-muted-foreground">{longDate(t.date)} · {d > 0 ? `in ${plural(d, 'day')}` : d === 0 ? 'today' : 'underway'}</p>
                                            <p className="mt-3 text-2xl font-semibold tabular-nums">{t.registered}<span className="ml-1 text-sm font-normal text-muted-foreground">registered</span></p>
                                            {t.membersOnlyUntil && <p className="mt-1 text-xs text-muted-foreground">Premium members only until {longDate(t.membersOnlyUntil)}</p>}
                                            <Link {...tournamentLink(t._id)} className="mt-3 inline-flex items-center gap-1 text-sm font-medium hover:underline">Open tournament<ArrowRight className="h-4 w-4" /></Link>
                                        </li>
                                    )
                                })}
                            </ul>
                        )}
                    </Panel>

                    <section>
                        <div className="mb-3 flex items-center justify-between">
                            <h2 className="text-base font-semibold">At a glance</h2>
                            <Link to="/reports" className="text-sm text-muted-foreground hover:text-foreground">Full reports</Link>
                        </div>
                        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                            <StatCard label="Premium members" value={today.data!.numbers.members} to="/players/plans" icon={<WalletCards className="h-4 w-4" />} />
                            <StatCard label="Players in training" value={today.data!.numbers.training} to="/players/plans" />
                            <StatCard label="New sign-ups" value={today.data!.numbers.signupsThisWeek} hint="Last 7 days" to="/players" />
                            <StatCard label="Clubhouse comments" value={today.data!.numbers.commentsThisWeek} hint="Last 7 days" to="/community" />
                        </div>
                    </section>
                </div>
            )}
        </>
    )
}
