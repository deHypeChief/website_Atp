import { ReactNode } from "react"
import { Link } from "@tanstack/react-router"
import { AlertTriangle, ArrowLeft, Inbox, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/**
 * The building blocks every admin page uses, so pages look and behave the same:
 *   <PageHeader> at the top, then <Panel>s, with <StatCard>s for numbers and
 *   <LoadingState> / <ErrorState> / <EmptyState> while data loads, fails or is empty.
 * The admin frame (routes/_admin.tsx) already sets the page width and padding.
 */

export function PageHeader({ title, description, actions, back }: {
    title: string
    description?: ReactNode
    actions?: ReactNode
    back?: { to: string, label: string }
}) {
    return (
        <header className="mb-6 space-y-3">
            {back && (
                <Link to={back.to} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
                    <ArrowLeft className="h-4 w-4" />{back.label}
                </Link>
            )}
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 space-y-1">
                    <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{title}</h1>
                    {description && <p className="max-w-2xl text-sm text-muted-foreground">{description}</p>}
                </div>
                {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
            </div>
        </header>
    )
}

/** A titled card that groups one job on a page. */
export function Panel({ title, description, actions, children, className }: {
    title?: ReactNode
    description?: ReactNode
    actions?: ReactNode
    children: ReactNode
    className?: string
}) {
    return (
        <section className={cn("rounded-lg border bg-card p-5", className)}>
            {(title || actions) && (
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                        {title && <h2 className="text-base font-semibold">{title}</h2>}
                        {description && <p className="text-sm text-muted-foreground">{description}</p>}
                    </div>
                    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
                </div>
            )}
            {children}
        </section>
    )
}

/** One number with a label. Pass `to` to make it a link to where it's dealt with. */
export function StatCard({ label, value, hint, icon, to, tone = "default" }: {
    label: string
    value: ReactNode
    hint?: ReactNode
    icon?: ReactNode
    to?: string
    tone?: "default" | "attention"
}) {
    const body = (
        <div className={cn(
            "h-full rounded-lg border bg-card p-4 transition-colors",
            to && "hover:border-foreground/30",
            tone === "attention" && "border-[#9be229]/60 bg-[#9be229]/[0.06]",
        )}>
            <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
                <span>{label}</span>{icon}
            </div>
            <div className="mt-2 text-2xl font-semibold tabular-nums">{value}</div>
            {hint && <div className="mt-1 text-xs text-muted-foreground">{hint}</div>}
        </div>
    )
    return to ? <Link to={to} className="block">{body}</Link> : body
}

export function LoadingState({ text = "Loading…" }: { text?: string }) {
    return (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground" role="status">
            <Loader2 className="h-4 w-4 animate-spin" />{text}
        </div>
    )
}

export function ErrorState({ title = "This couldn't load.", error, retry }: { title?: string, error?: unknown, retry?: () => void }) {
    const detail = (error as any)?.response?.data?.message || (error as any)?.message
    return (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed py-12 text-center" role="alert">
            <AlertTriangle className="h-6 w-6 text-red-500" />
            <div className="space-y-1">
                <p className="font-medium">{title}</p>
                {detail && <p className="text-sm text-muted-foreground">{String(detail)}</p>}
            </div>
            {retry && <Button variant="outline" size="sm" onClick={retry}>Try again</Button>}
        </div>
    )
}

export function EmptyState({ title, text, action, icon }: { title: string, text?: ReactNode, action?: ReactNode, icon?: ReactNode }) {
    return (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed py-12 text-center">
            <div className="text-muted-foreground">{icon || <Inbox className="h-6 w-6" />}</div>
            <div className="space-y-1">
                <p className="font-medium">{title}</p>
                {text && <p className="mx-auto max-w-md text-sm text-muted-foreground">{text}</p>}
            </div>
            {action}
        </div>
    )
}
