import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { approveCoachApplication, getCoachApplications, getCoachFee, rejectCoachApplication, saveCoachFee, type CoachApplicationRow, type CoachFee } from '@/apis/endpoints'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Panel } from '@/components/page/page'
import { PLAN_TIERS } from './coachEditor'

const money = (n: number) => `₦${Math.round(n || 0).toLocaleString('en-NG')}`
const day = (d?: string) => d ? new Date(d).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
const errorText = (e: unknown) => (e as { response?: { data?: { message?: string } } })?.response?.data?.message || (e as Error)?.message || 'Something went wrong. Try again.'

/** What independent coaches pay to be listed, and whether ATP is taking applications. */
export function CoachFeeCard() {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['coachFee'], queryFn: getCoachFee })
  const [form, setForm] = useState<CoachFee>({ amount: 0, period: 'yearly', open: false, note: '' })
  const [msg, setMsg] = useState<{ ok: boolean, text: string } | null>(null)
  useEffect(() => { if (q.data) setForm({ amount: q.data.amount || 0, period: q.data.period || 'yearly', open: Boolean(q.data.open), note: q.data.note || '' }) }, [q.data])
  const save = useMutation({ mutationFn: () => saveCoachFee({ ...form, amount: Number(form.amount) || 0 }), onSuccess: r => { setMsg({ ok: true, text: r.message }); qc.invalidateQueries({ queryKey: ['coachFee'] }) }, onError: e => setMsg({ ok: false, text: errorText(e) }) })
  return <Panel title="Coach fee" description="Independent coaches pay this to be listed and find students. ATP's own coaches don't pay. Changing it needs Finance or an Owner.">
    <form className="grid gap-4 md:grid-cols-2" onSubmit={e => { e.preventDefault(); setMsg(null); save.mutate() }}>
      <label className="grid gap-1.5 text-sm">Fee (₦)<Input type="number" min={0} step={500} value={form.amount} onChange={e => setForm({ ...form, amount: Number(e.target.value) })} /></label>
      <div className="grid gap-1.5 text-sm">How often
        <div className="flex gap-2">
          {(['yearly', 'one_off'] as const).map(p => <Button key={p} type="button" size="sm" variant={form.period === p ? 'default' : 'outline'} onClick={() => setForm({ ...form, period: p })}>{p === 'yearly' ? 'Every year' : 'Once'}</Button>)}
        </div>
        <span className="text-xs text-muted-foreground">{form.period === 'yearly' ? "Coaches renew from their portal. A week after it's due, their profile is hidden until they pay." : 'Paid once when they apply.'}</span>
      </div>
      <label className="grid gap-1.5 text-sm md:col-span-2">What the fee covers (shown on the apply page)<Textarea value={form.note} placeholder="e.g. A profile on the ATP website, students matched through ATP training plans, and the coach portal." onChange={e => setForm({ ...form, note: e.target.value })} /></label>
      <div className="flex items-center justify-between rounded-lg border p-3 md:col-span-2">
        <div><p className="text-sm font-medium">Taking applications</p><p className="text-xs text-muted-foreground">When on, coaches can apply at /coach/apply on the website.</p></div>
        <Switch checked={form.open} onCheckedChange={v => setForm({ ...form, open: v })} aria-label="Taking coach applications" />
      </div>
      <div className="flex items-center gap-3 md:col-span-2">
        <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</Button>
        {msg && <p role="status" className={`text-sm ${msg.ok ? 'text-[#4d7a00] dark:text-[#a6e22e]' : 'text-destructive'}`}>{msg.text}</p>}
      </div>
    </form>
  </Panel>
}

const STATUS: Record<string, string> = { awaiting_payment: 'Not paid', submitted: 'To review', approved: 'Approved', rejected: 'Turned down' }

/** Paid applications to approve or turn down (turning down refunds the fee). */
export function CoachApplications() {
  const q = useQuery({ queryKey: ['coachApplications'], queryFn: getCoachApplications })
  const [show, setShow] = useState<'submitted' | 'all'>('submitted')
  const [last, setLast] = useState('')
  const rows = (q.data || []).filter(a => show === 'all' ? a.status !== 'awaiting_payment' : a.status === 'submitted')
  const waiting = (q.data || []).filter(a => a.status === 'submitted').length
  return <Panel title={`Applications${waiting ? ` (${waiting} to review)` : ''}`} description="Independent coaches who have applied and paid. Approving lists them on the website and emails a portal invite."
    actions={<div className="flex gap-2"><Button size="sm" variant={show === 'submitted' ? 'default' : 'outline'} onClick={() => setShow('submitted')}>To review</Button><Button size="sm" variant={show === 'all' ? 'default' : 'outline'} onClick={() => setShow('all')}>All</Button></div>}>
    {last && <p role="status" className="mb-3 text-sm text-[#4d7a00] dark:text-[#a6e22e]">{last}</p>}
    {q.isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : !rows.length ? <p className="text-sm text-muted-foreground">{show === 'submitted' ? 'No applications waiting.' : 'No applications yet.'}</p>
      : <div className="space-y-3">{rows.map(a => <ApplicationCard key={a._id} app={a} onDone={setLast} />)}</div>}
  </Panel>
}

