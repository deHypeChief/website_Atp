import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getFreeSessions, updateFreeSession, type FreeSessionRow } from '@/apis/endpoints'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { EmptyState, ErrorState, LoadingState, PageHeader, Panel, StatCard } from '@/components/page/page'
import { PlayerName } from '@/features/players/profile/player-profile'

export const Route = createFileRoute('/_admin/coaching/free-sessions')({ component: FreeSessions })

const STATUS: Record<FreeSessionRow['status'], { label: string, cls: string }> = {
  requested: { label: 'Waiting for a time', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
  scheduled: { label: 'Booked', cls: 'bg-[#9be229]/20 text-[#3d6600] dark:text-[#a6e22e]' },
  done: { label: 'Done', cls: 'bg-muted text-muted-foreground' },
  cancelled: { label: 'Cancelled', cls: 'bg-red-500/10 text-red-700 dark:text-red-300' },
}
const toLocalInput = (iso: string) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16) }
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
const errorText = (e: unknown) => (e as any)?.response?.data?.message || 'Something went wrong. Try again.'

/**
 * Premium perk: one free coaching session a quarter (quarterly and yearly members).
 * Players claim it on their dashboard; the player's coach usually books it from the coach
 * portal, and it can be booked here too. Every change notifies the player.
 */
function FreeSessions() {
  const q = useQuery({ queryKey: ['freeSessions'], queryFn: getFreeSessions })
  const sessions = q.data || []
  const by = (s: FreeSessionRow['status']) => sessions.filter(x => x.status === s)
  const open = [...by('requested'), ...by('scheduled')]
  const closed = [...by('done'), ...by('cancelled')]
  return (
    <>
      <PageHeader title="Free sessions" description="Quarterly and yearly Premium members get one free coaching session each quarter. Book a time for each request; the player is told straight away. Their coach can also book it from the coach portal." />
      {q.isLoading ? <LoadingState text="Loading requests…" /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard label="Waiting for a time" value={by('requested').length} tone={by('requested').length ? 'attention' : 'default'} />
            <StatCard label="Booked" value={by('scheduled').length} />
            <StatCard label="Done" value={by('done').length} />
          </div>
          <Panel title="Open requests">
            {!open.length ? <EmptyState title="Nothing to book." text="New requests appear here when members claim their free session." /> : <div className="space-y-3">{open.map(s => <SessionRow key={s._id} s={s} />)}</div>}
          </Panel>
          {closed.length > 0 && <Panel title="Done and cancelled"><div className="space-y-3">{closed.map(s => <SessionRow key={s._id} s={s} />)}</div></Panel>}
        </div>
      )}
    </>
  )
}

function SessionRow({ s }: { s: FreeSessionRow }) {
  const qc = useQueryClient()
  const [booking, setBooking] = useState(false)
  const [at, setAt] = useState(s.scheduledAt ? toLocalInput(s.scheduledAt) : '')
  const [venue, setVenue] = useState(s.venue || '')
  const [reply, setReply] = useState(s.reply || '')
  const [msg, setMsg] = useState<{ ok: boolean, text: string } | null>(null)
  const act = useMutation({
    mutationFn: (payload: Record<string, unknown>) => updateFreeSession(s._id, payload),
    onSuccess: r => { setMsg({ ok: true, text: r.message }); setBooking(false); qc.invalidateQueries({ queryKey: ['freeSessions'] }); qc.invalidateQueries({ queryKey: ['today'] }) },
    onError: e => setMsg({ ok: false, text: errorText(e) }),
  })
  const name = s.user?.fullName || s.user?.username || 'Player'
  const st = STATUS[s.status]
  return (
    <div className="rounded-md border p-4 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        {s.user?._id ? <PlayerName id={s.user._id} name={name} sub={[s.quarter.replace('-', ' '), s.coach ? `Coach: ${s.coach.coachName?.trim()}` : 'No coach yet'].join(' · ')} /> : <span className="font-medium">{name}</span>}
        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${st.cls}`}>{st.label}</span>
        <span className="ml-auto flex flex-wrap gap-2">
          {(s.status === 'requested' || s.status === 'scheduled') && <Button size="sm" variant={s.status === 'requested' ? 'default' : 'outline'} onClick={() => setBooking(b => !b)}>{s.status === 'scheduled' ? 'Change time' : 'Book a time'}</Button>}
          {s.status === 'scheduled' && <Button size="sm" variant="outline" onClick={() => act.mutate({ status: 'done' })}>Mark done</Button>}
          {(s.status === 'requested' || s.status === 'scheduled') && <Button size="sm" variant="ghost" onClick={() => { if (window.confirm(`Cancel ${name}'s free session? They'll be told and can claim it again this quarter.`)) act.mutate({ status: 'cancelled', reply }) }}>Cancel</Button>}
        </span>
      </div>
      {s.note && <p className="mt-2 text-muted-foreground">“{s.note}”</p>}
      {s.scheduledAt && <p className="mt-1 text-xs">Booked for {when(s.scheduledAt)}{s.venue ? ` at ${s.venue}` : ''}</p>}
      {booking && (
        <div className="mt-3 grid items-end gap-3 md:grid-cols-[200px_1fr_1fr_auto]">
          <div className="grid gap-1.5"><Label className="text-xs">Date and time</Label><Input type="datetime-local" value={at} onChange={e => setAt(e.target.value)} /></div>
          <div className="grid gap-1.5"><Label className="text-xs">Venue</Label><Input value={venue} onChange={e => setVenue(e.target.value)} placeholder="The coach's court" /></div>
          <div className="grid gap-1.5"><Label className="text-xs">Message to the player (optional)</Label><Input value={reply} onChange={e => setReply(e.target.value)} placeholder="Bring water and your racket." /></div>
          <Button size="sm" disabled={!at || act.isPending} onClick={() => act.mutate({ status: 'scheduled', scheduledAt: new Date(at).toISOString(), venue, reply })}>Book and tell them</Button>
        </div>
      )}
      {msg && <p role="status" className={`mt-2 text-xs ${msg.ok ? 'text-[#4d7a00] dark:text-[#a6e22e]' : 'text-red-600 dark:text-red-400'}`}>{msg.text}</p>}
    </div>
  )
}
