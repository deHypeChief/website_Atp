import {
  captionVaultPhoto, createVaultAlbum, deleteVaultAlbum, deleteVaultPhoto, getVaultAlbum, getVaultAlbums,
  orderVaultPhotos, updateVaultAlbum, uploadVaultPhoto, type VaultAlbum, type VaultPhoto,
} from '@/apis/endpoints'
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/page/page'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { resizePhoto } from '@/features/vault/resize'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, ArrowRight, ExternalLink, ImagePlus, Images, Plus, Star, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

export const Route = createFileRoute('/_admin/website/vault')({
  validateSearch: (search: Record<string, unknown>) => ({ album: typeof search.album === 'string' ? search.album : undefined }),
  component: VaultManager,
})

const SITE = 'https://atpinternational.org'
const errorText = (e: unknown) => (e as { response?: { data?: { message?: string } } })?.response?.data?.message || (e as Error)?.message || 'Something went wrong. Try again.'
const dateText = (d: string | null) => d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'No date'

/**
 * The picture vault shown at /vault on the website: albums of photographs from tournaments,
 * the junior championship, training and club life. An album stays a draft until it is published.
 */
function VaultManager() {
  const { album } = Route.useSearch()
  return album ? <AlbumEditor id={album} /> : <AlbumList />
}

function AlbumList() {
  const navigate = useNavigate()
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ['vault-albums'], queryFn: getVaultAlbums })
  const [creating, setCreating] = useState(false)
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const create = useMutation({
    mutationFn: () => createVaultAlbum({ title: title.trim(), date: date || null }),
    onSuccess: r => navigate({ to: '/website/vault', search: { album: r.album.id } as never }),
  })
  if (isLoading) return <LoadingState text="Loading the picture vault…" />
  if (isError) return <ErrorState error={error} retry={refetch} />
  const albums = data?.albums || []

  return <div className="space-y-6">
    <PageHeader title="Picture vault" description="Albums of photographs on the website’s picture vault"
      actions={<div className="flex gap-2">
        <Button variant="outline" asChild><a href={`${SITE}/vault`} target="_blank" rel="noreferrer"><ExternalLink className="mr-2 h-4 w-4" />View on the website</a></Button>
        <Button onClick={() => setCreating(true)}><Plus className="mr-2 h-4 w-4" />New album</Button>
      </div>} />

    {creating && <form className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-4" onSubmit={e => { e.preventDefault(); if (title.trim().length >= 2) create.mutate() }}>
      <label className="flex min-w-[260px] flex-1 flex-col gap-1 text-xs font-medium text-muted-foreground">Album title
        <Input autoFocus value={title} onChange={e => setTitle(e.target.value)} placeholder="ATP Junior Championship 2026" maxLength={120} />
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">Date of the event
        <Input type="date" value={date} onChange={e => setDate(e.target.value)} />
      </label>
      <Button type="submit" disabled={title.trim().length < 2 || create.isPending}>{create.isPending ? 'Creating…' : 'Create album'}</Button>
      <Button type="button" variant="ghost" onClick={() => setCreating(false)}>Cancel</Button>
      {create.isError && <p className="w-full text-sm text-destructive">{errorText(create.error)}</p>}
    </form>}

    {!albums.length && !creating
      ? <EmptyState icon={<Images className="h-6 w-6" />} title="No albums yet" text="Create an album for an event, then upload its photos. It goes on the website when you publish it."
        action={<Button onClick={() => setCreating(true)}><Plus className="mr-2 h-4 w-4" />New album</Button>} />
      : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {albums.map(a => <Link key={a.id} to="/website/vault" search={{ album: a.id } as never} className="group overflow-hidden rounded-lg border bg-card transition hover:shadow-md">
          <div className="relative aspect-[4/3] bg-muted">
            {a.cover ? <img src={a.cover.thumbUrl} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-muted-foreground"><ImagePlus className="h-7 w-7" /></div>}
            <span className={`absolute left-2 top-2 rounded-full px-2.5 py-1 text-[11px] font-semibold ${a.published ? 'bg-[#8bd000] text-black' : 'bg-amber-400 text-black'}`}>{a.published ? 'On the website' : 'Draft'}</span>
          </div>
          <div className="space-y-1 p-3">
            <p className="font-semibold leading-tight group-hover:underline">{a.title}</p>
            <p className="text-xs text-muted-foreground">{dateText(a.date)} · {a.count} {a.count === 1 ? 'photo' : 'photos'}</p>
          </div>
        </Link>)}
      </div>}
    <p className="text-xs text-muted-foreground">Photos from the old gallery still show on the website as the “Club moments” album. Manage them under <Link to="/website/gallery" className="underline">Club moments</Link>.</p>
  </div>
}

