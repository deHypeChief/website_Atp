import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { PageHeader } from '@/components/page/page'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { getPerkSettings, savePerkSettings, type PerkSettings } from '@/apis/endpoints'

export const Route = createFileRoute('/_admin/money/perks')({
  component: () => <PerksPage />,
})

const errorText = (e: unknown) => (e as { response?: { data?: { message?: string } } })?.response?.data?.message || "Something went wrong. Try again."

function PerksPage() {
  return (
    <div className="space-y-8">
      <PageHeader title="Membership perks" description="What Premium members get. The checkout applies these numbers and the website's perk lists show them." />
      <PerkSettingsCard />
      <p className="text-sm text-muted-foreground">Free coaching session requests are booked under <Link to="/coaching/free-sessions" className="font-medium underline underline-offset-2">Coaching → Free sessions</Link>.</p>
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

function Field({ label, hint, children }: { label: string, hint?: string, children: ReactNode }) {
  return <div className="grid gap-1.5"><Label className="text-xs">{label}</Label>{children}{hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}</div>
}
function NumberField({ label, suffix, hint, value, onChange, max = 100 }: { label: string, suffix: string, hint: string, value: number, onChange: (v: number) => void, max?: number }) {
  return <Field label={label} hint={hint}>
    <div className="flex items-center gap-2"><Input type="number" min={0} max={max} value={value} onChange={e => onChange(Number(e.target.value))} className="max-w-[110px]" /><span className="text-xs text-muted-foreground">{suffix}</span></div>
  </Field>
}
