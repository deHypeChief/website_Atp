import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { PageHeader } from '@/components/page/page'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
import { getFreeSessions, getPerkSettings, savePerkSettings, updateFreeSession, type FreeSessionRow, type PerkSettings } from '@/apis/endpoints'

export const Route = createFileRoute('/_admin/money/perks')({
  component: () => <PerksPage />,
})

const errorText = (e: unknown) => (e as { response?: { data?: { message?: string } } })?.response?.data?.message || "Something went wrong. Try again."

function PerksPage() {
  return (
    <div className="space-y-8">
      <PageHeader title="Membership perks" description="What Premium members get. The checkout applies these numbers and the website's perk lists show them." />
      <PerkSettingsCard />
      <FreeSessions />
    </div>
  )
}

function PerkSettingsCard() {
  const qc = useQueryClient()
  const { data } = useQuery({ queryKey: ['perkSettings'], queryFn: getPerkSettings })
  const [form, setForm] = useState<PerkSettings | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean, text: string } | null>(null)
  useEffect(() => { if (data) setForm(data) }, [data])
  const save = useMutation({
    mutationFn: () => savePerkSettings(form!),
    onSuccess: r => { setMsg({ ok: true, text: r.message }); qc.invalidateQueries({ queryKey: ['perkSettings'] }) },
    onError: e => setMsg({ ok: false, text: errorText(e) }),
  })
  if (!form) return <p className="text-sm text-muted-foreground">Loading…</p>
  const set = (k: keyof PerkSettings, v: unknown) => { setForm({ ...form, [k]: v }); setMsg(null) }
  return (
    <form className="rounded-lg border p-5 space-y-6" onSubmit={e => { e.preventDefault(); save.mutate() }}>
      <div className="grid gap-4 md:grid-cols-4">
        <NumberField label="Training discount" suffix="%" hint="Off every training package (a package's own discount overrides this)" value={form.trainingDiscount} onChange={v => set('trainingDiscount', v)} />
        <NumberField label="Tournament entry discount" suffix="%" hint="Off tournament fees" value={form.tournamentDiscount} onChange={v => set('tournamentDiscount', v)} />
        <NumberField label="ATP Royale discount" suffix="%" hint="Off store orders" value={form.storeDiscount} onChange={v => set('storeDiscount', v)} />
        <NumberField label="Members register first" suffix="hours" hint="Head start on new tournaments (0 = off)" value={form.earlyAccessHours} onChange={v => set('earlyAccessHours', v)} max={720} />
      </div>
      <div className="flex items-center justify-between rounded-lg border p-3">
        <div>
          <p className="text-sm font-medium">1 free coaching session a quarter</p>
          <p className="text-xs text-muted-foreground">For quarterly and yearly Premium. Players claim it from their dashboard; requests appear below and on their coach's portal.</p>
        </div>
        <Switch checked={form.freeSessions} onCheckedChange={v => set('freeSessions', v)} aria-label="Offer free coaching sessions" />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Free WhatsApp community link" hint="Shown to every signed-in player."><Input value={form.freeGroupLink} onChange={e => set('freeGroupLink', e.target.value)} placeholder="https://chat.whatsapp.com/…" /></Field>
        <Field label="Premium WhatsApp group link" hint="Shown only to active Premium members. Member socials are shared here."><Input value={form.premiumGroupLink} onChange={e => set('premiumGroupLink', e.target.value)} placeholder="https://chat.whatsapp.com/…" /></Field>
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save perks'}</Button>
        {msg && <p className={`text-sm ${msg.ok ? 'text-[#4d7a00] dark:text-[#a6e22e]' : 'text-red-600 dark:text-red-400'}`}>{msg.text}</p>}
      </div>
    </form>
  )
}

const STATUS_STYLE: Record<FreeSessionRow['status'], string> = {
  requested: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  scheduled: 'bg-[#9be229]/20 text-[#3d6600] dark:text-[#a6e22e]',
  done: 'bg-muted text-muted-foreground',
  cancelled: 'bg-red-500/10 text-red-700 dark:text-red-300',
}

function FreeSessions() {
  const { data: sessions = [], isLoading } = useQuery({ queryKey: ['freeSessions'], queryFn: getFreeSessions })
  const open = sessions.filter(s => s.status === 'requested').length
  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-semibold">Free session requests</h2>
        <span className="text-sm text-muted-foreground">{open} waiting to be booked</span>
      </div>
      {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : !sessions.length
        ? <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">No requests yet.</p>
        : <div className="space-y-2">{sessions.map(s => <SessionRow key={s._id} s={s} />)}</div>}
    </section>
  )
}

