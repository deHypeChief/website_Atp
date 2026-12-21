import { createFileRoute, Link, Outlet, redirect, useLocation, useRouterState } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { LogOut, Menu, X } from 'lucide-react'
import { useAuth } from '@/hooks/use-auth'
import { NAV, canSee } from '@/app/navigation'
import { TwoStepRequired, useMySecurity } from '@/features/settings/security'
import { PageErrorBoundary } from '@/components/error-boundary'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/_admin')({
    beforeLoad: async ({ context }) => {
        const auth = await context.authentication.isAuthenticated()
        if (!auth) throw redirect({ to: '/' })
    },
    component: AdminFrame,
})

/** The admin frame: the menu (from app/navigation.tsx) and the page area. */
function AdminFrame() {
    const { admin, adminLogout } = useAuth()
    const { pathname } = useLocation()
    // The error boundary resets once the new page has actually loaded (not on the click),
    // so a crash on one page never carries over to the next.
    const loadedPath = useRouterState({ select: s => s.resolvedLocation?.pathname ?? s.location.pathname })
    const [menuOpen, setMenuOpen] = useState(false)
    const mainRef = useRef<HTMLElement>(null)
    // A new page starts at the top, and the phone menu closes.
    useEffect(() => { mainRef.current?.scrollTo({ top: 0 }); setMenuOpen(false) }, [pathname])
    const me = admin()
    // An item with exactExcept lights up on its sub-pages, but not on the sibling pages it lists.
    const isExcluded = (item: { exactExcept?: string[] }) => !!item.exactExcept?.some(p => pathname === p || pathname.startsWith(p + '/'))
    const logout = async () => { await adminLogout(); window.location.assign("/") }
    const security = useMySecurity().data
    const role = security?.role

    return (
        <div className="flex h-dvh overflow-hidden bg-background text-foreground">
            <aside className={cn(
                "fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r bg-card transition-transform md:static md:translate-x-0",
                menuOpen ? "translate-x-0" : "-translate-x-full",
            )}>
                <div className="flex h-14 items-center gap-2 border-b px-4">
                    <span className="grid h-8 w-8 place-items-center rounded-md bg-[#9be229] text-xs font-black text-[#06182e]">ATP</span>
                    <span className="font-semibold">Admin</span>
                    <button className="ml-auto rounded p-1 md:hidden" onClick={() => setMenuOpen(false)} aria-label="Close menu"><X className="h-5 w-5" /></button>
                </div>
                <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="Admin">
                    {NAV.map(section => (
                        <div key={section.label}>
                            <p className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{section.label}</p>
                            {section.items.filter(item => canSee(item, role)).map(item => (
                                <Link
                                    key={item.to}
                                    to={item.to}
                                    activeOptions={{ exact: !!item.exact || isExcluded(item) }}
                                    className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
                                    activeProps={{ className: "!bg-muted !text-foreground font-medium", "aria-current": "page" } as any}
                                >
                                    <item.icon className="h-4 w-4 shrink-0" />{item.label}
                                </Link>
                            ))}
                        </div>
                    ))}
                </nav>
                <div className="flex items-center gap-3 border-t p-3">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted text-sm font-semibold">{me?.name?.charAt(0) || 'A'}</span>
                    <div className="min-w-0 flex-1 text-sm">
                        <p className="truncate font-medium">{me?.name}</p>
                        <p className="truncate text-xs text-muted-foreground">{me?.email}</p>
                    </div>
                    <button onClick={logout} className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Sign out" title="Sign out"><LogOut className="h-4 w-4" /></button>
                </div>
            </aside>
            {menuOpen && <button className="fixed inset-0 z-30 bg-black/50 md:hidden" aria-label="Close menu" onClick={() => setMenuOpen(false)} />}
            <div className="flex min-w-0 flex-1 flex-col">
                <header className="flex h-14 shrink-0 items-center gap-3 border-b px-4 md:hidden">
                    <button onClick={() => setMenuOpen(true)} aria-label="Open menu" className="rounded p-1"><Menu className="h-5 w-5" /></button>
                    <span className="font-semibold">ATP Admin</span>
                </header>
                <main ref={mainRef} className="flex-1 overflow-y-auto">
                    <div className="mx-auto w-full max-w-7xl px-4 py-6 md:px-8 md:py-8">
                        <PageErrorBoundary key={loadedPath}>{security?.mustSetUpTwoStep ? <TwoStepRequired /> : <Outlet />}</PageErrorBoundary>
                    </div>
                </main>
            </div>
        </div>
    )
}
