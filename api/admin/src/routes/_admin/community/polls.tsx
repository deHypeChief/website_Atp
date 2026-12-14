import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Star, Trash2, X } from 'lucide-react'
import { createEngagement, deleteEngagement, getEngagementAdmin, updateEngagement } from '@/apis/endpoints'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { EmptyState, ErrorState, LoadingState, PageHeader, StatCard } from '@/components/page/page'

export const Route = createFileRoute('/_admin/community/polls')({ component: QuizAndPolls })

type Option = { _id?: string, label: string, isCorrect: boolean, votes?: number }
type Item = { _id: string, kind: 'poll' | 'quiz', question: string, kicker: string, explanation: string, status: 'draft' | 'published' | 'closed', featured: boolean, options: Option[], totalResponses?: number }
type Form = Omit<Item, '_id' | 'totalResponses'>
const blank = (): Form => ({ kind: 'poll', question: '', kicker: 'Clubhouse question', explanation: '', status: 'draft', featured: false, options: [{ label: '', isCorrect: false }, { label: '', isCorrect: false }] })
const STATUS: Record<Item['status'], { label: string, cls: string }> = {
  draft: { label: 'Draft', cls: 'bg-muted text-muted-foreground' },
  published: { label: 'Live', cls: 'bg-[#9be229]/20 text-[#3d6600] dark:text-[#a6e22e]' },
  closed: { label: 'Closed', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
}

/** Quick tennis polls and quizzes on the members' dashboard, with how people answered. */
function QuizAndPolls() {
  const qc = useQueryClient()
  const [editing, setEditing] = useState<Item | 'new' | null>(null)
  const q = useQuery({ queryKey: ['admin-engagement'], queryFn: getEngagementAdmin })
  const remove = useMutation({ mutationFn: deleteEngagement, onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-engagement'] }) })
  const items: Item[] = q.data || []
  return (
    <>
      <PageHeader title="Quiz & polls" description="Quick polls and quiz questions on the members' dashboard. A quiz has one correct answer and shows your explanation after someone answers."
        actions={<Button onClick={() => setEditing('new')}><Plus className="mr-2 h-4 w-4" />New poll or quiz</Button>} />
      <Editor item={editing} onClose={() => setEditing(null)} />
      {q.isLoading ? <LoadingState /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard label="Live" value={items.filter(i => i.status === 'published').length} />
            <StatCard label="Answers in total" value={items.reduce((n, i) => n + (i.totalResponses || 0), 0)} />
          </div>
          {!items.length ? <EmptyState title="No polls or quizzes yet." text="Ask members something quick to get them coming back." /> : (
            <ul className="space-y-3">
              {items.map(item => {
                const total = item.totalResponses || 0
                return (
                  <li key={item._id} className="rounded-lg border bg-card p-4">
                    <div className="flex flex-wrap items-start gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-semibold uppercase text-muted-foreground">{item.kind}</span>
                          <span className={`rounded-full px-2 py-0.5 font-semibold ${STATUS[item.status].cls}`}>{STATUS[item.status].label}</span>
                          {item.featured && <span className="inline-flex items-center gap-1 text-muted-foreground"><Star className="h-3 w-3" />Featured</span>}
                        </div>
                        <p className="mt-1 font-medium">{item.question}</p>
                        <p className="text-sm text-muted-foreground">{total} {total === 1 ? 'answer' : 'answers'}</p>
                      </div>
                      <Button variant="outline" size="sm" onClick={() => setEditing(item)}><Pencil className="mr-2 h-4 w-4" />Edit</Button>
                      <Button variant="ghost" size="icon" aria-label="Delete" onClick={() => { if (window.confirm('Delete this and its answers?')) remove.mutate(item._id) }}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                    <ul className="mt-3 space-y-1.5">
                      {item.options.map(o => {
                        const pct = total ? Math.round(((o.votes || 0) / total) * 100) : 0
                        return (
                          <li key={o._id || o.label} className="grid grid-cols-[minmax(0,14rem)_1fr_4.5rem] items-center gap-3 text-sm">
                            <span className="truncate">{o.label}{item.kind === 'quiz' && o.isCorrect && <span className="ml-1 text-xs text-[#4d7a00] dark:text-[#a6e22e]">(correct)</span>}</span>
                            <span className="h-2 rounded-full bg-muted"><span className="block h-full rounded-full bg-[#2d719f]" style={{ width: `${pct}%` }} /></span>
                            <span className="text-right tabular-nums text-muted-foreground">{o.votes || 0} · {pct}%</span>
                          </li>
                        )
                      })}
                    </ul>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </>
  )
}

/** Create or edit a poll or quiz, in a side panel. */
function Editor({ item, onClose }: { item: Item | 'new' | null, onClose: () => void }) {
  const qc = useQueryClient()
  const isNew = item === 'new'
  const [form, setForm] = useState<Form>(blank)
  const [seed, setSeed] = useState<Item | 'new' | null>(null)
  if (item !== seed) { setSeed(item); setForm(item && item !== 'new' ? { kind: item.kind, question: item.question, kicker: item.kicker, explanation: item.explanation, status: item.status, featured: item.featured, options: item.options.map(o => ({ ...o })) } : blank()) }
  const setOption = (i: number, patch: Partial<Option>) => setForm(f => ({ ...f, options: f.options.map((o, j) => j === i ? { ...o, ...patch } : patch.isCorrect ? { ...o, isCorrect: false } : o) }))
  const save = useMutation({
    mutationFn: () => isNew ? createEngagement(form) : updateEngagement({ id: (item as Item)._id, payload: form }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin-engagement'] }); onClose() },
  })
  const noAnswer = form.kind === 'quiz' && !form.options.some(o => o.isCorrect)
  return (
    <Sheet open={!!item} onOpenChange={o => { if (!o) onClose() }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader className="text-left"><SheetTitle>{isNew ? 'New poll or quiz' : 'Edit'}</SheetTitle><SheetDescription>Members answer on their dashboard. Live ones are shown; closed ones show their results.</SheetDescription></SheetHeader>
        <form className="mt-6 grid gap-4" onSubmit={e => { e.preventDefault(); if (!noAnswer) save.mutate() }}>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5"><Label htmlFor="e-kind">Type</Label>
              <select id="e-kind" className="h-9 rounded-md border bg-background px-2 text-sm" value={form.kind} onChange={e => setForm({ ...form, kind: e.target.value as Form['kind'] })}><option value="poll">Poll (no right answer)</option><option value="quiz">Quiz (one right answer)</option></select></div>
            <div className="grid gap-1.5"><Label htmlFor="e-status">Status</Label>
              <select id="e-status" className="h-9 rounded-md border bg-background px-2 text-sm" value={form.status} onChange={e => setForm({ ...form, status: e.target.value as Form['status'] })}><option value="draft">Draft (not shown)</option><option value="published">Live</option><option value="closed">Closed</option></select></div>
          </div>
          <div className="grid gap-1.5"><Label htmlFor="e-kicker">Short label</Label><Input id="e-kicker" value={form.kicker} onChange={e => setForm({ ...form, kicker: e.target.value })} /></div>
          <div className="grid gap-1.5"><Label htmlFor="e-q">Question</Label><Textarea id="e-q" required rows={3} value={form.question} onChange={e => setForm({ ...form, question: e.target.value })} /></div>
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">Answers{form.kind === 'quiz' && <span className="font-normal text-muted-foreground">: tick the correct one</span>}</legend>
            {form.options.map((o, i) => (
              <div key={i} className="flex items-center gap-2">
                <Input required value={o.label} placeholder={`Answer ${i + 1}`} onChange={e => setOption(i, { label: e.target.value })} aria-label={`Answer ${i + 1}`} />
                {form.kind === 'quiz' && <label className="flex items-center gap-1 whitespace-nowrap text-sm"><input type="radio" name="correct" checked={o.isCorrect} onChange={() => setOption(i, { isCorrect: true })} />Correct</label>}
                {form.options.length > 2 && <Button type="button" variant="ghost" size="icon" aria-label={`Remove answer ${i + 1}`} onClick={() => setForm({ ...form, options: form.options.filter((_, j) => j !== i) })}><X className="h-4 w-4" /></Button>}
              </div>
            ))}
            <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => setForm({ ...form, options: [...form.options, { label: '', isCorrect: false }] })}>Add an answer</Button>
          </fieldset>
          <div className="grid gap-1.5"><Label htmlFor="e-expl">Explanation shown after answering</Label><Textarea id="e-expl" rows={3} value={form.explanation} onChange={e => setForm({ ...form, explanation: e.target.value })} /></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={form.featured} onChange={e => setForm({ ...form, featured: e.target.checked })} />Feature it on the dashboard</label>
          {noAnswer && <p role="alert" className="text-sm text-amber-600">Tick the correct answer for a quiz.</p>}
          {save.isError && <p role="alert" className="text-sm text-red-600">{(save.error as any)?.response?.data?.message || "Couldn't save. Try again."}</p>}
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" disabled={save.isPending || noAnswer}>{save.isPending ? 'Saving…' : 'Save'}</Button></div>
        </form>
      </SheetContent>
    </Sheet>
  )
}
