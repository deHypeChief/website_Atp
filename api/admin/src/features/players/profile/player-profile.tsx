import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import type { ReactNode } from "react"
import { AtSign, CalendarDays, CreditCard, Dumbbell, Mail, MapPin, Medal, Phone, Ticket, Trophy, UserRound, Users } from "lucide-react"
import { getMatchTournaments, getUserOverview, manualTicket, ticketFromReference, updateUserEmail, updateUserLevel } from "@/apis/endpoints"
import { Skeleton } from "@/components/ui/skeleton"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { PlanBadge, type PlanState } from "@/features/players/plan-state"

type Entry = { id: string, name: string, date: string | null, location: string, fee: number, ticket: string, checkedIn: boolean, medal: string | null, upcoming: boolean }
type Payment = { date: string, amount: number, status: string, reference: string, kind: string }

const naira = (n: number) => `₦${Math.round(n || 0).toLocaleString("en-NG")}`
const day = (d?: string | null) => d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—"
const cap = (s?: string | null) => s ? s.charAt(0).toUpperCase() + s.slice(1).replace(/-/g, " ") : ""

const KIND: Record<string, string> = { membership: "Membership", training: "Training", renewal: "Auto-renewal", tournament: "Tournament", store: "Store" }


function Section({ title, icon, aside, children }: { title: string, icon: ReactNode, aside?: ReactNode, children: ReactNode }) {
  return <section className="border-t pt-5">
    <div className="mb-3 flex items-center gap-2">
      <span className="text-[#2d719f] [&>svg]:h-4 [&>svg]:w-4">{icon}</span>
      <h3 className="text-sm font-bold">{title}</h3>
      {aside && <div className="ml-auto">{aside}</div>}
    </div>
    {children}
  </section>
}

function PlanCard({ title, name, state, endDate, graceUntil, note, empty }: { title: string, name?: string | null, state: PlanState, endDate?: string | null, graceUntil?: string | null, note?: string, empty: string }) {
  const has = state !== "none" && !!name
  return <div className="rounded-lg border bg-muted/25 p-3.5">
    <div className="flex items-start justify-between gap-2">
      <p className="text-[10px] font-bold uppercase tracking-[.1em] text-muted-foreground">{title}</p>
      <PlanBadge state={has ? state : "none"} />
    </div>
    <p className="mt-1.5 text-sm font-semibold">{has ? cap(name) : empty}</p>
    {has && <p className="mt-1 text-xs text-muted-foreground">{state === "active" ? `Runs until ${day(endDate)}` : state === "grace" ? `Ended ${day(endDate)} · grace until ${day(graceUntil)}` : state === "unpaid" ? "Payment not completed" : `Ended ${day(endDate)}`}{note ? ` · ${note}` : ""}</p>}
  </div>
}

function Field({ icon, label, value }: { icon: ReactNode, label: string, value: string }) {
  return <div className="flex min-w-0 items-start gap-3 rounded-lg border bg-muted/25 p-3">
    <span className="mt-0.5 text-[#2d719f] [&>svg]:h-4 [&>svg]:w-4">{icon}</span>
    <div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-[.1em] text-muted-foreground">{label}</p><p className="mt-0.5 break-words text-sm font-semibold">{value}</p></div>
  </div>
}

const LEVELS: Array<[string, string]> = [
  ["kids amatuer", "Junior foundation"], ["kids mid-level", "Junior developing"], ["kids professional", "Junior performance"],
  ["adult amatuer", "Adult foundation"], ["adult mid-level", "Adult developing"], ["adult professional", "Adult performance"],
]
const levelName = (v?: string) => LEVELS.find(([value]) => value === v)?.[1] || cap(v) || "Not specified"

