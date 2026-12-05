import { ColumnDef } from "@tanstack/react-table"
import { DataTableColumnHeader } from "../components/tableHeader"
import { Button } from "@/components/ui/button";
import { deleteCoach } from "@/apis/endpoints";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@radix-ui/react-dialog";
import { DialogHeader } from "@/components/ui/dialog";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import api from "@/lib/axios";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCloudinary } from "@/hooks/use-cloudinary";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";

export type Coaches = {
	_id: string;
	coachName: string;
	email: string;
	imageUrl: string;
	avgRate: number;
	bioInfo: string;
	level: string;
	comment: [];
}

export const columns: ColumnDef<Coaches>[] = [
	{
		accessorKey: "imageUrl",
		header: "Profile",
		size: 80,
		cell: ({ row }) => {
			const user = row.original
			return (
				<>
					<div className="proBoxImg">
						<img src={user.imageUrl} alt="" />
					</div>
				</>
			)
		}
	},
	{
		accessorKey: "coachName",
		header: "Coach Name"
	},
	{
		accessorKey: "email",
		header: "Email"
	},
	{
		accessorKey: "level",
		header: "Coach Level"
	},
	{
		accessorKey: "avgRate",
		header: "Rating",
		cell: ({ row }) => {
			const user = row.original
			return (
				<>
					{user.avgRate}
				</>
			)
		}
	},
	{
		accessorKey: "comment",
		header: "Comment Count",
		cell: ({ row }) => {
			const user = row.original
			return (
				<>
					{user.comment.length}
				</>
			)
		}
	},
	{
		id: "action",
		header: "Action",
		cell: ({ row }) => <CoachActions coach={row.original} />
	}
]

const LEVELS = [
	{ value: "kids", label: "Kids" },
	{ value: "regular", label: "Regular" },
	{ value: "standard", label: "Standard" },
	{ value: "premium", label: "Premium" },
]

// Every field is optional when editing: whatever is left as it was keeps its saved value,
// so changing one thing (say the bio) never asks for the photo or anything else again.
const EditSchema = z.object({
	coachName: z
		.string()
		.trim()
		.min(2, { message: "Name should be at least 2 characters long" })
		.max(50, { message: "Name should not exceed 50 characters" }),
	email: z
		.string()
		.trim()
		.email({ message: "Please enter a valid email address" }),
	bioInfo: z
		.string()
		.trim()
		.min(6, { message: "Profile info should be at least 6 characters" })
		.max(500, { message: "Profile info should not exceed 500 characters" }),
	level: z.string().min(1, { message: "The coach level is needed" }),
})
type EditValues = z.infer<typeof EditSchema>

