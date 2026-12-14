import { createSiteReview, deleteSiteReview, getSiteContentAdmin, getSiteCopySchema, updateSiteContent, updateSiteCopy } from '@/apis/endpoints'
import { EmptyState, ErrorState, LoadingState, PageHeader, Panel } from '@/components/page/page'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useCloudinary } from '@/hooks/use-cloudinary'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { ImagePlus, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'

export const Route = createFileRoute('/_admin/website/text')({ component: SiteContentManager })
const linkFields:any = { facebookLink:'Facebook',instagramLink:'Instagram',linkedinLink:'LinkedIn',xLink:'X / Twitter',youtubeLink:'YouTube',privacyLink:'Privacy policy',termsLink:'Terms of service',cookieLink:'Cookie policy' }

/**
 * Website copy editor. Both the fields and their grouping come from the server's copy
 * registry, so adding editable text to the site needs no change here.
 */
function CopyEditor(){
  const qc=useQueryClient()
  const {data:groups=[],isLoading:loadingSchema}=useQuery({queryKey:['site-copy-schema'],queryFn:getSiteCopySchema})
  const {data,isLoading:loadingCopy}=useQuery({queryKey:['site-content-admin'],queryFn:getSiteContentAdmin})
  const [page,setPage]=useState('')
  const [draft,setDraft]=useState<Record<string,string>>({})
  const saved:Record<string,string>=data?.copy||{}

  useEffect(()=>{if(groups.length&&!page)setPage(groups[0].id)},[groups,page])

  const save=useMutation({
    mutationFn:updateSiteCopy,
    onSuccess:result=>{
      // Re-seed from the server's resolved copy so the form shows exactly what the site renders.
      qc.setQueryData(['site-content-admin'],(current:any)=>({...(current||{}),copy:result.copy}))
      qc.invalidateQueries({queryKey:['site-content']})
      setDraft({})
    },
  })

  const valueFor=(key:string)=>draft[key]??saved[key]??''
  const edit=(key:string,value:string)=>setDraft(current=>({...current,[key]:value}))
  const changedKeys=Object.keys(draft).filter(key=>draft[key]!==(saved[key]??''))
  const revert=()=>setDraft({})

  if(loadingSchema||loadingCopy)return <p className="text-sm text-muted-foreground">Loading website copy…</p>
  const active=groups.find((group:any)=>group.id===page)

  return <div className="space-y-6">
    <div className="flex flex-wrap items-center gap-2">
      {groups.map((group:any)=><Button key={group.id} size="sm" variant={page===group.id?'default':'outline'} onClick={()=>setPage(group.id)}>{group.label}</Button>)}
      <span className="ml-auto flex items-center gap-3 text-sm text-muted-foreground">
        {changedKeys.length>0&&<>
          <span>{changedKeys.length} unsaved change{changedKeys.length===1?'':'s'}</span>
          <Button size="sm" variant="ghost" onClick={revert}>Revert</Button>
        </>}
        <Button size="sm" onClick={()=>save.mutate(Object.fromEntries(changedKeys.map(key=>[key,draft[key]])))} disabled={!changedKeys.length||save.isPending}>
          {save.isPending?'Saving…':'Save copy'}
        </Button>
      </span>
    </div>

    {save.isError&&<p className="text-sm text-destructive">That copy could not be saved. Try again.</p>}

    <div className="grid gap-5 md:grid-cols-2">
      {active?.fields.map((field:any)=>{
        const isChanged=changedKeys.includes(field.key)
        return <label key={field.key} className={`grid gap-2 text-sm font-medium ${field.type==='text'?'md:col-span-2':''}`}>
          <span className="flex items-center gap-2">
            {field.label}
            {isChanged&&<i className="not-italic text-xs font-normal text-amber-600">edited</i>}
          </span>
          {field.type==='text'
            ? <Textarea className="min-h-24" value={valueFor(field.key)} onChange={e=>edit(field.key,e.target.value)}/>
            : <Input value={valueFor(field.key)} onChange={e=>edit(field.key,e.target.value)}/>}
          <span className="text-xs font-normal text-muted-foreground">{field.key}</span>
        </label>
      })}
    </div>
    <p className="text-xs text-muted-foreground">Press Enter inside a field to add a line break where the design supports one (page headings).</p>
  </div>
}

type Review = { _id: string, name: string, role: string, reviewContent: string, imageUrl?: string }
const TABS = [
  ['pages', 'Page text'], ['images', 'Page photos'], ['reviews', 'Testimonials'], ['sponsors', 'Sponsor logos'], ['links', 'Footer links'],
] as const
type Tab = typeof TABS[number][0]
const PAGE_IMAGES: Array<[string, string]> = [['homePageAboutImg', 'Home page: about'], ['homePageCoachImg', 'Home page: coaches'], ['aboutPageImg', 'About page']]
const blankReview = { name: '', role: 'Student Member', reviewContent: '', imageUrl: '' }

/**
 * Everything written on the website, its photos, testimonials, sponsor logos and footer links.
 * Page text saves on its own; the other tabs share "Save changes". (The photo gallery has its
 * own page under Website → Gallery.)
 */
function SiteContentManager() {
  const qc = useQueryClient()
  const { uploadFile } = useCloudinary()
  const q = useQuery({ queryKey: ['site-content-admin'], queryFn: getSiteContentAdmin })
  const [tab, setTab] = useState<Tab>('pages')
  const [pages, setPages] = useState<Record<string, string>>({})
  const [links, setLinks] = useState<Record<string, string>>({})
  const [sponsors, setSponsors] = useState<string[]>([])
  const [review, setReview] = useState(blankReview)
  const [uploading, setUploading] = useState('')
  const [saved, setSaved] = useState(false)
  useEffect(() => { if (q.data) { setPages(q.data.pages || {}); setLinks(q.data.links || {}); setSponsors(q.data.sponsors || []) } }, [q.data])
  const refresh = (content: unknown) => { qc.setQueryData(['site-content-admin'], content); qc.invalidateQueries({ queryKey: ['site-content'] }) }
  const save = useMutation({ mutationFn: updateSiteContent, onSuccess: c => { refresh(c); setSaved(true); setTimeout(() => setSaved(false), 3000) } })
  const addReview = useMutation({ mutationFn: createSiteReview, onSuccess: c => { refresh(c); setReview(blankReview) } })
  const removeReview = useMutation({ mutationFn: deleteSiteReview, onSuccess: refresh })
  const upload = async (file: File | undefined, target: string) => {
    if (!file) return
    setUploading(target)
    try {
      const url = await uploadFile(file)
      if (!url) return
      if (target === 'sponsors') setSponsors(v => [...v, url])
      else if (target === 'review') setReview(v => ({ ...v, imageUrl: url }))
      else setPages(v => ({ ...v, [target]: url }))
    } finally { setUploading('') }
  }
  const uploadButton = (target: string, label: string) => (
    <Button variant="outline" size="sm" asChild disabled={uploading === target}>
      <label className="cursor-pointer"><ImagePlus className="mr-2 h-4 w-4" />{uploading === target ? 'Uploading…' : label}<input className="sr-only" type="file" accept="image/*" onChange={e => upload(e.target.files?.[0], target)} /></label>
    </Button>
  )
  return (
    <>
      <PageHeader title="Site content" description="The words on every page, page photos, testimonials, sponsor logos and footer links."
        actions={tab !== 'pages' && tab !== 'reviews' ? <>{saved && <span className="text-sm text-[#4d7a00] dark:text-[#a6e22e]">Saved</span>}<Button onClick={() => save.mutate({ pages, links, sponsors })} disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save changes'}</Button></> : undefined} />
      {q.isLoading ? <LoadingState text="Loading site content…" /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : (
        <>
          <nav className="mb-6 flex gap-1 overflow-x-auto border-b" role="tablist">
            {TABS.map(([id, label]) => <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm ${tab === id ? 'border-foreground font-medium' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>{label}</button>)}
          </nav>
          {/* Page text has its own save, so an edit there never overwrites the other tabs. */}
          {tab === 'pages' && <CopyEditor />}
          {tab === 'images' && (
            <div className="grid gap-4 md:grid-cols-3">
              {PAGE_IMAGES.map(([key, label]) => (
                <Panel key={key} title={label}>
                  {pages[key] ? <img src={pages[key]} alt="" className="mb-3 h-40 w-full rounded-md object-cover" /> : <div className="mb-3 grid h-40 place-items-center rounded-md border border-dashed text-sm text-muted-foreground">No photo</div>}
                  {uploadButton(key, pages[key] ? 'Replace photo' : 'Upload photo')}
                </Panel>
              ))}
            </div>
          )}
          {tab === 'reviews' && (
            <div className="space-y-6">
              <Panel title="Add a testimonial" description="Shown on the home page. It's published as soon as you add it.">
                <div className="grid gap-3 md:grid-cols-2">
                  <Input placeholder="Name" value={review.name} onChange={e => setReview({ ...review, name: e.target.value })} aria-label="Name" />
                  <Input placeholder="Role, e.g. Student Member" value={review.role} onChange={e => setReview({ ...review, role: e.target.value })} aria-label="Role" />
                  <Textarea className="md:col-span-2" placeholder="What they said" value={review.reviewContent} onChange={e => setReview({ ...review, reviewContent: e.target.value })} aria-label="Testimonial" />
                  <div className="flex flex-wrap items-center gap-3">
                    {review.imageUrl && <img src={review.imageUrl} alt="" className="h-10 w-10 rounded-full object-cover" />}
                    {uploadButton('review', review.imageUrl ? 'Change photo' : 'Add photo')}
                    <Button size="sm" onClick={() => addReview.mutate(review)} disabled={!review.name || !review.reviewContent || addReview.isPending}><Plus className="mr-2 h-4 w-4" />Add testimonial</Button>
                  </div>
                </div>
              </Panel>
              {!(q.data?.reviews || []).length ? <EmptyState title="No testimonials yet." /> : (
                <ul className="space-y-3">
                  {(q.data.reviews as Review[]).map(r => (
                    <li key={r._id} className="flex items-center gap-4 rounded-lg border bg-card p-4">
                      {r.imageUrl ? <img src={r.imageUrl} alt="" className="h-12 w-12 rounded-full object-cover" /> : <span className="grid h-12 w-12 place-items-center rounded-full bg-muted font-semibold">{r.name.charAt(0)}</span>}
                      <div className="min-w-0 flex-1"><p className="font-medium">{r.name} <span className="text-sm font-normal text-muted-foreground">· {r.role}</span></p><p className="text-sm text-muted-foreground">{r.reviewContent}</p></div>
                      <Button size="icon" variant="ghost" aria-label={`Remove ${r.name}'s testimonial`} onClick={() => { if (window.confirm(`Remove ${r.name}'s testimonial from the website?`)) removeReview.mutate(r._id) }}><Trash2 className="h-4 w-4" /></Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {tab === 'sponsors' && (
            <Panel title="Sponsor logos" description="Shown in the sponsors strip. Remember to save." actions={uploadButton('sponsors', 'Upload logo')}>
              {!sponsors.length ? <EmptyState title="No sponsor logos." /> : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {sponsors.map((url, i) => (
                    <div key={`${url}-${i}`} className="relative overflow-hidden rounded-md border bg-white">
                      <img src={url} alt="" className="h-32 w-full object-contain p-3" />
                      <Button className="absolute right-2 top-2" size="icon" variant="destructive" aria-label="Remove logo" onClick={() => setSponsors(sponsors.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          )}
          {tab === 'links' && (
            <Panel title="Footer links" description="Social accounts and policy pages linked in the website footer. Leave a box empty to hide that link.">
              <div className="grid gap-4 md:grid-cols-2">
                {Object.entries(linkFields).map(([key, label]: any) => <label key={key} className="grid gap-1.5 text-sm font-medium">{label}<Input type="url" placeholder="https://" value={links[key] || ''} onChange={e => setLinks({ ...links, [key]: e.target.value })} /></label>)}
              </div>
            </Panel>
          )}
        </>
      )}
    </>
  )
}