type Upload = { name: string, state: 'waiting' | 'working' | 'done' | 'failed', error?: string }

function AlbumEditor({ id }: { id: string }) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const { data: album, isLoading, isError, error, refetch } = useQuery({ queryKey: ['vault-album', id], queryFn: () => getVaultAlbum(id) })
  const { data: list } = useQuery({ queryKey: ['vault-albums'], queryFn: getVaultAlbums })
  const tags = list?.tags || ['Juniors', 'Tournaments', 'Training', 'Community', 'Events', 'Kit']
  const [msg, setMsg] = useState<{ ok: boolean, text: string } | null>(null)
  const [order, setOrder] = useState<VaultPhoto[] | null>(null)
  const [uploads, setUploads] = useState<Upload[]>([])
  const [dragging, setDragging] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const busy = uploads.some(u => u.state === 'waiting' || u.state === 'working')

  const refresh = () => { qc.invalidateQueries({ queryKey: ['vault-album', id] }); qc.invalidateQueries({ queryKey: ['vault-albums'] }) }
  const save = useMutation({
    mutationFn: (patch: Parameters<typeof updateVaultAlbum>[1]) => updateVaultAlbum(id, patch),
    onSuccess: r => { qc.setQueryData(['vault-album', id], r.album); qc.invalidateQueries({ queryKey: ['vault-albums'] }); setMsg({ ok: true, text: r.message }) },
    onError: e => setMsg({ ok: false, text: errorText(e) }),
  })
  const saveOrder = useMutation({
    mutationFn: (ids: string[]) => orderVaultPhotos(id, ids),
    onSuccess: r => { qc.setQueryData(['vault-album', id], r.album); setOrder(null); setMsg({ ok: true, text: r.message }) },
    onError: e => setMsg({ ok: false, text: errorText(e) }),
  })
  const removeAlbum = useMutation({
    mutationFn: () => deleteVaultAlbum(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['vault-albums'] }); navigate({ to: '/website/vault', search: { album: undefined } as never }) },
    onError: e => setMsg({ ok: false, text: errorText(e) }),
  })

  // Leaving mid-upload would stop the queue, so the browser asks first.
  useEffect(() => {
    if (!busy) return
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [busy])

  const addFiles = async (files: File[]) => {
    const images = files.filter(f => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic)$/i.test(f.name))
    if (!images.length) return
    const start = uploads.length
    setUploads(current => [...current, ...images.map(f => ({ name: f.name, state: 'waiting' as const }))])
    let next = 0
    const mark = (i: number, patch: Partial<Upload>) => setUploads(current => current.map((u, n) => n === start + i ? { ...u, ...patch } : u))
    // Three at a time: quick on a good connection without choking a weak one.
    const worker = async () => {
      while (next < images.length) {
        const i = next++
        mark(i, { state: 'working' })
        try {
          const photo = await resizePhoto(images[i])
          await uploadVaultPhoto(id, photo)
          mark(i, { state: 'done' })
        } catch (e) {
          mark(i, { state: 'failed', error: errorText(e) })
        }
      }
    }
    await Promise.all([worker(), worker(), worker()])
    refresh()
  }

  if (isLoading) return <LoadingState text="Loading the album…" />
  if (isError || !album) return <ErrorState error={error} retry={refetch} />
  const photos = order || album.photos || []
  const done = uploads.filter(u => u.state === 'done').length
  const failed = uploads.filter(u => u.state === 'failed')

  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction
    if (target < 0 || target >= photos.length) return
    const nextOrder = [...photos]
    ;[nextOrder[index], nextOrder[target]] = [nextOrder[target], nextOrder[index]]
    setOrder(nextOrder)
  }

  return <div className="space-y-6">
    <PageHeader title={album.title} description={`${album.count} ${album.count === 1 ? 'photo' : 'photos'} · ${album.published ? 'On the website' : 'Draft, not on the website'}`}
      back={{ to: '/website/vault', label: 'All albums' }}
      actions={<div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm font-medium">
          <Switch checked={album.published} disabled={save.isPending || (!album.published && !album.count)} onCheckedChange={published => save.mutate({ published })} />
          {album.published ? 'Published' : 'Publish'}
        </label>
        {album.published && <Button variant="outline" asChild><a href={`${SITE}/vault/${album.slug}`} target="_blank" rel="noreferrer"><ExternalLink className="mr-2 h-4 w-4" />View</a></Button>}
      </div>} />

    {msg && <p className={`text-sm ${msg.ok ? 'text-[#4d7a00] dark:text-[#a6e22e]' : 'text-destructive'}`}>{msg.text}</p>}

    <AlbumDetails album={album} tags={tags} saving={save.isPending} onSave={patch => save.mutate(patch)} />

    <section
      className={`rounded-lg border-2 border-dashed p-6 text-center transition ${dragging ? 'border-[#8bd000] bg-[#8bd000]/10' : 'border-muted-foreground/30'}`}
      onDragOver={e => { e.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)}
      onDrop={e => { e.preventDefault(); setDragging(false); addFiles(Array.from(e.dataTransfer.files)) }}>
      <ImagePlus className="mx-auto mb-2 h-7 w-7 text-muted-foreground" />
      <p className="text-sm font-medium">Drop photos here, or</p>
      <Button variant="outline" className="mt-2" asChild>
        <label className="cursor-pointer">Choose photos
          <input className="sr-only" type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={e => { addFiles(Array.from(e.target.files || [])); e.target.value = '' }} />
        </label>
      </Button>
      <p className="mt-2 text-xs text-muted-foreground">Choose as many as you like. Each photo is resized in your browser first, so uploads are quick and location data is removed.</p>
      {uploads.length > 0 && <div className="mx-auto mt-4 max-w-md text-left">
        <div className="mb-1 flex justify-between text-xs"><span>{busy ? `Uploading ${done + failed.length + 1} of ${uploads.length}…` : `Uploaded ${done} of ${uploads.length}`}</span>{!busy && <button className="underline" onClick={() => setUploads([])}>Clear</button>}</div>
        <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-[#8bd000] transition-all" style={{ width: `${Math.round(((done + failed.length) / uploads.length) * 100)}%` }} /></div>
        {failed.length > 0 && <ul className="mt-2 space-y-0.5 text-xs text-destructive">{failed.map((u, i) => <li key={i}>{u.name}: {u.error}</li>)}</ul>}
      </div>}
    </section>

    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">Photos</h2>
        {order && <><span className="text-sm text-amber-600">Order not saved</span>
          <Button size="sm" onClick={() => saveOrder.mutate(order.map(p => p.id))} disabled={saveOrder.isPending}>{saveOrder.isPending ? 'Saving…' : 'Save order'}</Button>
          <Button size="sm" variant="ghost" onClick={() => setOrder(null)}>Undo</Button></>}
      </div>
      {!photos.length
        ? <p className="rounded-lg border p-8 text-center text-sm text-muted-foreground">No photos yet. Add some above, then publish the album.</p>
        : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {photos.map((p, index) => <PhotoCard key={p.id} albumId={id} photo={p} index={index} total={photos.length}
            isCover={(album.cover?.id || photos[0]?.id) === p.id} reordering={Boolean(order)}
            onCover={() => save.mutate({ cover: p.id })} onMove={d => move(index, d)} onMsg={setMsg} onChanged={refresh} />)}
        </div>}
    </section>

    <section className="rounded-lg border border-destructive/30 p-4">
      {!confirmDelete
        ? <Button variant="ghost" className="text-destructive" onClick={() => setConfirmDelete(true)}><Trash2 className="mr-2 h-4 w-4" />Delete this album</Button>
        : <div className="flex flex-wrap items-center gap-3"><span className="text-sm">Delete “{album.title}” and all {album.count} photos? This can’t be undone.</span>
          <Button variant="destructive" onClick={() => removeAlbum.mutate()} disabled={removeAlbum.isPending || busy}>Yes, delete it</Button>
          <Button variant="ghost" onClick={() => setConfirmDelete(false)}>Keep it</Button></div>}
    </section>
  </div>
}

