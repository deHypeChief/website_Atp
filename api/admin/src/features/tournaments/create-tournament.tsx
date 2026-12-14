import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { createTournament } from "@/apis/endpoints"
import { useCloudinary } from "@/hooks/use-cloudinary"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { LEVELS } from "./stage"

const blank = { name: "", category: "", location: "", price: "", date: "", start: "08:00", end: "10:00" }
const to12 = (t: string) => { const [h, m] = t.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")}${h < 12 ? "AM" : "PM"}` }

/**
 * Create a tournament: name, level, entry fee, date and time, venue and poster. Premium
 * members get the head start set under Membership perks before registration opens to everyone.
 */
export function CreateTournament({ open, onOpenChange, onCreated }: { open: boolean, onOpenChange: (open: boolean) => void, onCreated?: () => void }) {
  const qc = useQueryClient()
  const { uploadFile } = useCloudinary()
  const [form, setForm] = useState(blank)
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState("")
  const set = (k: keyof typeof blank) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value })
  const problem = () => {
    if (form.name.trim().length < 5) return "Give the tournament a name of at least 5 characters."
    if (!form.category) return "Choose the level it's for."
    if (!(Number(form.price) > 0)) return "Enter the entry fee in naira, e.g. 40000."
    if (!form.date) return "Pick the date."
    if (new Date(`${form.date}T23:59`) < new Date()) return "The date has already passed."
    if (!form.location.trim()) return "Add the venue."
    if (!file) return "Add a poster image."
    return ""
  }
  const save = useMutation({
    mutationFn: async () => {
      const imageUrl = await uploadFile(file)
      if (!imageUrl) throw new Error("The poster couldn't be uploaded. Try again.")
      return createTournament({
        name: form.name.trim(), category: form.category, location: form.location.trim(), price: String(Number(form.price)),
        date: new Date(`${form.date}T12:00:00`), time: `${to12(form.start)} - ${to12(form.end)}`, tournamentImgURL: imageUrl,
      })
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["tournaments"] }); qc.invalidateQueries({ queryKey: ["tour"] }); setForm(blank); setFile(null); onOpenChange(false); onCreated?.() },
    onError: (e: any) => setError(e?.response?.data?.message || e?.message || "Couldn't create the tournament. Try again."),
  })
  const submit = (e: React.FormEvent) => { e.preventDefault(); const p = problem(); setError(p); if (!p) save.mutate() }
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader className="text-left"><SheetTitle>Create a tournament</SheetTitle><SheetDescription>It appears on the website straight away. Premium members can register first, then everyone.</SheetDescription></SheetHeader>
        <form onSubmit={submit} className="mt-6 grid gap-4">
          <div className="grid gap-1.5"><Label htmlFor="t-name">Name</Label><Input id="t-name" value={form.name} onChange={set("name")} placeholder="ATP Christmas Open 2026" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5"><Label htmlFor="t-level">Level</Label>
              <select id="t-level" value={form.category} onChange={set("category")} className="h-9 rounded-md border bg-background px-2 text-sm">
                <option value="">Choose…</option>{LEVELS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select></div>
            <div className="grid gap-1.5"><Label htmlFor="t-price">Entry fee (₦)</Label><Input id="t-price" inputMode="numeric" value={form.price} onChange={set("price")} placeholder="40000" /></div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="grid gap-1.5"><Label htmlFor="t-date">Date</Label><Input id="t-date" type="date" value={form.date} onChange={set("date")} /></div>
            <div className="grid gap-1.5"><Label htmlFor="t-start">Starts</Label><Input id="t-start" type="time" value={form.start} onChange={set("start")} /></div>
            <div className="grid gap-1.5"><Label htmlFor="t-end">Ends</Label><Input id="t-end" type="time" value={form.end} onChange={set("end")} /></div>
          </div>
          <div className="grid gap-1.5"><Label htmlFor="t-venue">Venue</Label><Input id="t-venue" value={form.location} onChange={set("location")} placeholder="Teslim Balogun Stadium, Lagos" /></div>
          <div className="grid gap-1.5"><Label htmlFor="t-poster">Poster</Label><Input id="t-poster" type="file" accept="image/*" onChange={e => setFile(e.target.files?.[0] || null)} /></div>
          {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit" disabled={save.isPending}>{save.isPending ? "Creating…" : "Create tournament"}</Button></div>
        </form>
      </SheetContent>
    </Sheet>
  )
}
