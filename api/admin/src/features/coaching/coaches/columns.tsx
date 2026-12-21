import { ColumnDef } from "@tanstack/react-table"
import { useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { deleteCoach, getCoachActivity, inviteCoach, setCoachPortal } from "@/apis/endpoints"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Pencil, Trash2 } from "lucide-react"
import { Link } from "@tanstack/react-router"
import { CoachEditor, type CoachRecord } from "./coachEditor"

export type Coaches = CoachRecord & { players?: number; portalAccess?: boolean; passwordSetAt?: string | null; lastLoginAt?: string | null; _id: string; coachName: string; email: string; imageUrl: string; avgRate: number; bioInfo: string; level: string; comment: [] }

export const columns: ColumnDef<Coaches>[] = [
	{
		id: "coach",
		accessorFn: c => `${c.coachName} ${c.email} ${c.title || ""}`,
		header: "Coach",
		cell: ({ row }) => {
			const c = row.original
			return <div className="flex min-w-[14rem] items-center gap-3">
				<span className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-muted">{c.imageUrl && <img src={c.imageUrl} alt="" className="h-full w-full object-cover" />}</span>
				<div className="grid min-w-0 gap-0.5">
					<span className="truncate font-medium">{c.coachName?.trim()}</span>
					<span className="truncate text-xs text-muted-foreground">{[c.title, c.experienceYears ? `${c.experienceYears} yrs` : "", c.email].filter(Boolean).join(" · ")}</span>
				</div>
			</div>
		},
	},
	{
		accessorKey: "players",
		header: "Players",
		cell: ({ row }) => <Link to="/players/coach-assignments" className={row.original.players ? "font-medium hover:underline" : "text-muted-foreground"}>{row.original.players || 0}</Link>,
	},
	{
		id: "coaches",
		header: "Who they teach",
		cell: ({ row }) => {
			const c = row.original
			const parts = [...(c.ageGroups || []).map(a => a.replace(/\s*\(.*\)/, "")), ...(c.playerLevels || [])]
			return <div className="flex max-w-[260px] flex-wrap gap-1">
				<Badge variant="outline" className="capitalize">{c.level} tier</Badge>
				{c.kind === "independent" && <Badge variant="outline" className={c.registration?.lapsedAt ? "border-destructive text-destructive" : ""}>{c.registration?.lapsedAt ? "Independent · fee overdue" : "Independent"}</Badge>}
				{parts.map(p => <Badge key={p} variant="secondary">{p}</Badge>)}
			</div>
		},
	},
	{
		id: "trains",
		header: "Specialties",
		cell: ({ row }) => {
			const s = row.original.specialties || []
			return s.length ? <span className="text-xs">{s.slice(0, 3).join(", ")}{s.length > 3 ? ` +${s.length - 3}` : ""}</span> : <span className="text-xs text-muted-foreground">Not set</span>
		},
	},
	{
		accessorKey: "avgRate",
		header: "Rating",
		cell: ({ row }) => <span>{row.original.avgRate || "—"} <span className="text-xs text-muted-foreground">({row.original.comment?.length || 0})</span></span>,
	},
	{
		id: "visible",
		header: "Website",
		cell: ({ row }) => row.original.active === false ? <Badge variant="outline">Hidden</Badge> : <Badge className="bg-[#9be229] text-[#06182e] hover:bg-[#9be229]">Shown</Badge>,
	},
	{
		id: "portal",
		header: "Coach portal",
		cell: ({ row }) => <PortalCell coach={row.original} />,
	},
	{
		id: "action",
		header: "",
		cell: ({ row }) => <CoachActions coach={row.original} />,
	},
]

function CoachActions({ coach }: { coach: Coaches }) {
	const [open, setOpen] = useState(false)
	const qc = useQueryClient()
	const removeCoach = async () => {
		if (!window.confirm(`Delete ${coach.coachName?.trim()}? This cannot be undone. To take them off the website but keep their record, edit them and switch off "Show this coach".`)) return
		await deleteCoach(coach._id)
		qc.invalidateQueries({ queryKey: ["coaches"] })
	}
	return (
		<div className="flex justify-end gap-1">
			<Button variant="ghost" size="icon" aria-label={`Edit ${coach.coachName}`} title="Edit" onClick={() => setOpen(true)}><Pencil className="h-4 w-4" /></Button>
			<Button variant="ghost" size="icon" aria-label={`Delete ${coach.coachName}`} title="Delete" className="text-red-600 hover:text-red-600" onClick={removeCoach}><Trash2 className="h-4 w-4" /></Button>
			<CoachEditor coach={coach} open={open} onOpenChange={setOpen} />
		</div>
	)
}

const shortDate = (d?: string | null) => d ? new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : ""

/** Login status for the coach portal, with invite / re-send / switch off. */
function PortalCell({ coach }: { coach: Coaches }) {
	const qc = useQueryClient()
	const { data: activity } = useQuery({ queryKey: ["coachActivity"], queryFn: getCoachActivity, staleTime: 60_000 })
	const [busy, setBusy] = useState(false)
	const [note, setNote] = useState("")
	const run = async (fn: () => Promise<{ message: string }>) => {
		setBusy(true); setNote("")
		try { setNote((await fn()).message); qc.invalidateQueries({ queryKey: ["coaches"] }) }
		catch (e: any) { setNote(e?.response?.data?.message || "That didn't work. Try again.") }
		finally { setBusy(false) }
	}
	const a = activity?.[coach._id]
	const status = !coach.portalAccess ? (coach.passwordSetAt ? "Switched off" : "Not invited") : coach.passwordSetAt ? "Active" : "Invite sent"
	return <div className="grid max-w-[220px] gap-1 text-xs">
		<div className="flex flex-wrap items-center gap-1">
			<Badge variant={status === "Active" ? "default" : "outline"} className={status === "Active" ? "bg-[#9be229] text-[#06182e] hover:bg-[#9be229]" : ""}>{status}</Badge>
			{coach.lastLoginAt && <span className="text-muted-foreground">seen {shortDate(coach.lastLoginAt)}</span>}
		</div>
		{a && <span className="text-muted-foreground">30 days: {a.classes} classes · {a.assessments} progress reports</span>}
		<div className="flex flex-wrap gap-2">
			{(!coach.passwordSetAt || !coach.portalAccess) && <button type="button" disabled={busy} className="underline underline-offset-2" onClick={() => run(() => coach.passwordSetAt ? setCoachPortal(coach._id, true) : inviteCoach(coach._id))}>
				{coach.passwordSetAt ? "Turn access on" : status === "Invite sent" ? "Re-send invite" : "Invite to portal"}
			</button>}
			{coach.portalAccess && <button type="button" disabled={busy} className="text-red-600 underline underline-offset-2" onClick={() => { if (window.confirm(`Sign ${coach.coachName?.trim()} out and stop them signing in to the coach portal?`)) run(() => setCoachPortal(coach._id, false)) }}>Switch off</button>}
		</div>
		{note && <span role="status" className="text-muted-foreground">{note}</span>}
	</div>
}