function AlbumDetails({ album, tags, saving, onSave }: { album: VaultAlbum, tags: string[], saving: boolean, onSave: (patch: Parameters<typeof updateVaultAlbum>[1]) => void }) {
  const [title, setTitle] = useState(album.title)
  const [date, setDate] = useState(album.date ? album.date.slice(0, 10) : '')
  const [place, setPlace] = useState(album.place)
  const [story, setStory] = useState(album.story)
  const [chosen, setChosen] = useState<string[]>(album.tags)
  useEffect(() => { setTitle(album.title); setDate(album.date ? album.date.slice(0, 10) : ''); setPlace(album.place); setStory(album.story); setChosen(album.tags) }, [album.id, album.title, album.date, album.place, album.story, album.tags])
  const dirty = title.trim() !== album.title || date !== (album.date ? album.date.slice(0, 10) : '') || place.trim() !== album.place || story.trim() !== album.story || chosen.join() !== album.tags.join()

  return <form className="grid gap-4 rounded-lg border bg-card p-4 md:grid-cols-2" onSubmit={e => {
    e.preventDefault()
    onSave({ title: title.trim(), date: date || null, place: place.trim(), story: story.trim(), tags: chosen })
  }}>
    <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">Title
      <Input value={title} onChange={e => setTitle(e.target.value)} maxLength={120} required minLength={2} />
    </label>
    <div className="grid grid-cols-2 gap-3">
      <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">Date
        <Input type="date" value={date} onChange={e => setDate(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">Place
        <Input value={place} onChange={e => setPlace(e.target.value)} maxLength={120} placeholder="Abuja" />
      </label>
    </div>
    <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground md:col-span-2">The story (shown at the top of the album)
      <Textarea value={story} onChange={e => setStory(e.target.value)} maxLength={800} rows={3} placeholder="What happened, who took part, and what the children went home with." />
    </label>
    <div className="md:col-span-2">
      <p className="mb-1.5 text-xs font-medium text-muted-foreground">Tags (visitors filter albums by these)</p>
      <div className="flex flex-wrap gap-2">
        {tags.map(t => {
          const on = chosen.includes(t)
          return <button type="button" key={t} aria-pressed={on} onClick={() => setChosen(c => on ? c.filter(x => x !== t) : [...c, t])}
            className={`rounded-full border px-3 py-1 text-xs font-semibold ${on ? 'border-transparent bg-foreground text-background' : 'hover:bg-muted'}`}>{t}</button>
        })}
      </div>
    </div>
    <div className="flex items-center gap-3 md:col-span-2">
      <Button type="submit" disabled={!dirty || saving || title.trim().length < 2}>{saving ? 'Saving…' : 'Save details'}</Button>
      <span className="text-xs text-muted-foreground">Website address: /vault/{album.slug}</span>
    </div>
  </form>
}

function PhotoCard({ albumId, photo, index, total, isCover, reordering, onCover, onMove, onMsg, onChanged }: {
  albumId: string, photo: VaultPhoto, index: number, total: number, isCover: boolean, reordering: boolean,
  onCover: () => void, onMove: (direction: -1 | 1) => void, onMsg: (m: { ok: boolean, text: string }) => void, onChanged: () => void,
}) {
  const [confirm, setConfirm] = useState(false)
  const saved = useRef(photo.caption)
  const caption = useMutation({
    mutationFn: (text: string) => captionVaultPhoto(albumId, photo.id, text),
    onSuccess: (_, text) => { saved.current = text; onMsg({ ok: true, text: 'Caption saved' }) },
    onError: e => onMsg({ ok: false, text: errorText(e) }),
  })
  const remove = useMutation({
    mutationFn: () => deleteVaultPhoto(albumId, photo.id),
    onSuccess: r => { onMsg({ ok: true, text: r.count ? 'Photo removed' : 'Photo removed. The album is empty, so it is off the website until you add photos.' }); onChanged() },
    onError: e => onMsg({ ok: false, text: errorText(e) }),
  })
  return <figure className={`overflow-hidden rounded-lg border bg-card ${isCover ? 'ring-2 ring-[#8bd000]' : ''}`}>
    <div className="relative aspect-[4/3] bg-muted">
      <img src={photo.thumbUrl} alt={photo.caption} className="h-full w-full object-cover" loading="lazy" />
      {isCover && <span className="absolute left-2 top-2 rounded-full bg-[#8bd000] px-2 py-0.5 text-[11px] font-bold text-black">Cover</span>}
    </div>
    <figcaption className="space-y-2 p-2">
      <Input defaultValue={photo.caption} maxLength={200} placeholder="Caption (optional)" aria-label={`Caption for photo ${index + 1}`} className="h-8 text-xs"
        onBlur={e => { const v = e.target.value.trim(); if (v !== saved.current) caption.mutate(v) }} />
      <div className="flex items-center justify-between gap-1">
        <span className="flex gap-0.5">
          <Button size="icon" variant="ghost" className="h-7 w-7" aria-label="Move earlier" disabled={index === 0} onClick={() => onMove(-1)}><ArrowLeft className="h-4 w-4" /></Button>
          <Button size="icon" variant="ghost" className="h-7 w-7" aria-label="Move later" disabled={index === total - 1} onClick={() => onMove(1)}><ArrowRight className="h-4 w-4" /></Button>
        </span>
        {!confirm
          ? <span className="flex gap-0.5">
            <Button size="icon" variant="ghost" className="h-7 w-7" aria-label="Use as the album cover" title="Use as cover" disabled={isCover || reordering} onClick={onCover}><Star className="h-4 w-4" /></Button>
            <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" aria-label="Remove photo" disabled={reordering} onClick={() => setConfirm(true)}><Trash2 className="h-4 w-4" /></Button>
          </span>
          : <span className="flex items-center gap-1 text-[11px]">Remove?
            <Button size="sm" variant="destructive" className="h-7 px-2 text-[11px]" disabled={remove.isPending} onClick={() => remove.mutate()}>Yes</Button>
            <Button size="sm" variant="ghost" className="h-7 px-2 text-[11px]" onClick={() => setConfirm(false)}>No</Button>
          </span>}
      </div>
    </figcaption>
  </figure>
}
