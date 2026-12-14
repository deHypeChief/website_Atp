import { useEffect, useState, type ReactNode } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { saveCoach } from "@/apis/endpoints"
import { useCloudinary } from "@/hooks/use-cloudinary"
import { X, Plus } from "lucide-react"

/** The choices the website groups coaches by. Anything else can be typed in. */
export const PLAYER_LEVELS = ["Beginner", "Intermediate", "Advanced", "Competitive / tournament"]
export const AGE_GROUPS = ["Kids (4–12)", "Teens (13–17)", "Adults (18+)"]
export const SPECIALTIES = [
  "Beginner fundamentals", "Technique & strokes", "Serve & return", "Footwork & movement",
  "Fitness & conditioning", "Tactics & match play", "Mental game", "Tournament preparation",
  "Private 1-on-1", "Group sessions",
]
export const PLAN_TIERS = [
  { value: "kids", label: "Kids" },
  { value: "regular", label: "Regular" },
  { value: "standard", label: "Standard" },
  { value: "premium", label: "Premium" },
]

export type CoachRecord = {
  _id?: string
  coachName?: string; title?: string; email?: string; phone?: string; imageUrl?: string; bioInfo?: string
  level?: string; experienceYears?: number
  playerLevels?: string[]; ageGroups?: string[]; specialties?: string[]; certifications?: string[]; venues?: string[]
  availability?: string; active?: boolean; order?: number
  avgRate?: number; comment?: unknown[]
}

const blank = (coach?: CoachRecord) => ({
  coachName: coach?.coachName?.trim() || "",
  title: coach?.title || "",
  email: coach?.email || "",
  phone: coach?.phone || "",
  imageUrl: coach?.imageUrl || "",
  bioInfo: coach?.bioInfo?.trim() || "",
  level: coach?.level || "regular",
  experienceYears: String(coach?.experienceYears ?? ""),
  playerLevels: coach?.playerLevels || [],
  ageGroups: coach?.ageGroups || [],
  specialties: coach?.specialties || [],
  certifications: coach?.certifications || [],
  venues: coach?.venues || [],
  availability: coach?.availability || "",
  active: coach?.active !== false,
  order: String(coach?.order ?? 0),
})

const errorText = (e: unknown) => (e as { response?: { data?: { message?: string } } })?.response?.data?.message || (e as Error)?.message || "Something went wrong. Try again."

/**
 * One editor for adding and editing a coach: every detail the website shows on their card and
 * profile, plus the private contact details only the admin sees.
 */