function ApplicationCard({ app, onDone }: { app: CoachApplicationRow, onDone: (text: string) => void }) {
  const qc = useQueryClient()
  const [mode, setMode] = useState<'' | 'approve' | 'reject'>('')
  const [level, setLevel] = useState('')
  const [reason, setReason] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean, text: string } | null>(null)
  const done = (r: { message: string }) => { setMsg({ ok: true, text: r.message }); onDone(r.message); setMode(''); qc.invalidateQueries({ queryKey: ['coachApplications'] }); qc.invalidateQueries({ queryKey: ['coaches'] }) }
  const fail = (e: unknown) => setMsg({ ok: false, text: errorText(e) })
  const approve = useMutation({ mutationFn: approveCoachApplication, onSuccess: done, onError: fail })
  const reject = useMutation({ mutationFn: rejectCoachApplication, onSuccess: done, onError: fail })
  return <article className="rounded-lg border p-4 text-sm">
    <div className="flex flex-wrap items-start gap-4">
      {app.imageUrl && <img src={app.imageUrl} alt="" className="h-16 w-16 rounded-md object-cover" />}
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2"><strong>{app.coachName}</strong>{app.title && <span className="text-muted-foreground">· {app.title}</span>}<Badge variant={app.status === 'submitted' ? 'default' : 'outline'}>{STATUS[app.status] || app.status}</Badge></div>
        <p className="text-muted-foreground">{app.email} · {app.phone} · {app.experienceYears} years</p>
        {app.paidAmount ? <p className="text-xs">Paid {money(app.paidAmount)} on {day(app.paidAt)} ({app.fee?.period === 'yearly' ? 'yearly' : 'one-off'}) · {app.paymentReference}</p> : <p className="text-xs">No fee</p>}
        {app.refund?.amount ? <p className="text-xs text-muted-foreground">Refund of {money(app.refund.amount)}: {app.refund.status}</p> : null}
        {app.reviewedBy && <p className="text-xs text-muted-foreground">{STATUS[app.status]} by {app.reviewedBy}, {day(app.reviewedAt)}{app.reason ? `: ${app.reason}` : ''}</p>}
      </div>
    </div>
    <p className="mt-3 whitespace-pre-line">{app.bioInfo}</p>
    <dl className="mt-2 grid gap-1 text-xs text-muted-foreground md:grid-cols-2">
      {app.certifications.length > 0 && <div><dt className="inline font-medium text-foreground">Certifications: </dt><dd className="inline">{app.certifications.join(', ')}</dd></div>}
      {app.specialties.length > 0 && <div><dt className="inline font-medium text-foreground">Specialties: </dt><dd className="inline">{app.specialties.join(', ')}</dd></div>}
      {app.venues.length > 0 && <div><dt className="inline font-medium text-foreground">Venues: </dt><dd className="inline">{app.venues.join(', ')}</dd></div>}
      {app.availability && <div><dt className="inline font-medium text-foreground">Availability: </dt><dd className="inline">{app.availability}</dd></div>}
    </dl>
    {msg && <p role="status" className={`mt-2 ${msg.ok ? 'text-[#4d7a00] dark:text-[#a6e22e]' : 'text-destructive'}`}>{msg.text}</p>}
    {app.status === 'submitted' && !mode && <div className="mt-3 flex gap-2"><Button size="sm" onClick={() => { setMode('approve'); setMsg(null) }}>Approve</Button><Button size="sm" variant="outline" onClick={() => { setMode('reject'); setMsg(null) }}>Turn down</Button></div>}
    {mode === 'approve' && <form className="mt-3 space-y-2 border-t pt-3" onSubmit={e => { e.preventDefault(); approve.mutate({ id: app._id, level }) }}>
      <p className="font-medium">Which training plans can offer {app.coachName.split(' ')[0]}?</p>
      <div className="flex flex-wrap gap-2">{PLAN_TIERS.map(t => <Button key={t.value} type="button" size="sm" variant={level === t.value ? 'default' : 'outline'} onClick={() => setLevel(t.value)}>{t.label}</Button>)}</div>
      <p className="text-xs text-muted-foreground">They'll be listed on the website as an independent coach and get an email to set their portal password. You can edit their profile afterwards.</p>
      <div className="flex gap-2"><Button type="submit" size="sm" disabled={!level || approve.isPending}>{approve.isPending ? 'Approving…' : 'Approve and list'}</Button><Button type="button" size="sm" variant="ghost" onClick={() => setMode('')}>Back</Button></div>
    </form>}
    {mode === 'reject' && <form className="mt-3 space-y-2 border-t pt-3" onSubmit={e => { e.preventDefault(); if (app.paidAmount && !window.confirm(`Turn down ${app.coachName} and refund ${money(app.paidAmount)} through Paystack?`)) return; reject.mutate({ id: app._id, reason }) }}>
      <label className="grid gap-1.5">Reason (the applicant sees this)<Textarea required minLength={5} value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. We need a recognised coaching certificate. You're welcome to apply again once you have one." /></label>
      {app.paidAmount ? <p className="text-xs text-muted-foreground">Their {money(app.paidAmount)} is refunded in full. This needs Finance or an Owner.</p> : null}
      <div className="flex gap-2"><Button type="submit" size="sm" variant="destructive" disabled={reject.isPending}>{reject.isPending ? 'Working…' : app.paidAmount ? 'Turn down and refund' : 'Turn down'}</Button><Button type="button" size="sm" variant="ghost" onClick={() => setMode('')}>Back</Button></div>
    </form>}
  </article>
}