function CoachActions({ coach }: { coach: Coaches }) {
	const [open, setOpen] = useState(false)
	const [file, setFile] = useState<File | null>(null)
	const [preview, setPreview] = useState("")
	const { toast } = useToast()
	const { uploadFile } = useCloudinary()
	const queryClient = useQueryClient()

	const savedValues: EditValues = {
		coachName: coach.coachName?.trim() || "",
		email: coach.email?.trim() || "",
		bioInfo: coach.bioInfo?.trim() || "",
		level: coach.level || "kids",
	}
	const form = useForm<EditValues>({
		resolver: zodResolver(EditSchema),
		defaultValues: savedValues,
	})
	const bioLength = form.watch("bioInfo")?.length || 0

	const openEditor = (next: boolean) => {
		if (next) {
			form.reset(savedValues)
			setFile(null)
			setPreview("")
		}
		setOpen(next)
	}

	const { mutate, isPending } = useMutation({
		mutationFn: async (values: EditValues) => {
			// Send only what changed, plus a new photo if one was picked.
			const changes: Record<string, string> = {}
			for (const key of Object.keys(values) as (keyof EditValues)[]) {
				if (values[key] !== savedValues[key]) changes[key] = values[key]
			}
			if (file) {
				const imageUrl = await uploadFile(file)
				if (!imageUrl) throw new Error("The new photo could not be uploaded. Nothing was changed.")
				changes.imageUrl = imageUrl
			}
			if (!Object.keys(changes).length) return { unchanged: true }
			await api.post(`/coach/updateCoach/${coach._id}`, changes)
			return { unchanged: false }
		},
		onSuccess: (result) => {
			toast({
				variant: "default",
				title: result.unchanged ? "Nothing to update" : "Coach updated",
				description: result.unchanged ? "You didn't change anything." : `${savedValues.coachName}'s profile is saved.`,
			})
			queryClient.invalidateQueries({ queryKey: ["coaches"] })
			setOpen(false)
		},
		onError: (err: any) => {
			console.error(err)
			toast({
				variant: "destructive",
				title: "Error Updating Coach",
				description: err?.response?.data?.message || err?.message,
			})
		},
	})

	const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
		const picked = e.target.files?.[0]
		if (!picked) return
		setFile(picked)
		setPreview(URL.createObjectURL(picked))
	}

	const removeCoach = () => {
		if (!window.confirm(`Delete ${savedValues.coachName}? This cannot be undone.`)) return
		deleteCoach(coach._id)
	}

	return (
		<div className="coachAction">
			<Dialog open={open} onOpenChange={openEditor}>
				<DialogTrigger asChild>
					<button type="button" className="coachActions" aria-label={`Edit ${savedValues.coachName}`}>
						<svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24">
							<path fill="#fff" d="M18.925 3.137a3.027 3.027 0 0 0-4.283.001l-9.507 9.52a3.03 3.03 0 0 0-.885 2.139V18c0 .414.336.75.75.75h3.223c.803 0 1.573-.32 2.14-.887l9.5-9.506a3.03 3.03 0 0 0 0-4.28zM4 20.25a.75.75 0 0 0 0 1.5h16a.75.75 0 0 0 0-1.5z"></path>
						</svg>
					</button>
				</DialogTrigger>
				<DialogContent className="sm:max-w-[375px] coachData">
					<DialogHeader>
						<DialogTitle>Update Coach Data</DialogTitle>
						<DialogDescription>
							Change only what you need. Anything you leave as it is keeps its saved value, including the photo.
						</DialogDescription>
					</DialogHeader>

					<br />
					<Form {...form}>
						<form className="space-y-4" onSubmit={form.handleSubmit((values) => mutate(values))}>
							<FormField
								control={form.control}
								name="coachName"
								render={({ field }) => (
									<FormItem>
										<FormLabel>Name</FormLabel>
										<FormControl>
											<Input placeholder="Coach Name" {...field} />
										</FormControl>
										<FormMessage />
									</FormItem>
								)}
							/>
							<FormField
								control={form.control}
								name="email"
								render={({ field }) => (
									<FormItem>
										<FormLabel>Email</FormLabel>
										<FormControl>
											<Input placeholder="Coach Email" {...field} />
										</FormControl>
										<FormMessage />
									</FormItem>
								)}
							/>
							<FormField
								control={form.control}
								name="level"
								render={({ field }) => (
									<FormItem>
										<FormLabel>Coach level</FormLabel>
										<Select onValueChange={field.onChange} value={field.value}>
											<FormControl>
												<SelectTrigger>
													<SelectValue placeholder="Coach Level" />
												</SelectTrigger>
											</FormControl>
											<SelectContent>
												{LEVELS.map((level) => (
													<SelectItem key={level.value} value={level.value}>{level.label}</SelectItem>
												))}
												{!LEVELS.some((level) => level.value === savedValues.level) && (
													<SelectItem value={savedValues.level}>{savedValues.level}</SelectItem>
												)}
											</SelectContent>
										</Select>
										<FormMessage />
									</FormItem>
								)}
							/>
							<FormField
								control={form.control}
								name="bioInfo"
								render={({ field }) => (
									<FormItem>
										<FormLabel>Bio</FormLabel>
										<FormControl>
											<Textarea placeholder="Coach Info" rows={7} {...field} />
										</FormControl>
										<FormDescription>{bioLength}/500 characters</FormDescription>
										<FormMessage />
									</FormItem>
								)}
							/>
							<FormItem>
								<FormLabel>Photo</FormLabel>
								<div className="flex items-center gap-3">
									{(preview || coach.imageUrl) && (
										<img
											src={preview || coach.imageUrl}
											alt=""
											style={{ width: 56, height: 56, objectFit: "cover", borderRadius: 8, flex: "none" }}
										/>
									)}
									<Input type="file" accept="image/*" onChange={handleFileChange} />
								</div>
								<FormDescription>
									{file ? "This photo will replace the current one." : "Optional. Leave empty to keep the current photo."}
								</FormDescription>
							</FormItem>

							<div className="footerBase">
								<Button type="submit" disabled={isPending}>
									{isPending ? "Saving..." : "Save changes"}
								</Button>
							</div>
						</form>
					</Form>
				</DialogContent>
			</Dialog>

			<button type="button" className="coachActions" aria-label={`Delete ${savedValues.coachName}`} onClick={removeCoach}>
				<svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24">
					<path fill="#de0f0f" d="M7 21q-.825 0-1.412-.587T5 19V6H4V4h5V3h6v1h5v2h-1v13q0 .825-.587 1.413T17 21zm2-4h2V8H9zm4 0h2V8h-2z"></path>
				</svg>
			</button>
		</div>
	)
}
