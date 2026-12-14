import { ColumnDef } from "@tanstack/react-table"
import { useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { deleteCoach, getCoachActivity, inviteCoach, setCoachPortal } from "@/apis/endpoints"
import { Badge } from "@/components/ui/badge"
import { CoachEditor, type CoachRecord } from "./coachEditor"

export type Coaches = CoachRecord & { portalAccess?: boolean; passwordSetAt?: string | null; lastLoginAt?: string | null; _id: string; coachName: string; email: string; imageUrl: string; avgRate: number; bioInfo: string; level: string; comment: [] }

export const columns: ColumnDef<Coaches>[] = [
	{
		accessorKey: "imageUrl",
		header: "Profile",
		size: 80,
		cell: ({ row }) => <div className="proBoxImg"><img src={row.original.imageUrl} alt="" /></div>,
	},
	{
		accessorKey: "coachName",
		header: "Coach",
		cell: ({ row }) => {
			const c = row.original
			return <div className="grid gap-0.5">
				<span className="font-medium">{c.coachName?.trim()}</span>
				<span className="text-xs text-muted-foreground">{[c.title, c.experienceYears ? `${c.experienceYears} yrs` : "", c.email].filter(Boolean).join(" · ")}</span>
			</div>
		},
	},
	{
		id: "coaches",
		header: "Coaches",
		cell: ({ row }) => {
			const c = row.original
			const parts = [...(c.ageGroups || []).map(a => a.replace(/\s*\(.*\)/, "")), ...(c.playerLevels || [])]
			return <div className="flex max-w-[260px] flex-wrap gap-1">
				<Badge variant="outline" className="capitalize">{c.level} tier</Badge>
				{parts.map(p => <Badge key={p} variant="secondary">{p}</Badge>)}
			</div>
		},
	},
	{
		id: "trains",
		header: "Trains",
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
		header: "Action",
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
		<div className="coachAction">
			<button type="button" className="coachActions" aria-label={`Edit ${coach.coachName}`} onClick={() => setOpen(true)}>
				<svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24"><path fill="#fff" d="M18.925 3.137a3.027 3.027 0 0 0-4.283.001l-9.507 9.52a3.03 3.03 0 0 0-.885 2.139V18c0 .414.336.75.75.75h3.223c.803 0 1.573-.32 2.14-.887l9.5-9.506a3.03 3.03 0 0 0 0-4.28zM4 20.25a.75.75 0 0 0 0 1.5h16a.75.75 0 0 0 0-1.5z"></path></svg>
			</button>
			<button type="button" className="coachActions" aria-label={`Delete ${coach.coachName}`} onClick={removeCoach}>
				<svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24"><path fill="#de0f0f" d="M7 21q-.825 0-1.412-.587T5 19V6H4V4h5V3h6v1h5v2h-1v13q0 .825-.587 1.413T17 21zm2-4h2V8H9zm4 0h2V8h-2z"></path></svg>
			</button>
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
