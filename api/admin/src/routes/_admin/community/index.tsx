import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, EyeOff, MessageSquare, Pencil, Pin, Plus, Trash2 } from 'lucide-react'
import { createCommunityTopic, deleteCommunityTopic, getCommunityCommentsAdmin, getCommunityTopicsAdmin, moderateCommunityComment, updateCommunityTopic } from '@/apis/endpoints'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { EmptyState, ErrorState, LoadingState, PageHeader, StatCard } from '@/components/page/page'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/_admin/community/')({ component: Clubhouse })

type Topic = { _id: string, title: string, prompt: string, tag: string, status: 'draft' | 'published' | 'locked', pinned: boolean, replyCount?: number, reportCount?: number, author?: { fullName?: string, username?: string } | null }
type Comment = { _id: string, body: string, status: 'visible' | 'removed', createdAt: string, reportCount?: number, topic?: { title: string }, author?: { fullName?: string, username?: string } }
const blank: Omit<Topic, '_id'> = { title: '', prompt: '', tag: 'Open court', status: 'draft', pinned: false }
const STATUS: Record<Topic['status'], { label: string, cls: string }> = {
  draft: { label: 'Draft', cls: 'bg-muted text-muted-foreground' },
  published: { label: 'Published', cls: 'bg-[#9be229]/20 text-[#3d6600] dark:text-[#a6e22e]' },
  locked: { label: 'Locked', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
}

/**
 * The Clubhouse on the members' dashboard: discussions the team starts, and members' replies.
 * Draft discussions aren't shown; locked ones are shown but take no new replies.
 */
function Clubhouse() {
  const qc = useQueryClient()
  const [tab, setTab] = useState<'topics' | 'replies'>('topics')
  const [editing, setEditing] = useState<Topic | 'new' | null>(null)
  const topics = useQuery({ queryKey: ['admin-community-topics'], queryFn: getCommunityTopicsAdmin })
  const comments = useQuery({ queryKey: ['admin-community-comments'], queryFn: getCommunityCommentsAdmin })
  const remove = useMutation({ mutationFn: deleteCommunityTopic, onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-community-topics'] }) })
  const moderate = useMutation({ mutationFn: moderateCommunityComment, onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-community-comments'] }) })
  const list: Topic[] = topics.data || []
  const replies: Comment[] = comments.data || []
  const weekAgo = Date.now() - 7 * 86_400_000
  return (
    <>
      <PageHeader title="Clubhouse" description="Discussions on the members' dashboard. Start one, then keep an eye on the replies: removing a reply hides it from members (you can restore it)."
        actions={<Button onClick={() => setEditing('new')}><Plus className="mr-2 h-4 w-4" />New discussion</Button>} />
      <TopicEditor topic={editing} onClose={() => setEditing(null)} />
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatCard label="Published discussions" value={list.filter(t => t.status === 'published').length} />
          <StatCard label="Drafts" value={list.filter(t => t.status === 'draft').length} />
          <StatCard label="Replies this week" value={replies.filter(c => new Date(c.createdAt).getTime() > weekAgo).length} />
          <StatCard label="Removed replies" value={replies.filter(c => c.status === 'removed').length} />
        </div>
        <nav className="flex gap-1 border-b" role="tablist">
          {([['topics', `Discussions (${list.length})`], ['replies', `Replies (${replies.length})`]] as const).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={cn('-mb-px border-b-2 px-3 py-2 text-sm', tab === id ? 'border-foreground font-medium' : 'border-transparent text-muted-foreground hover:text-foreground')}>{label}</button>
          ))}
        </nav>
        {tab === 'topics' ? (
          topics.isLoading ? <LoadingState /> : topics.isError ? <ErrorState error={topics.error} retry={() => topics.refetch()} /> : !list.length ? <EmptyState title="No discussions yet." text="Start one to get members talking." /> : (
            <ul className="space-y-3">
              {list.map(t => (
                <li key={t._id} className="flex flex-wrap items-center gap-4 rounded-lg border bg-card p-4">
                  {t.pinned ? <Pin className="h-4 w-4 text-[#9be229]" aria-label="Pinned" /> : <MessageSquare className="h-4 w-4 text-muted-foreground" />}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs"><span className="font-medium text-muted-foreground">{t.tag}</span><span className={`rounded-full px-2 py-0.5 font-semibold ${STATUS[t.status].cls}`}>{STATUS[t.status].label}</span>{!!t.reportCount && <span className="rounded-full bg-red-100 px-2 py-0.5 font-semibold text-red-700 dark:bg-red-950 dark:text-red-300">Reported {t.reportCount}×</span>}{t.author && <span className="text-muted-foreground">by {t.author.fullName || t.author.username}</span>}</div>
                    <p className="mt-1 font-medium">{t.title}</p>
                    <p className="text-sm text-muted-foreground">{t.replyCount || 0} {t.replyCount === 1 ? 'reply' : 'replies'}</p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => setEditing(t)}><Pencil className="mr-2 h-4 w-4" />Edit</Button>
                  <Button variant="ghost" size="icon" aria-label={`Delete ${t.title}`} onClick={() => { if (window.confirm(`Delete "${t.title}" and all its replies? This can't be undone.`)) remove.mutate(t._id) }}><Trash2 className="h-4 w-4" /></Button>
                </li>
              ))}
            </ul>
          )
        ) : (
          comments.isLoading ? <LoadingState /> : comments.isError ? <ErrorState error={comments.error} retry={() => comments.refetch()} /> : !replies.length ? <EmptyState title="No replies yet." /> : (
            <ul className="space-y-3">
              {replies.map(c => (
                <li key={c._id} className={cn('flex flex-wrap gap-4 rounded-lg border p-4', c.status === 'removed' ? 'bg-muted/50 opacity-70' : 'bg-card')}>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-muted-foreground"><b className="text-foreground">{c.author?.fullName || c.author?.username || 'Member'}</b> on {c.topic?.title || 'a deleted discussion'} · {new Date(c.createdAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</p>
                    <p className="mt-1.5 whitespace-pre-line text-sm">{c.body}</p>
                    {c.status === 'removed' && <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">Hidden from members</p>}
                    {!!c.reportCount && <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">Reported {c.reportCount}×</p>}
                  </div>
                  <Button variant="outline" size="sm" disabled={moderate.isPending} onClick={() => moderate.mutate({ id: c._id, status: c.status === 'visible' ? 'removed' : 'visible' })}>
                    {c.status === 'visible' ? <><EyeOff className="mr-2 h-4 w-4" />Remove</> : <><Eye className="mr-2 h-4 w-4" />Restore</>}
                  </Button>
                </li>
              ))}
            </ul>
          )
        )}
      </div>
    </>
  )
}

/** Start or edit a discussion, in a side panel. */
function TopicEditor({ topic, onClose }: { topic: Topic | 'new' | null, onClose: () => void }) {
  const qc = useQueryClient()
  const isNew = topic === 'new'
  const [form, setForm] = useState(blank)
  const [seed, setSeed] = useState<Topic | 'new' | null>(null)
  if (topic !== seed) { setSeed(topic); setForm(topic && topic !== 'new' ? { title: topic.title, prompt: topic.prompt, tag: topic.tag, status: topic.status, pinned: topic.pinned } : blank) }
  const save = useMutation({
    mutationFn: () => isNew ? createCommunityTopic(form) : updateCommunityTopic({ id: (topic as Topic)._id, payload: form }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin-community-topics'] }); onClose() },
  })
  return (
    <Sheet open={!!topic} onOpenChange={o => { if (!o) onClose() }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader className="text-left"><SheetTitle>{isNew ? 'Start a discussion' : 'Edit discussion'}</SheetTitle><SheetDescription>Members see published discussions in the Clubhouse on their dashboard.</SheetDescription></SheetHeader>
        <form className="mt-6 grid gap-4" onSubmit={e => { e.preventDefault(); save.mutate() }}>
          <div className="grid gap-1.5"><Label htmlFor="c-title">Title</Label><Input id="c-title" required value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="Best serve tip you've ever had?" /></div>
          <div className="grid gap-1.5"><Label htmlFor="c-prompt">Question for members</Label><Textarea id="c-prompt" required rows={4} value={form.prompt} onChange={e => setForm({ ...form, prompt: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5"><Label htmlFor="c-tag">Label</Label><Input id="c-tag" value={form.tag} onChange={e => setForm({ ...form, tag: e.target.value })} /></div>
            <div className="grid gap-1.5"><Label htmlFor="c-status">Status</Label>
              <select id="c-status" className="h-9 rounded-md border bg-background px-2 text-sm" value={form.status} onChange={e => setForm({ ...form, status: e.target.value as Topic['status'] })}>
                <option value="draft">Draft (not shown)</option><option value="published">Published</option><option value="locked">Locked (no new replies)</option>
              </select></div>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={form.pinned} onChange={e => setForm({ ...form, pinned: e.target.checked })} />Pin to the top</label>
          {save.isError && <p role="alert" className="text-sm text-red-600">{(save.error as any)?.response?.data?.message || "Couldn't save. Try again."}</p>}
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save discussion'}</Button></div>
        </form>
      </SheetContent>
    </Sheet>
  )
}
