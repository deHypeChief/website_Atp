import {
    BarChart3, BrainCircuit, Crown, Gift, Images, Link2, ListOrdered, MessagesSquare, Newspaper, Package,
    PanelsTopLeft, Radio, Settings, ShoppingBag, Sun, Trophy, UserCog, Users, WalletCards,
} from "lucide-react"
import type { ComponentType } from "react"

/**
 * The admin's sections and pages, in menu order. This is the single list the sidebar is
 * built from: to add a page, create its route file and add it here.
 *   exact: highlight only on this address (for a section's first page, so its sub-pages
 *          don't light it up too)
 */
export type NavItem = { label: string, to: string, icon: ComponentType<{ className?: string }>, exact?: boolean }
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
        ],
    },
    {
        label: "Tournaments", items: [
            { label: "Tournaments", to: "/tournaments", icon: Trophy, exact: true },
            { label: "Registrations & live scores", to: "/tournaments/registrations", icon: Radio },
            { label: "Draws & results", to: "/tournaments/results", icon: ListOrdered },
            { label: "Champions", to: "/tournaments/champions", icon: Crown },
        ],
    },
    {
        label: "Money", items: [
            { label: "Membership perks", to: "/money/perks", icon: Gift },
        ],
    },
    {
        label: "Store", items: [
            { label: "ATP Royale", to: "/store", icon: ShoppingBag },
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
            { label: "Gallery", to: "/website/gallery", icon: Images },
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
    "/matches": "/tournaments/registrations",
    "/customMatches": "/tournaments/results",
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
