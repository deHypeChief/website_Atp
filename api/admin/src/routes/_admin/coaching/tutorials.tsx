import { approveTutorial, deleteTutorial, getTutorialQueue, sendBackTutorial, type Tutorial } from '@/apis/endpoints'
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/page/page'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { Check, ExternalLink, Trash2, Undo2, Video } from 'lucide-react'
import { useState } from 'react'

export const Route = createFileRoute('/_admin/coaching/tutorials')({ component: TutorialReview })

const SITE = 'https://atpinternational.org'
const errorText = (e: unknown) => (e as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Something went wrong. Try again.'
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`
const when = (d: string | null) => d ? new Date(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : ''
type Tab = 'pending' | 'changes' | 'approved'
const TABS: { id: Tab, label: string }[] = [{ id: 'pending', label: 'Waiting for review' }, { id: 'changes', label: 'Sent back' }, { id: 'approved', label: 'On the website' }]

/**
 * Free weekly tutorials from coaches. A coach uploads a video in the coach portal; it waits
 * here until someone approves it, then appears in the picture vault at /vault/tutorials.
 * Sending one back emails the coach your note so they can fix it and resubmit.
 */
function TutorialReview() {
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ['tutorial-queue'], queryFn: getTutorialQueue })
  const [tab, setTab] = useState<Tab>('pending')
  const [msg, setMsg] = useState<{ ok: boolean, text: string } | null>(null)
  if (isLoading) return <LoadingState text="Loading tutorials…" />
  if (isError || !data) return <ErrorState error={error} retry={refetch} />
  const list = data.tutorials.filter(t => t.status === tab)
  const count = (s: Tab) => data.tutorials.filter(t => t.status === s).length
  const posted = data.week.filter(w => w.posted).length

  return <div className="space-y-6">
    <PageHeader title="Coach tutorials" description="Free weekly lessons from coaches. Approve one and it goes on the website under the picture vault."
      actions={<Button variant="outline" asChild><a href={`${SITE}/vault/tutorials`} target="_blank" rel="noreferrer"><ExternalLink className="mr-2 h-4 w-4" />View on the website</a></Button>} />

    {data.week.length > 0 && <section className="rounded-lg border bg-card p-4">
      <p className="mb-2 text-sm font-semibold">This week: {posted} of {data.week.length} coaches have posted</p>
      <div className="flex flex-wrap gap-2">
        {data.week.map(w => <span key={w.id} className={`rounded-full px-2.5 py-1 text-xs font-semibold ${w.posted ? 'bg-[#8bd000]/20 text-[#3d6600] dark:text-[#a6e22e]' : 'bg-muted text-muted-foreground'}`}>{w.posted ? '✓ ' : ''}{w.name}</span>)}
      </div>
    </section>}

    <div className="flex flex-wrap gap-2" role="tablist">
      {TABS.map(t => <Button key={t.id} role="tab" aria-selected={tab === t.id} variant={tab === t.id ? 'default' : 'outline'} size="sm" onClick={() => setTab(t.id)}>
        {t.label}<span className="ml-2 rounded-full bg-background/20 px-1.5 text-xs">{count(t.id)}</span>
      </Button>)}
    </div>
    {msg && <p className={`text-sm ${msg.ok ? 'text-[#4d7a00] dark:text-[#a6e22e]' : 'text-destructive'}`}>{msg.text}</p>}

    {!list.length
      ? <EmptyState icon={<Video className="h-6 w-6" />} title={tab === 'pending' ? 'Nothing waiting for review' : tab === 'changes' ? 'Nothing sent back' : 'No tutorials on the website yet'}
        text={tab === 'pending' ? 'When a coach posts a tutorial from the coach portal, it shows here and you get an email.' : undefined} />
      : <div className="grid gap-4 xl:grid-cols-2">{list.map(t => <TutorialCard key={t.id} t={t} onMsg={setMsg} />)}</div>}
  </div>
}

function TutorialCard({ t, onMsg }: { t: Tutorial, onMsg: (m: { ok: boolean, text: string }) => void }) {
  const qc = useQueryClient()
  const [mode, setMode] = useState<'idle' | 'note' | 'delete'>('idle')
  const [note, setNote] = useState('')
  const refresh = () => qc.invalidateQueries({ queryKey: ['tutorial-queue'] })
  const done = (r: { message: string }) => { onMsg({ ok: true, text: r.message }); setMode('idle'); setNote(''); refresh() }
  const fail = (e: unknown) => onMsg({ ok: false, text: errorText(e) })
  const approve = useMutation({ mutationFn: () => approveTutorial(t.id), onSuccess: done, onError: fail })
  const sendBack = useMutation({ mutationFn: () => sendBackTutorial(t.id, note.trim()), onSuccess: done, onError: fail })
  const remove = useMutation({ mutationFn: () => deleteTutorial(t.id), onSuccess: done, onError: fail })
  const busy = approve.isPending || sendBack.isPending || remove.isPending

  return <article className="overflow-hidden rounded-lg border bg-card">
    <video src={t.videoUrl} poster={t.posterUrl || undefined} controls preload="metadata" playsInline className="aspect-video w-full bg-black" />
    <div className="space-y-3 p-4">
      <div>
        <p className="font-semibold leading-tight">{t.title}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {t.coach?.name || 'Coach'} · {t.topic} · {t.level} · {mmss(t.durationSec)} · {Math.round(t.sizeBytes / 1024 / 1024)} MB · sent {when(t.submittedAt)}
          {t.status === 'approved' ? ` · ${t.views} views` : ''}
        </p>
      </div>
      {t.description && <p className="text-sm text-muted-foreground">{t.description}</p>}
      {t.status === 'changes' && t.reviewNote && <p className="rounded-md bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-300">Your note: {t.reviewNote}</p>}

      {mode === 'note' && <form className="space-y-2" onSubmit={e => { e.preventDefault(); if (note.trim().length >= 4) sendBack.mutate() }}>
        <Textarea autoFocus rows={3} maxLength={600} value={note} onChange={e => setNote(e.target.value)}
          placeholder={t.status === 'approved' ? 'Why it is coming down, and what the coach should change.' : 'What should the coach change? They get this by email.'} />
        <div className="flex gap-2">
          <Button type="submit" size="sm" disabled={note.trim().length < 4 || busy}>{t.status === 'approved' ? 'Take down and tell the coach' : 'Send back to the coach'}</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setMode('idle')}>Cancel</Button>
        </div>
      </form>}

      {mode === 'delete' && <div className="flex flex-wrap items-center gap-2 text-sm">Delete this video for good? The coach isn't told.
        <Button size="sm" variant="destructive" disabled={busy} onClick={() => remove.mutate()}>Yes, delete</Button>
        <Button size="sm" variant="ghost" onClick={() => setMode('idle')}>Keep</Button>
      </div>}

      {mode === 'idle' && <div className="flex flex-wrap gap-2">
        {t.status !== 'approved' && <Button size="sm" disabled={busy} onClick={() => approve.mutate()}><Check className="mr-1 h-4 w-4" />Approve and publish</Button>}
        {t.status === 'pending' && <Button size="sm" variant="outline" onClick={() => setMode('note')}><Undo2 className="mr-1 h-4 w-4" />Send back</Button>}
        {t.status === 'approved' && <>
          <Button size="sm" variant="outline" asChild><a href={`${SITE}/vault/tutorials/${t.id}`} target="_blank" rel="noreferrer"><ExternalLink className="mr-1 h-4 w-4" />View</a></Button>
          <Button size="sm" variant="outline" onClick={() => setMode('note')}><Undo2 className="mr-1 h-4 w-4" />Take down</Button>
        </>}
        <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setMode('delete')}><Trash2 className="mr-1 h-4 w-4" />Delete</Button>
      </div>}
    </div>
  </article>
}