export function CoachEditor({ coach, open, onOpenChange }: { coach?: CoachRecord, open: boolean, onOpenChange: (open: boolean) => void }) {
  const qc = useQueryClient()
  const { uploadFile } = useCloudinary()
  const [form, setForm] = useState(blank(coach))
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState("")
  const [msg, setMsg] = useState<{ ok: boolean, text: string } | null>(null)
  const isNew = !coach?._id

  useEffect(() => { if (open) { setForm(blank(coach)); setFile(null); setPreview(""); setMsg(null) } }, [open, coach])

  const set = (key: string, value: unknown) => setForm(old => ({ ...old, [key]: value }))
  const toggle = (key: "playerLevels" | "ageGroups" | "specialties", value: string) =>
    setForm(old => ({ ...old, [key]: old[key].includes(value) ? old[key].filter(v => v !== value) : [...old[key], value] }))

  const save = useMutation({
    mutationFn: async () => {
      let imageUrl = form.imageUrl
      if (file) {
        imageUrl = await uploadFile(file)
        if (!imageUrl) throw new Error("The photo could not be uploaded. Nothing was saved.")
      }
      if (!imageUrl) throw new Error("Add a photo of the coach.")
      return saveCoach(coach?._id, {
        ...form,
        imageUrl,
        experienceYears: Number(form.experienceYears) || 0,
        order: Number(form.order) || 0,
      })
    },
    onSuccess: (r: { message: string }) => {
      qc.invalidateQueries({ queryKey: ["coaches"] })
      setMsg({ ok: true, text: r.message })
      if (isNew) setTimeout(() => onOpenChange(false), 700)
    },
    onError: e => setMsg({ ok: false, text: errorText(e) }),
  })

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-[620px] overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{isNew ? "Add a coach" : `Edit ${coach?.coachName?.trim()}`}</SheetTitle>
          <SheetDescription>Everything here appears on the coach's card and profile on the website, except their email and phone, which only admins see.</SheetDescription>
        </SheetHeader>

        <form className="mt-6 space-y-7" onSubmit={e => { e.preventDefault(); setMsg(null); save.mutate() }}>
          <Section title="Profile">
            <div className="flex items-center gap-4">
              <div className="h-24 w-20 shrink-0 overflow-hidden rounded-md bg-muted">
                {(preview || form.imageUrl) && <img src={preview || form.imageUrl} alt="" className="h-full w-full object-cover" />}
              </div>
              <div className="grid gap-1.5 text-xs text-muted-foreground">
                <Input type="file" accept="image/*" aria-label="Coach photo" onChange={e => { const f = e.target.files?.[0]; if (f) { setFile(f); setPreview(URL.createObjectURL(f)) } }} />
                {file ? "This photo replaces the current one when you save." : form.imageUrl ? "Leave empty to keep the current photo." : "A portrait works best."}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Full name"><Input value={form.coachName} onChange={e => set("coachName", e.target.value)} placeholder="Coach Ada Obi" required /></Field>
              <Field label="Role or title (optional)"><Input value={form.title} onChange={e => set("title", e.target.value)} placeholder="Head coach" /></Field>
              <Field label="Email (private)"><Input type="email" value={form.email} onChange={e => set("email", e.target.value)} placeholder="coach@example.com" required /></Field>
              <Field label="Phone (private)"><Input value={form.phone} onChange={e => set("phone", e.target.value)} placeholder="0803 000 0000" /></Field>
              <Field label="Years coaching"><Input type="number" min="0" max="70" value={form.experienceYears} onChange={e => set("experienceYears", e.target.value)} placeholder="10" /></Field>
            </div>
          </Section>

          <Section title="Who they coach">
            <Chips label="Player levels" options={PLAYER_LEVELS} value={form.playerLevels} onToggle={v => toggle("playerLevels", v)} />
            <Chips label="Age groups" options={AGE_GROUPS} value={form.ageGroups} onToggle={v => toggle("ageGroups", v)} />
            <Field label="Plan tier">
              <div className="flex flex-wrap gap-2">
                {PLAN_TIERS.map(t => <ChipButton key={t.value} active={form.level === t.value} onClick={() => set("level", t.value)}>{t.label}</ChipButton>)}
              </div>
              <p className="text-xs text-muted-foreground">Training packages set to a tier offer this coach (unless the package names its coaches).</p>
            </Field>
          </Section>

          <Section title="What they train">
            <Chips label="Specialties" options={[...SPECIALTIES, ...form.specialties.filter(s => !SPECIALTIES.includes(s))]} value={form.specialties} onToggle={v => toggle("specialties", v)} />
            <AddItem placeholder="Add another specialty, e.g. Wheelchair tennis" onAdd={v => !form.specialties.includes(v) && set("specialties", [...form.specialties, v])} />
          </Section>

          <Section title="Experience">
            <TagList label="Certifications" value={form.certifications} onChange={v => set("certifications", v)} placeholder="e.g. ITF Level 2, NTF Certified" />
          </Section>

          <Section title="Where and when">
            <TagList label="Courts and venues" value={form.venues} onChange={v => set("venues", v)} placeholder="e.g. Moshood Abiola National Stadium" />
            <Field label="Availability"><Input value={form.availability} onChange={e => set("availability", e.target.value)} placeholder="Weekdays 6–9am · Saturday mornings" /></Field>
          </Section>

          <Section title="About">
            <Field label="Bio">
              <Textarea rows={7} value={form.bioInfo} onChange={e => set("bioInfo", e.target.value)} placeholder="Their background, how they coach and what players can expect." maxLength={1500} />
              <p className="text-right text-[11px] text-muted-foreground">{form.bioInfo.length} / 1500</p>
            </Field>
          </Section>

          <Section title="On the website">
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <p className="text-sm font-medium">Show this coach</p>
                <p className="text-xs text-muted-foreground">When off, the coach isn't listed or offered at checkout. Their current players keep them.</p>
              </div>
              <Switch checked={form.active} onCheckedChange={v => set("active", v)} aria-label="Show this coach on the website" />
            </div>
            <Field label="Order on the coaches page (lower first)"><Input type="number" value={form.order} onChange={e => set("order", e.target.value)} className="max-w-[140px]" /></Field>
          </Section>

          <div className="sticky bottom-0 -mx-6 flex items-center gap-3 border-t bg-background px-6 py-4">
            <Button type="submit" disabled={save.isPending}>{save.isPending ? "Saving…" : isNew ? "Add coach" : "Save changes"}</Button>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Close</Button>
            {msg && <p className={`text-sm ${msg.ok ? "text-[#4d7a00] dark:text-[#a6e22e]" : "text-red-600 dark:text-red-400"}`} role={msg.ok ? "status" : "alert"}>{msg.text}</p>}
          </div>
        </form>
      </SheetContent>
    </Sheet>
  )
}

function Section({ title, children }: { title: string, children: ReactNode }) {
  return <section className="space-y-3"><h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title}</h3>{children}</section>
}
function Field({ label, children }: { label: string, children: ReactNode }) {
  return <div className="grid gap-1.5"><Label className="text-xs">{label}</Label>{children}</div>
}
function ChipButton({ active, onClick, children }: { active: boolean, onClick: () => void, children: ReactNode }) {
  return <button type="button" aria-pressed={active} onClick={onClick}
    className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${active ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"}`}>{children}</button>
}
function Chips({ label, options, value, onToggle }: { label: string, options: string[], value: string[], onToggle: (v: string) => void }) {
  return <Field label={label}><div className="flex flex-wrap gap-2">{options.map(o => <ChipButton key={o} active={value.includes(o)} onClick={() => onToggle(o)}>{o}</ChipButton>)}</div></Field>
}
function AddItem({ placeholder, onAdd }: { placeholder: string, onAdd: (v: string) => void }) {
  const [text, setText] = useState("")
  const add = () => { const v = text.trim(); if (v) { onAdd(v); setText("") } }
  return <div className="flex gap-2">
    <Input value={text} onChange={e => setText(e.target.value)} placeholder={placeholder} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); add() } }} />
    <Button type="button" variant="outline" size="icon" aria-label="Add" onClick={add}><Plus className="h-4 w-4" /></Button>
  </div>
}
function TagList({ label, value, onChange, placeholder }: { label: string, value: string[], onChange: (v: string[]) => void, placeholder: string }) {
  return <Field label={label}>
    {value.length > 0 && <div className="flex flex-wrap gap-2">{value.map(v => (
      <span key={v} className="inline-flex items-center gap-1 rounded-full bg-muted px-3 py-1 text-xs">{v}
        <button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(value.filter(x => x !== v))}><X className="h-3 w-3" /></button>
      </span>))}</div>}
    <AddItem placeholder={placeholder} onAdd={v => !value.includes(v) && onChange([...value, v])} />
  </Field>
}
