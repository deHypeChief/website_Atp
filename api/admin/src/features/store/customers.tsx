import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Input } from '@/components/ui/input'
import { EmptyState, ErrorState, LoadingState } from '@/components/page/page'
import { getStoreCustomers } from '@/apis/endpoints'
import { money } from './orders'

/**
 * The shop's customers: everyone who made a shopper account in ATP ROYALE, and every ATP member
 * who has bought something. Shopper accounts aren't players, so they're listed here and not in
 * Players (unless they later take out a membership).
 */
const day = (d?: string) => d ? new Date(d).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
type Filter = 'all' | 'shopper' | 'guest' | 'member' | 'bought'
type Customer = { _id: string, fullName: string, email: string, phoneNumber: string, kind: 'shopper' | 'guest' | 'member', member: boolean, confirmed: boolean, joinedAt: string, orders: number, spent: number, lastOrderAt: string | null }

export function CustomersTab() {
  const q = useQuery({ queryKey: ['store-customers'], queryFn: getStoreCustomers })
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')
  const list: Customer[] = useMemo(() => q.data || [], [q.data])
  const shown = useMemo(() => {
    const s = search.trim().toLowerCase()
    return list.filter(c => (filter === 'all' || (filter === 'bought' ? c.orders > 0 : c.kind === filter)) && (!s || `${c.fullName} ${c.email} ${c.phoneNumber}`.toLowerCase().includes(s)))
  }, [list, filter, search])
  if (q.isLoading) return <LoadingState text="Loading customers…" />
  if (q.isError) return <ErrorState error={q.error} retry={() => q.refetch()} />
  const counts = { all: list.length, shopper: list.filter(c => c.kind === 'shopper').length, guest: list.filter(c => c.kind === 'guest').length, member: list.filter(c => c.kind === 'member').length, bought: list.filter(c => c.orders > 0).length }
  const labels: Array<[Filter, string]> = [['all', 'Everyone'], ['shopper', 'Shopper accounts'], ['guest', 'Bought as guests'], ['member', 'ATP members'], ['bought', 'Have bought']]
  return <div className="space-y-3">
    <p className="text-sm text-muted-foreground">Shoppers create their account in the shop. Guests buy without signing in: their orders are kept under their email, and they become shoppers if they choose a password. ATP members sign in with the account they already have, and appear here once they buy.</p>
    <div className="flex flex-wrap items-center gap-2">
      {labels.map(([value, label]) => <button key={value} type="button" onClick={() => setFilter(value)} className={`rounded-full border px-3 py-1 text-sm ${filter === value ? 'bg-primary text-primary-foreground' : 'bg-card'}`}>{label} ({counts[value]})</button>)}
      <Input className="ml-auto w-full sm:w-64" placeholder="Search name, email or phone" value={search} onChange={e => setSearch(e.target.value)} />
    </div>
    {!shown.length ? <EmptyState title={list.length ? 'No customers match.' : 'No customers yet.'} text={list.length ? 'Try another filter or search.' : 'People who create a shopper account, and members who buy, appear here.'} />
      : <div className="overflow-x-auto rounded-lg border bg-card"><table className="w-full text-sm">
        <thead className="text-left text-xs text-muted-foreground"><tr><th className="p-3 font-medium">Customer</th><th className="p-3 font-medium">Account</th><th className="p-3 font-medium">Joined</th><th className="p-3 font-medium text-right">Orders</th><th className="p-3 font-medium text-right">Spent</th><th className="p-3 font-medium">Last order</th></tr></thead>
        <tbody>{shown.map(c => <tr key={c._id} className="border-t align-top">
          <td className="p-3"><p className="font-medium">{c.fullName || 'No name'}</p><p className="text-muted-foreground"><a className="underline-offset-2 hover:underline" href={`mailto:${c.email}`}>{c.email}</a>{c.phoneNumber && <> · <a className="underline-offset-2 hover:underline" href={`tel:${String(c.phoneNumber).replace(/\s/g, '')}`}>{c.phoneNumber}</a></>}</p></td>
          <td className="p-3"><span className={`rounded px-2 py-1 text-xs ${c.kind === 'shopper' ? 'bg-sky-100 text-sky-900 dark:bg-sky-900/40 dark:text-sky-100' : c.kind === 'guest' ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100' : 'bg-primary/10'}`}>{c.kind === 'shopper' ? 'Shopper' : c.kind === 'guest' ? 'Guest' : 'ATP member'}</span>{c.kind === 'shopper' && c.member && <span className="ml-1 rounded bg-primary/10 px-2 py-1 text-xs">Now a member</span>}{!c.confirmed && <p className="mt-1 text-xs text-amber-700">Email not confirmed yet</p>}</td>
          <td className="p-3 whitespace-nowrap">{day(c.joinedAt)}</td>
          <td className="p-3 text-right">{c.orders}</td>
          <td className="p-3 text-right whitespace-nowrap">{money(c.spent)}</td>
          <td className="p-3 whitespace-nowrap">{c.lastOrderAt ? day(c.lastOrderAt) : '—'}</td>
        </tr>)}</tbody>
      </table></div>}
  </div>
}
