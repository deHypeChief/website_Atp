import {
    BarChart3, BrainCircuit, Crown, Gift, Images, Link2, ListOrdered, MessagesSquare, Newspaper, Package,
    PanelsTopLeft, Receipt, Settings, Store, Swords, ShoppingBag, Sun, Trophy, UserCog, Users, Tags, Video, WalletCards,
} from "lucide-react"
import type { ComponentType } from "react"

/**
 * The admin's sections and pages, in menu order. This is the single list the sidebar is
 * built from: to add a page, create its route file and add it here.
 *   exact:       highlight only on this address (for a section's first page, so its
 *                sibling pages don't light it up too)
 *   exactExcept: highlight on this address and anything under it except the pages listed
 */
export type NavItem = {
    label: string, to: string, icon: ComponentType<{ className?: string }>
    exact?: boolean
    /** Highlight on this address and its sub-pages (e.g. one tournament), except these sibling pages. */
    exactExcept?: string[]
    /** Hidden from admins below this role (the server refuses the page's data anyway). */
    need?: "finance" | "owner"
}
export type NavSection = { label: string, items: NavItem[] }

export const NAV: NavSection[] = [
    {
        label: "Overview", items: [
            { label: "Today", to: "/today", icon: Sun },
            { label: "Reports", to: "/reports", icon: BarChart3 },
        ],
    },
    {
        label: "Players", items: [
            { label: "All players", to: "/players", icon: Users, exact: true },
            { label: "Memberships & training", to: "/players/plans", icon: WalletCards },
            { label: "Coach assignments", to: "/players/coach-assignments", icon: Link2 },
        ],
    },
    {
        label: "Coaching", items: [
            { label: "Coaches", to: "/coaching/coaches", icon: UserCog },
            { label: "Training packages", to: "/coaching/packages", icon: Package },
            { label: "Free sessions", to: "/coaching/free-sessions", icon: Gift },
            { label: "Tutorials", to: "/coaching/tutorials", icon: Video },
        ],
    },
    {
        label: "Tournaments", items: [
            { label: "Tournaments", to: "/tournaments", icon: Trophy, exactExcept: ["/tournaments/friendlies", "/tournaments/rankings", "/tournaments/champions"] },
            { label: "Friendlies", to: "/tournaments/friendlies", icon: Swords },
            { label: "Rankings", to: "/tournaments/rankings", icon: ListOrdered },
            { label: "Champions", to: "/tournaments/champions", icon: Crown },
        ],
    },
    {
        label: "Money", items: [
            { label: "Payments", to: "/money/payments", icon: Receipt, need: "finance" },
            { label: "Membership prices", to: "/money/prices", icon: Tags },
            { label: "Membership perks", to: "/money/perks", icon: Gift },
        ],
    },
    {
        label: "Store", items: [
            { label: "ATP Royale", to: "/store", icon: ShoppingBag },
            { label: "Vendors", to: "/vendors", icon: Store },
        ],
    },
    {
        label: "Community", items: [
            { label: "Clubhouse", to: "/community", icon: MessagesSquare, exact: true },
            { label: "Quiz & polls", to: "/community/polls", icon: BrainCircuit },
        ],
    },
    {
        label: "Website", items: [
            { label: "Site content", to: "/website/text", icon: PanelsTopLeft },
            { label: "News", to: "/website/news", icon: Newspaper },
            { label: "Picture vault", to: "/website/vault", icon: Images },
            { label: "Club moments", to: "/website/gallery", icon: Images },
        ],
    },
    {
        label: "Admin", items: [
            { label: "Settings", to: "/settings", icon: Settings },
        ],
    },
]

/** Old addresses (bookmarks, links in messages) and where they live now. */
export const MOVED: Record<string, string> = {
    "/dashboard": "/reports",
    "/users": "/players",
    "/subscriptions": "/players/plans",
    "/linkedPlayers": "/players/coach-assignments",
    "/coaches": "/coaching/coaches",
    "/trainingPackages": "/coaching/packages",
    "/matches": "/tournaments",
    "/customMatches": "/tournaments",
    "/tournaments/registrations": "/tournaments",
    "/tournaments/results": "/tournaments",
    "/champions": "/tournaments/champions",
    "/leaderboard": "/tournaments/champions",
    "/perks": "/money/perks",
    "/billings": "/players/plans",
    "/engagement": "/community/polls",
    "/content": "/website/text",
    "/cms": "/website/news",
    "/cms/new": "/website/news/new",
    "/gallery": "/website/gallery",
}

const RANK = { staff: 1, finance: 2, owner: 3 } as const
/** Whether a menu item is shown to an admin with this role. */
export const canSee = (item: NavItem, role?: string) => !item.need || RANK[(role as keyof typeof RANK) || "owner"] >= RANK[item.need]