// Email with an in-place editor, for a typo at sign-up or a player's new address.
function EmailField({ userId, email }: { userId: string, email?: string }) {
  const qc = useQueryClient()
  const [current, setCurrent] = useState(email || "")
  const [draft, setDraft] = useState(email || "")
  const [editing, setEditing] = useState(false)
  const [done, setDone] = useState("")
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(draft.trim())
  const save = useMutation({
    mutationFn: () => updateUserEmail(userId, draft.trim()),
    onSuccess: res => { setCurrent(res.email); setEditing(false); setDone(res.message); qc.invalidateQueries({ queryKey: ["user"] }); qc.invalidateQueries({ queryKey: ["users"] }); qc.invalidateQueries({ queryKey: ["userOverview", userId] }) },
  })
  const err = (save.error as { response?: { data?: { message?: string } } } | null)?.response?.data?.message
  return <div className="flex min-w-0 items-start gap-3 rounded-lg border bg-muted/25 p-3">
    <span className="mt-0.5 text-[#2d719f] [&>svg]:h-4 [&>svg]:w-4"><Mail /></span>
    <div className="min-w-0 flex-1">
      <p className="text-[10px] font-bold uppercase tracking-[.1em] text-muted-foreground">Email address</p>
      {!editing
        ? <>
            <div className="mt-0.5 flex items-center justify-between gap-2"><p className="truncate text-sm font-semibold">{current || "Not provided"}</p><button type="button" className="shrink-0 text-xs font-bold text-[#2d719f] underline underline-offset-2" onClick={() => { setDraft(current); setDone(""); save.reset(); setEditing(true) }}>Change</button></div>
            {done && <p className="mt-1 text-xs text-[#4d7a00] dark:text-[#a6e22e]">{done}</p>}
          </>
        : <div className="mt-1.5 space-y-2">
            <input type="email" aria-label="New email address" autoComplete="off" autoCapitalize="none" className="w-full rounded-md border bg-background px-2 py-1.5 text-sm" value={draft} onChange={e => { setDraft(e.target.value); if (save.isError) save.reset() }} placeholder="name@example.com" />
            <p className="text-[11px] text-muted-foreground">The player signs in with the new email from now on. Their password stays the same, and both addresses get an email about the change.</p>
            <div className="flex gap-2">
              <button type="button" disabled={!valid || draft.trim().toLowerCase() === current.toLowerCase() || save.isPending} className="rounded-md bg-[#2d719f] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50" onClick={() => save.mutate()}>{save.isPending ? "Saving…" : "Save"}</button>
              <button type="button" className="rounded-md border px-3 py-1.5 text-xs font-bold" onClick={() => setEditing(false)}>Cancel</button>
            </div>
            {draft.trim() && !valid && <p className="text-xs text-amber-700 dark:text-amber-400">That email address doesn't look right.</p>}
            {save.isError && <p className="text-xs text-red-600 dark:text-red-400">{err || "Couldn't save the email. Try again."}</p>}
          </div>}
    </div>
  </div>
}

// Playing level with an in-place editor, for players who picked the wrong level at sign-up.
function LevelField({ userId, level }: { userId: string, level?: string }) {
  const qc = useQueryClient()
  const [current, setCurrent] = useState(level || "")
  const [draft, setDraft] = useState(level || "")
  const [editing, setEditing] = useState(false)
  const save = useMutation({
    mutationFn: () => updateUserLevel(userId, draft),
    onSuccess: res => { setCurrent(res.level); setEditing(false); qc.invalidateQueries({ queryKey: ["user"] }); qc.invalidateQueries({ queryKey: ["userOverview", userId] }) },
  })
  return <div className="flex min-w-0 items-start gap-3 rounded-lg border bg-muted/25 p-3">
    <span className="mt-0.5 text-[#2d719f] [&>svg]:h-4 [&>svg]:w-4"><Trophy /></span>
    <div className="min-w-0 flex-1">
      <p className="text-[10px] font-bold uppercase tracking-[.1em] text-muted-foreground">Playing level</p>
      {!editing
        ? <div className="mt-0.5 flex items-center justify-between gap-2"><p className="text-sm font-semibold">{levelName(current)}</p><button type="button" className="text-xs font-bold text-[#2d719f] underline underline-offset-2" onClick={() => { setDraft(current); setEditing(true) }}>Change</button></div>
        : <div className="mt-1.5 space-y-2">
            <select aria-label="Playing level" className="w-full rounded-md border bg-background px-2 py-1.5 text-sm" value={draft} onChange={e => setDraft(e.target.value)}>
              <option value="" disabled>Select level</option>
              {LEVELS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <div className="flex gap-2">
              <button type="button" disabled={!draft || draft === current || save.isPending} className="rounded-md bg-[#2d719f] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50" onClick={() => save.mutate()}>{save.isPending ? "Saving…" : "Save"}</button>
              <button type="button" className="rounded-md border px-3 py-1.5 text-xs font-bold" onClick={() => setEditing(false)}>Cancel</button>
            </div>
            {save.isError && <p className="text-xs text-red-600 dark:text-red-400">Couldn't save the level. Try again.</p>}
          </div>}
    </div>
  </div>
}

// For a payment that went through on Paystack but never produced a ticket (e.g. the checkout stalled).
function AddPaidRegistration({ userId }: { userId: string }) {
  const qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const [reference, setReference] = useState("")
  const run = useMutation({
    mutationFn: () => ticketFromReference(reference.trim(), userId),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["userOverview", userId] }); qc.invalidateQueries({ queryKey: ["user"] }) },
  })
  const err = (run.error as { response?: { data?: { message?: string } } } | null)?.response?.data?.message
  if (!open) return <button type="button" className="mt-3 text-xs font-bold text-[#2d719f] underline underline-offset-2" onClick={() => setOpen(true)}>Paid but not registered? Add with a Paystack reference</button>
  return <div className="mt-3 space-y-2 rounded-lg border bg-muted/25 p-3">
    <p className="text-xs text-muted-foreground">Paste the reference from Paystack (or from the player's "Payment Successful" notification). It's checked with Paystack before the ticket is issued.</p>
    <div className="flex flex-col gap-2 sm:flex-row">
      <input aria-label="Paystack reference" className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1.5 font-mono text-sm" placeholder="name-ticket-1765400000000" value={reference} onChange={e => { setReference(e.target.value); run.reset() }} />
      <button type="button" disabled={reference.trim().length < 5 || run.isPending} className="rounded-md bg-[#2d719f] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50" onClick={() => run.mutate()}>{run.isPending ? "Checking…" : "Check & register"}</button>
    </div>
    {run.isSuccess && <p className="text-xs font-semibold text-[#4d7a00] dark:text-[#a6e22e]">{run.data.message}</p>}
    {run.isError && <p className="text-xs text-red-600 dark:text-red-400">{err || "Couldn't check that reference. Try again."}</p>}
    <ManualRegistration userId={userId} />
  </div>
}

// Exception for when the payment reference can't be traced at all. No payment check is possible,
// so it needs a written reason, which is kept on the entry and shown as a manual registration.
function ManualRegistration({ userId }: { userId: string }) {
  const qc = useQueryClient()
  const tours = useQuery({ queryKey: ["matchTournaments"], queryFn: getMatchTournaments })
  const [open, setOpen] = useState(false)
  const [tid, setTid] = useState("")
  const [note, setNote] = useState("")
  const [confirm, setConfirm] = useState(false)
  const run = useMutation({
    mutationFn: () => manualTicket(userId, tid, note.trim()),
    onSuccess: () => { setConfirm(false); qc.invalidateQueries({ queryKey: ["userOverview", userId] }); qc.invalidateQueries({ queryKey: ["user"] }); qc.invalidateQueries({ queryKey: ["matchTournaments"] }) },
  })
  const err = (run.error as { response?: { data?: { message?: string } } } | null)?.response?.data?.message
  if (!open) return <button type="button" className="text-[11px] text-muted-foreground underline underline-offset-2" onClick={() => setOpen(true)}>No reference at all? Register manually</button>
  return <div className="space-y-2 border-t pt-2">
    <p className="text-xs text-muted-foreground">Only for a player you know has paid. There's no Paystack check, so give the reason; it's saved with their entry and the ticket shows as a manual registration.</p>
    <select aria-label="Tournament" className="w-full rounded-md border bg-background px-2 py-1.5 text-sm" value={tid} onChange={e => { setTid(e.target.value); run.reset(); setConfirm(false) }}>
      <option value="">Choose the tournament</option>
      {tours.data?.tournaments.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
    </select>
    <textarea aria-label="Reason" rows={2} maxLength={300} className="w-full rounded-md border bg-background px-2 py-1.5 text-sm" placeholder="e.g. Paid ₦40,000 on Paystack on 11 Dec; checkout stalled and the reference couldn't be traced." value={note} onChange={e => { setNote(e.target.value); run.reset() }} />
    {!confirm
      ? <button type="button" disabled={!tid || note.trim().length < 5} className="rounded-md bg-[#2d719f] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50" onClick={() => setConfirm(true)}>Register manually</button>
      : <div className="flex flex-wrap items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs">
          <span>Register without a payment check and send their ticket?</span>
          <button type="button" disabled={run.isPending} className="rounded-md bg-[#2d719f] px-3 py-1.5 font-bold text-white disabled:opacity-50" onClick={() => run.mutate()}>{run.isPending ? "Registering…" : "Yes, register"}</button>
          <button type="button" className="rounded-md border px-3 py-1.5 font-bold" onClick={() => setConfirm(false)}>Cancel</button>
        </div>}
    {run.isSuccess && <p className="text-xs font-semibold text-[#4d7a00] dark:text-[#a6e22e]">{run.data.message}</p>}
    {run.isError && <p className="text-xs text-red-600 dark:text-red-400">{err || "Couldn't register. Try again."}</p>}
  </div>
}

/** Everything about one player, for the profile panel: contact (editable), plans, coach, tournaments, payments. */
function PlayerProfile({ playerId }: { playerId: string }) {
  const q = useQuery({ queryKey: ["userOverview", playerId], queryFn: () => getUserOverview(playerId), staleTime: 30_000 })
  const d = q.data
  const u = d?.user

  if (q.isLoading) return <div className="space-y-3 p-6"><Skeleton className="h-16 w-full" /><Skeleton className="h-20 w-full" /><Skeleton className="h-28 w-full" /></div>
  if (q.isError || !d) return <p className="m-6 rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-sm text-red-700 dark:text-red-300">Couldn't load this player. Close the panel and open it again.</p>

  return <div className="space-y-5 p-6">
    <div className="grid gap-3 sm:grid-cols-2">
      <EmailField userId={playerId} email={u.email} />
      <Field icon={<Phone />} label="Phone number" value={u.phoneNumber || "Not provided"} />
      <Field icon={<AtSign />} label="Username" value={u.username ? `@${u.username}` : "Not provided"} />
      <LevelField userId={playerId} level={u.level} />
    </div>
    <Section title="Plans" icon={<CreditCard />}>
        <div className="grid gap-3 sm:grid-cols-2">
          <PlanCard title="Membership" name={d.membership.plan} state={d.membership.state} endDate={d.membership.endDate} graceUntil={d.membership.graceUntil} note={d.membership.state === "active" ? (d.membership.autoRenew ? "auto-renews" : "doesn't auto-renew") : undefined} empty="No membership" />
          <PlanCard title="Training plan" name={d.training.name} state={d.training.state} endDate={d.training.endDate} graceUntil={d.training.graceUntil} empty="No training plan" />
        </div>
      </Section>

      <Section title="Coach" icon={<Dumbbell />}>
        {d.coach
          ? <div className="flex items-center gap-3 rounded-lg border bg-muted/25 p-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-[#7895ad] text-sm font-bold text-white">{d.coach.imageUrl ? <img src={d.coach.imageUrl} alt="" className="h-full w-full object-cover" /> : (d.coach.name || "C").charAt(0)}</div>
              <div className="min-w-0"><p className="truncate text-sm font-semibold">{d.coach.name}</p><p className="text-xs text-muted-foreground">{[cap(d.coach.level), d.coach.status === "Pending" ? "Assignment pending" : "Assigned"].filter(Boolean).join(" · ")}</p></div>
            </div>
          : <p className="text-sm text-muted-foreground">{d.training.state === "active" ? "Has a training plan but no coach assigned yet." : "No coach assigned."}</p>}
      </Section>

      <Section title="Tournaments" icon={<Ticket />} aside={<span className="text-xs text-muted-foreground">{d.tournaments.length} entered · {naira(d.totals.tournamentFees)} in fees</span>}>
        {d.tournaments.length === 0
          ? <p className="text-sm text-muted-foreground">Hasn't registered for any tournament.</p>
          : <ul className="divide-y rounded-lg border">
              {d.tournaments.map((t: Entry) => <li key={t.ticket || t.id} className="flex items-start gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{t.name}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" />{day(t.date)}</span>
                    {t.location && <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" />{t.location}</span>}
                    {t.ticket && <span className="font-mono">{t.ticket}</span>}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="rounded-full bg-[#8bd000]/15 px-2.5 py-1 text-[11px] font-bold text-[#4d7a00] dark:text-[#a6e22e]">Paid {naira(t.fee)}</span>
                  <span className="text-[11px] text-muted-foreground">
                    {t.medal ? <span className="inline-flex items-center gap-1 capitalize"><Medal className="h-3 w-3" />{t.medal}</span> : t.checkedIn ? "Checked in" : t.upcoming ? "Upcoming" : "Not checked in"}
                  </span>
                </div>
              </li>)}
            </ul>}
        <AddPaidRegistration userId={playerId} />
      </Section>

      <Section title="Payments" icon={<Users />} aside={<span className="text-xs text-muted-foreground">Plans: {naira(d.totals.subscriptionPayments)}{d.store.paidOrders ? ` · Store: ${naira(d.store.spent)} (${d.store.paidOrders})` : ""}</span>}>
        {d.payments.length === 0
          ? <p className="text-sm text-muted-foreground">No membership or training payments yet.</p>
          : <ul className="divide-y rounded-lg border text-sm">
              {d.payments.slice(0, 8).map((p: Payment) => <li key={p.reference + p.date} className="flex items-center gap-3 px-3 py-2.5">
                <span className="w-24 shrink-0 text-xs text-muted-foreground">{day(p.date)}</span>
                <span className="min-w-0 flex-1 truncate">{KIND[p.kind] || "Payment"}</span>
                <span className={p.status === "paid" ? "font-semibold" : "text-xs font-semibold text-red-600 dark:text-red-400"}>{p.status === "paid" ? naira(p.amount) : `${cap(p.status)} · ${naira(p.amount)}`}</span>
              </li>)}
            </ul>}
        {d.payments.length > 8 && <p className="mt-2 text-xs text-muted-foreground">Showing the latest 8 of {d.payments.length}.</p>}
      </Section>

    <div className="flex items-center gap-2 border-t pt-4 text-xs text-muted-foreground"><UserRound className="h-4 w-4" /><span>Account ID</span><code className="ml-auto rounded bg-muted px-2 py-1 font-mono">{playerId.slice(-8).toUpperCase()}</code></div>
  </div>
}

/**
 * The player profile as a side panel. Open it from any list with <PlayerName>, or control
 * it yourself with `playerId` / `onClose`.
 */
export function PlayerProfileSheet({ playerId, name, picture, onClose }: { playerId: string | null, name?: string, picture?: string, onClose: () => void }) {
  return <Sheet open={!!playerId} onOpenChange={open => { if (!open) onClose() }}>
    <SheetContent className="w-full overflow-y-auto p-0 sm:max-w-xl">
      <SheetHeader className="border-b p-6 text-left">
        <div className="flex items-center gap-4">
          <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-full bg-muted text-xl font-semibold">{picture ? <img src={picture} alt="" className="h-full w-full object-cover" /> : (name || "P").charAt(0)}</span>
          <div className="min-w-0">
            <SheetTitle className="truncate">{name || "Player"}</SheetTitle>
            <SheetDescription>Contact, plans, coach, tournaments and payments</SheetDescription>
          </div>
        </div>
      </SheetHeader>
      {playerId && <PlayerProfile playerId={playerId} />}
    </SheetContent>
  </Sheet>
}

/** A player's name (with photo and an optional second line) that opens their profile. */
export function PlayerName({ id, name, picture, sub }: { id: string, name: string, picture?: string, sub?: ReactNode }) {
  const [open, setOpen] = useState(false)
  return <>
    <button type="button" onClick={() => setOpen(true)} className="flex min-w-0 items-center gap-3 text-left">
      <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-muted text-sm font-semibold">{picture ? <img src={picture} alt="" className="h-full w-full object-cover" /> : (name || "P").charAt(0)}</span>
      <span className="min-w-0">
        <span className="block truncate font-medium hover:underline">{name}</span>
        {sub && <span className="block truncate text-xs text-muted-foreground">{sub}</span>}
      </span>
    </button>
    <PlayerProfileSheet playerId={open ? id : null} name={name} picture={picture} onClose={() => setOpen(false)} />
  </>
}
