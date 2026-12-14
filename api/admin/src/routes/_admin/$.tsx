import { createFileRoute, Link, redirect } from '@tanstack/react-router'
import { MOVED } from '@/app/navigation'
import { EmptyState, PageHeader } from '@/components/page/page'

/**
 * Any admin address that isn't a page: an old address is sent to where that page lives
 * now (see MOVED in app/navigation.tsx); anything else gets a "not found" page.
 */
export const Route = createFileRoute('/_admin/$')({
    beforeLoad: ({ location }) => {
        const to = MOVED[location.pathname.replace(/\/+$/, '')]
        if (to) throw redirect({ to, replace: true })
    },
    component: () => (
        <>
            <PageHeader title="Page not found" />
            <EmptyState title="There's no admin page at this address." text="It may have moved when the admin was reorganised." action={<Link to="/today" className="text-sm font-medium hover:underline">Go to Today</Link>} />
        </>
    ),
})
