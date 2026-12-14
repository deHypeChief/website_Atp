import { PageHeader } from '@/components/page/page'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { deleteHonour, getHonours, removeHonourPhoto, updateHonour, uploadHonourPhoto, type Honour } from '@/apis/endpoints'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { ImagePlus, Trash2 } from 'lucide-react'
import { useState } from 'react'

export const Route = createFileRoute('/_admin/tournaments/champions')({ component: Champions })

const errorText = (e: unknown) => (e as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Something went wrong. Try again.'

/**
 * The championship archive on the website's Tournaments page ("Earned on court"). Closing a
 * tournament adds its card here with the champion's and finalist's names; add their photos and
 * the card appears on the website.
 */
function Champions() {
  const { data: honours = [], isLoading } = useQuery({ queryKey: ['honours'], queryFn: getHonours })
  return (
    <div className="space-y-6 p-4 md:p-6">
      <PageHeader title="Champions" description="The champion and finalist cards on the website's Tournaments page. Closing a tournament adds its card here with their names. Add both photos and the card goes on the website." />
      {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p>
        : !honours.length ? <p className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">No cards yet. Close a tournament (Draw &amp; Results → Tournament draw → Close the tournament) once its final is in, and its champion and finalist appear here.</p>
        : <div className="grid gap-5 lg:grid-cols-2">{honours.map(h => <HonourCard key={h.id} honour={h} />)}</div>}
      <p className="text-xs text-muted-foreground">The six cards from 2023 and 2024 are built into the website and aren't listed here.</p>
    </div>
  )
}

function HonourCard({ honour }: { honour: Honour }) {
  const qc = useQueryClient()
  const [msg, setMsg] = useState<{ ok: boolean, text: string } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const refresh = () => qc.invalidateQueries({ queryKey: ['honours'] })
  const save = useMutation({
    mutationFn: (patch: Parameters<typeof updateHonour>[1]) => updateHonour(honour.id, patch),
    onSuccess: () => { setMsg({ ok: true, text: 'Saved' }); refresh() }, onError: e => setMsg({ ok: false, text: errorText(e) }),
  })
  const remove = useMutation({ mutationFn: () => deleteHonour(honour.id), onSuccess: refresh, onError: e => setMsg({ ok: false, text: errorText(e) }) })
  const field = (key: 'year' | 'edition' | 'division', label: string, className = '') => (
    <label className={`flex flex-col gap-1 text-[11px] font-medium text-muted-foreground ${className}`}>{label}
      <Input defaultValue={honour[key]} aria-label={label} className="h-8 text-sm text-foreground"
        onBlur={e => { const v = e.target.value.trim(); if (v !== honour[key]) save.mutate({ [key]: v }) }} />
    </label>
  )
  return (
    <article className="rounded-xl border bg-card p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="grid flex-1 grid-cols-[80px_1fr] gap-2">
          {field('year', 'Year')}
          {field('edition', 'Tournament')}
          {field('division', 'Division', 'col-span-2')}
        </div>
        <span className={`mt-5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ${honour.onWebsite ? 'bg-[#8bd000]/20 text-[#3d6600] dark:text-[#a6e22e]' : 'bg-amber-500/15 text-amber-700 dark:text-amber-400'}`}>
          {honour.onWebsite ? 'On the website' : 'Add both photos to show it'}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <PhotoSlot honour={honour} role="champion" onMsg={setMsg} onNameSave={name => save.mutate({ championName: name })} />
        <PhotoSlot honour={honour} role="finalist" onMsg={setMsg} onNameSave={name => save.mutate({ finalistName: name })} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {!confirmDelete
          ? <Button size="sm" variant="ghost" className="text-muted-foreground" onClick={() => setConfirmDelete(true)}><Trash2 className="mr-1 h-3.5 w-3.5" />Remove card</Button>
          : <><span className="text-xs">Remove this card and its photos from the website?</span>
              <Button size="sm" variant="destructive" onClick={() => remove.mutate()} disabled={remove.isPending}>Yes, remove</Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>Keep</Button></>}
        {msg && <span className={`text-xs ${msg.ok ? 'text-[#4d7a00] dark:text-[#a6e22e]' : 'text-red-600 dark:text-red-400'}`}>{msg.text}</span>}
      </div>
    </article>
  )
}

function PhotoSlot({ honour, role, onMsg, onNameSave }: { honour: Honour, role: 'champion' | 'finalist', onMsg: (m: { ok: boolean, text: string }) => void, onNameSave: (name: string) => void }) {
  const qc = useQueryClient()
  const person = honour[role]
  const label = role === 'champion' ? 'Champion' : 'Finalist'
  const upload = useMutation({
    mutationFn: (file: File) => uploadHonourPhoto(honour.id, role, file),
    onSuccess: r => { onMsg({ ok: true, text: r.message }); qc.invalidateQueries({ queryKey: ['honours'] }) },
    onError: e => onMsg({ ok: false, text: errorText(e) }),
  })
  const clear = useMutation({
    mutationFn: () => removeHonourPhoto(honour.id, role),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['honours'] }), onError: e => onMsg({ ok: false, text: errorText(e) }),
  })
  return (
    <div className="flex flex-col gap-2">
      <div className={`relative aspect-[4/5] overflow-hidden rounded-lg border ${role === 'champion' ? 'ring-2 ring-amber-400/70' : 'ring-2 ring-slate-400/60'}`}>
        {person.photo
          ? <img src={person.photo} alt={`${label}: ${person.name}`} className="h-full w-full object-cover" />
          : <div className="grid h-full w-full place-items-center bg-muted text-center text-xs text-muted-foreground"><span><ImagePlus className="mx-auto mb-1 h-6 w-6" />No photo yet</span></div>}
        <span className={`absolute left-2 top-2 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${role === 'champion' ? 'bg-amber-400 text-black' : 'bg-slate-300 text-black'}`}>{label}</span>
      </div>
      <Input defaultValue={person.name} aria-label={`${label} name`} className="h-8 text-sm"
        onBlur={e => { const v = e.target.value.trim(); if (v && v !== person.name) onNameSave(v) }} />
      <div className="flex gap-1.5">
        <label className={`flex-1 cursor-pointer rounded-md border px-2 py-1.5 text-center text-xs font-semibold ${upload.isPending ? 'pointer-events-none opacity-50' : 'hover:bg-muted'}`}>
          {upload.isPending ? 'Uploading…' : person.photo ? 'Replace photo' : 'Add photo'}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label={`${label} photo`}
            onChange={e => { const f = e.target.files?.[0]; if (f) upload.mutate(f); e.target.value = '' }} />
        </label>
        {person.photo && <Button size="sm" variant="ghost" className="h-auto px-2 text-xs" onClick={() => clear.mutate()} disabled={clear.isPending}>Remove</Button>}
      </div>
    </div>
  )
}
