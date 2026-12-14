# ATP Admin

The back office for atpinternational.org: players, coaching, tournaments, money, the store,
the community and the website's content. React + TypeScript + Vite, TanStack Router (file
routes) and TanStack Query, shadcn/ui components and Tailwind.

## Run it

```bash
bun install
VITE_SERVER_API=http://localhost:8000 bun run dev   # the API server in ../server
bun run build                                        # what the Dockerfile runs
```

Sign in with an admin email and PIN. New admins are added by a signed-in admin under
**Settings → Admin accounts**.

## How it's organised

The menu has one section per area of the business. The list lives in
`src/app/navigation.tsx`, and each page's address matches its place in the menu:

| Section     | Pages (address)                                                                 |
|-------------|----------------------------------------------------------------------------------|
| Overview    | Today `/today` · Reports `/reports`                                              |
| Players     | All players `/players` · Memberships & training `/players/plans` · Coach assignments `/players/coach-assignments` |
| Coaching    | Coaches `/coaching/coaches` · Training packages `/coaching/packages` · Free sessions `/coaching/free-sessions` |
| Tournaments | Tournaments `/tournaments`, and one workspace per tournament `/tournaments/<id>` (tabs: Overview, Registrations, Draw & results, Live scores, Close & champions) · Friendlies `/tournaments/friendlies` · Rankings `/tournaments/rankings` · Champions `/tournaments/champions` |
| Money       | Payments `/money/payments` · Membership prices `/money/prices` · Membership perks `/money/perks` |
| Store       | ATP Royale `/store`                                                              |
| Community   | Clubhouse `/community` · Quiz & polls `/community/polls`                         |
| Website     | Site content `/website/text` (page text, page photos, testimonials, sponsor logos, footer links) · News `/website/news` · Gallery `/website/gallery` |
| Admin       | Settings `/settings`                                                             |

Old addresses (from before the reorganisation) redirect to their new place; the table is
`MOVED` in `src/app/navigation.tsx`.

## Where code lives

```
src/
  app/navigation.tsx      the menu, and old-address redirects
  routes/                 one file per page (TanStack file routes); keep them thin
    _admin.tsx            the frame: menu, page area, per-page error boundary
    _admin/<section>/…    pages, grouped like the menu
    index.tsx             sign-in
  features/<section>/…    the pieces a section's pages are built from (tables, editors, forms)
  components/page/        PageHeader, Panel, StatCard, LoadingState, ErrorState, EmptyState
  components/table/       DataTable (search, sort, columns, pages) and its parts
  components/ui/          shadcn/ui primitives
  apis/endpoints.ts       every call to the API server
  hooks/                  sign-in, uploads, toasts
```

## Conventions

- **Every page** starts with `<PageHeader>` and uses `Panel`, `StatCard` and the three
  states (`LoadingState`, `ErrorState`, `EmptyState`) from `components/page/page.tsx`.
  The frame sets the width and padding, so pages don't add their own.
- **Every list** uses `DataTable` from `components/table/data-table.tsx`.
- **A crash stays on its page.** The frame wraps each page in an error boundary, so a bad
  server answer shows an error with "Try again" instead of breaking the whole admin.
- **Adding a page:** create the route file under `routes/_admin/<section>/`, then add it
  to `NAV` in `src/app/navigation.tsx`. If it replaces an old address, add that to `MOVED`.
- Write labels and messages in plain words for the people running ATP, not developers.