function SessionRow({ s }: { s: FreeSessionRow }) {
  const qc = useQueryClient()
  const [booking, setBooking] = useState(false)
  const [when, setWhen] = useState(s.scheduledAt ? toLocalInput(s.scheduledAt) : '')
  const [venue, setVenue] = useState(s.venue || '')
  const [reply, setReply] = useState(s.reply || '')
  const [msg, setMsg] = useState<{ ok: boolean, text: string } | null>(null)
  const act = useMutation({
    mutationFn: (payload: Record<string, unknown>) => updateFreeSession(s._id, payload),
    onSuccess: r => { setMsg({ ok: true, text: r.message }); setBooking(false); qc.invalidateQueries({ queryKey: ['freeSessions'] }) },
    onError: e => setMsg({ ok: false, text: errorText(e) }),
  })
  const name = s.user?.fullName || s.user?.username || 'Player'
  return (
    <div className="rounded-lg border p-4 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-medium">{name}</span>
        <span className={`rounded px-1.5 py-px text-[11px] font-semibold uppercase ${STATUS_STYLE[s.status]}`}>{s.status}</span>
        <Badge variant="outline">{s.quarter}</Badge>
        <span className="text-xs text-muted-foreground">{s.coach ? `Coach: ${s.coach.coachName?.trim()}` : 'No coach yet'} · {s.user?.email}{s.user?.phoneNumber ? ` · ${s.user.phoneNumber}` : ''}</span>
        <span className="ml-auto flex gap-2">
          {s.status !== 'done' && s.status !== 'cancelled' && <Button size="sm" variant="outline" onClick={() => setBooking(b => !b)}>{s.status === 'scheduled' ? 'Change booking' : 'Book'}</Button>}
          {s.status === 'scheduled' && <Button size="sm" variant="outline" onClick={() => act.mutate({ status: 'done' })}>Mark done</Button>}
          {(s.status === 'requested' || s.status === 'scheduled') && <Button size="sm" variant="ghost" onClick={() => { if (window.confirm(`Cancel ${name}'s free session? They'll be told and can claim it again this quarter.`)) act.mutate({ status: 'cancelled', reply }) }}>Cancel</Button>}
        </span>
      </div>
      {s.note && <p className="mt-2 text-muted-foreground">“{s.note}”</p>}
      {s.scheduledAt && <p className="mt-1 text-xs">Booked: {new Date(s.scheduledAt).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}{s.venue ? ` · ${s.venue}` : ''}</p>}
      {booking && (
        <div className="mt-3 grid gap-3 md:grid-cols-[200px_1fr_1fr_auto] items-end">
          <Field label="Date and time"><Input type="datetime-local" value={when} onChange={e => setWhen(e.target.value)} /></Field>
          <Field label="Venue"><Input value={venue} onChange={e => setVenue(e.target.value)} placeholder="Moshood Abiola National Stadium" /></Field>
          <Field label="Message to the player (optional)"><Input value={reply} onChange={e => setReply(e.target.value)} placeholder="Bring water and your racket." /></Field>
          <Button size="sm" disabled={!when || act.isPending} onClick={() => act.mutate({ status: 'scheduled', scheduledAt: new Date(when).toISOString(), venue, reply })}>Book &amp; notify</Button>
        </div>
      )}
      {msg && <p className={`mt-2 text-xs ${msg.ok ? 'text-[#4d7a00] dark:text-[#a6e22e]' : 'text-red-600 dark:text-red-400'}`}>{msg.text}</p>}
    </div>
  )
}

const toLocalInput = (iso: string) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16) }

function Field({ label, hint, children }: { label: string, hint?: string, children: ReactNode }) {
  return <div className="grid gap-1.5"><Label className="text-xs">{label}</Label>{children}{hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}</div>
}
function NumberField({ label, suffix, hint, value, onChange, max = 100 }: { label: string, suffix: string, hint: string, value: number, onChange: (v: number) => void, max?: number }) {
  return <Field label={label} hint={hint}>
    <div className="flex items-center gap-2"><Input type="number" min={0} max={max} value={value} onChange={e => onChange(Number(e.target.value))} className="max-w-[110px]" /><span className="text-xs text-muted-foreground">{suffix}</span></div>
  </Field>
}
