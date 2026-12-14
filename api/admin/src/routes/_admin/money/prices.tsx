import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ErrorState, LoadingState, PageHeader } from '@/components/page/page'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { getMembershipPrices, saveMembershipPrices, type MembershipPrices, type PlanKey } from '@/apis/endpoints'

export const Route = createFileRoute('/_admin/money/prices')({ component: PricesPage })

/**
 * Money → Membership prices. What Premium costs. The server charges these at checkout and on
 * auto-renewal, and the website's plan cards show them. For quarterly and yearly you can type
 * either a discount (off paying monthly for the same time) or a price; each fills in the other.
 */
const PLANS: Array<{ key: PlanKey, label: string, months: number }> = [
  { key: 'monthly', label: 'Monthly', months: 1 },
  { key: 'quarterly', label: 'Quarterly', months: 3 },
  { key: 'yearly', label: 'Yearly', months: 12 },
]
type Discounted = Exclude<PlanKey, 'monthly'>
const naira = (n: number) => `₦${Math.round(n).toLocaleString('en-NG')}`
const errorText = (e: unknown) => (e as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Something went wrong. Try again.'

/** % off paying monthly for the same months, to one decimal place. */
const discountOf = (p: MembershipPrices, key: Discounted) => {
  const months = key === 'quarterly' ? 3 : 12
  const full = p.monthly.price * months
  return full > 0 ? Math.round((1 - p[key].price / full) * 1000) / 10 : 0
}
/** The price for a discount, rounded to the nearest ₦100. */
const priceFor = (monthly: number, months: number, pct: number) => Math.round(monthly * months * (1 - pct / 100) / 100) * 100

/** Same rules as the server: whole naira ₦100 to ₦10m, and no longer plan costs more per month. */
function problemWith(p: MembershipPrices): string | null {
  for (const { key, label } of PLANS) {
    const { price, dollarPrice } = p[key]
    if (!Number.isInteger(price) || price < 100 || price > 10_000_000) return `${label} price must be a whole number of naira between ₦100 and ₦10,000,000.`
    if (!Number.isFinite(dollarPrice) || dollarPrice < 0) return `${label} dollar price can't be below $0.`
  }
  const perMonth = (k: PlanKey) => p[k].price / PLANS.find(x => x.key === k)!.months
  if (perMonth('quarterly') > perMonth('monthly')) return `Quarterly works out at ${naira(perMonth('quarterly'))} a month, more than monthly (${naira(perMonth('monthly'))}). A longer plan can't cost more per month.`
  if (perMonth('yearly') > perMonth('quarterly')) return `Yearly works out at ${naira(perMonth('yearly'))} a month, more than quarterly (${naira(perMonth('quarterly'))} a month). A longer plan can't cost more per month.`
  return null
}

function PricesPage() {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['membershipPrices'], queryFn: getMembershipPrices })
  const [form, setForm] = useState<MembershipPrices | null>(null)
  const [pct, setPct] = useState<Record<Discounted, string>>({ quarterly: '', yearly: '' })
  const [msg, setMsg] = useState<{ ok: boolean, text: string } | null>(null)
  const load = (p: MembershipPrices) => { setForm(p); setPct({ quarterly: String(discountOf(p, 'quarterly')), yearly: String(discountOf(p, 'yearly')) }) }
  useEffect(() => { if (q.data) load(q.data) }, [q.data])
  const save = useMutation({
    mutationFn: () => saveMembershipPrices(form!),
    onSuccess: r => { setMsg({ ok: true, text: r.message }); qc.setQueryData(['membershipPrices'], r.prices); load(r.prices) },
    onError: e => setMsg({ ok: false, text: errorText(e) }),
  })

  if (q.isLoading || (!form && !q.isError)) return <><Header /><LoadingState text="Loading prices…" /></>
  if (q.isError || !form) return <><Header /><ErrorState error={q.error} retry={() => q.refetch()} /></>

  const change = (next: MembershipPrices, nextPct = pct) => { setForm(next); setPct(nextPct); setMsg(null) }
  // Monthly moves: quarterly and yearly keep their discounts.
  const setMonthly = (price: number) => {
    const next = { ...form, monthly: { ...form.monthly, price } }
    for (const key of ['quarterly', 'yearly'] as Discounted[]) {
      const d = Number(pct[key])
      if (price > 0 && pct[key] !== '' && Number.isFinite(d)) next[key] = { ...next[key], price: priceFor(price, key === 'quarterly' ? 3 : 12, d) }
    }
    change(next)
  }
  const setPrice = (key: Discounted, price: number) => {
    const next = { ...form, [key]: { ...form[key], price } }
    change(next, { ...pct, [key]: String(discountOf(next, key)) })
  }
  const setDiscount = (key: Discounted, text: string) => {
    const d = Number(text)
    const next = text !== '' && Number.isFinite(d) && d >= 0 && d < 100
      ? { ...form, [key]: { ...form[key], price: priceFor(form.monthly.price, key === 'quarterly' ? 3 : 12, d) } }
      : form
    change(next, { ...pct, [key]: text })
  }
  const setDollars = (key: PlanKey, dollarPrice: number) => change({ ...form, [key]: { ...form[key], dollarPrice } })

  const problem = problemWith(form)
  const dirty = JSON.stringify(form) !== JSON.stringify(q.data)
  const confirmAndSave = () => {
    const lines = PLANS.map(p => `${p.label}: ${naira(form[p.key].price)} ($${form[p.key].dollarPrice})`).join('\n')
    if (window.confirm(`Charge these prices from now on?\n\n${lines}\n\nNew purchases pay them straight away, and members on auto-renewal pay them at their next renewal.`)) save.mutate()
  }

  return (
    <>
      <Header />
      <form className="space-y-6 rounded-lg border bg-card p-5" onSubmit={e => { e.preventDefault(); if (!problem) confirmAndSave() }}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="py-2 pr-4 font-medium">Plan</th>
                <th className="py-2 pr-4 font-medium">Discount off monthly</th>
                <th className="py-2 pr-4 font-medium">Price</th>
                <th className="py-2 pr-4 font-medium">Works out at</th>
                <th className="py-2 pr-4 font-medium">Dollar price (shown only)</th>
              </tr>
            </thead>
            <tbody>
              {PLANS.map(({ key, label, months }) => {
                const full = form.monthly.price * months
                return (
                  <tr key={key} className="border-b last:border-0 align-top">
                    <td className="py-4 pr-4">
                      <p className="font-medium">{label}</p>
                      <p className="text-xs text-muted-foreground">{months === 1 ? '1 month' : `${months} months`}</p>
                    </td>
                    <td className="py-4 pr-4">
                      {key === 'monthly' ? <p className="pt-2 text-muted-foreground">The base price</p> : (
                        <>
                          <Suffixed suffix="%">
                            <Input inputMode="decimal" aria-label={`${label} discount`} className="w-24" value={pct[key]} onChange={e => setDiscount(key, e.target.value)} />
                          </Suffixed>
                          <p className="mt-1 text-xs text-muted-foreground">Off {naira(full)} · rounded to ₦100</p>
                        </>
                      )}
                    </td>
                    <td className="py-4 pr-4">
                      <Suffixed prefix="₦">
                        <Input type="number" min={100} step={1} aria-label={`${label} price`} className="w-32" value={form[key].price || ''}
                          onChange={e => key === 'monthly' ? setMonthly(Number(e.target.value)) : setPrice(key, Number(e.target.value))} />
                      </Suffixed>
                      {key === 'monthly' && <p className="mt-1 text-xs text-muted-foreground">Quarterly and yearly keep their discounts when this changes.</p>}
                    </td>
                    <td className="py-4 pr-4 pt-6">
                      <p>{naira(form[key].price / months)} a month</p>
                      {key === 'yearly' && <p className="text-xs text-muted-foreground">{comparedWithQuarters(form)}</p>}
                      {key !== 'monthly' && <p className="text-xs text-muted-foreground">Card says: {cardLine(form, key)}</p>}
                    </td>
                    <td className="py-4 pr-4">
                      <Suffixed prefix="$">
                        <Input type="number" min={0} step="any" aria-label={`${label} dollar price`} className="w-24" value={form[key].dollarPrice} onChange={e => setDollars(key, Number(e.target.value))} />
                      </Suffixed>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {problem && <p role="alert" className="rounded-md border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-300">{problem}</p>}
        <p className="text-sm text-muted-foreground">
          New purchases pay the new prices as soon as you save. Members who've already paid keep what they bought; members on auto-renewal pay the new price at their next renewal. The website's plan cards update within a few minutes. Payments are charged in naira; the dollar price is only displayed.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={!dirty || !!problem || save.isPending}>{save.isPending ? 'Saving…' : 'Save prices'}</Button>
          {dirty && <Button type="button" variant="ghost" onClick={() => { load(q.data!); setMsg(null) }}>Undo changes</Button>}
          {msg && <p role="status" className={`text-sm ${msg.ok ? 'text-[#4d7a00] dark:text-[#a6e22e]' : 'text-red-600 dark:text-red-400'}`}>{msg.text}</p>}
        </div>
      </form>
    </>
  )
}

function Header() {
  return <PageHeader title="Membership prices" description={<>What Premium costs. Checkout, auto-renewals and the website's plan cards all use these prices. What members get is set in <Link to="/money/perks" className="underline underline-offset-2">Membership perks</Link>.</>} />
}

function Suffixed({ prefix, suffix, children }: { prefix?: string, suffix?: string, children: React.ReactNode }) {
  return <div className="flex items-center gap-1.5">{prefix && <span className="text-muted-foreground">{prefix}</span>}{children}{suffix && <span className="text-muted-foreground">{suffix}</span>}</div>
}

/** What the website's plan card will say, the same sum the website does. */
function cardLine(p: MembershipPrices, key: Discounted) {
  const pct = Math.round(discountOf(p, key))
  return pct > 0 ? `"Save ${pct}% on this plan"` : 'no saving line'
}

function comparedWithQuarters(p: MembershipPrices) {
  const diff = p.quarterly.price * 4 - p.yearly.price
  if (diff > 0) return `${naira(diff)} less than four quarters (${naira(p.quarterly.price * 4)})`
  if (diff === 0) return `Same as four quarters (${naira(p.quarterly.price * 4)})`
  return `${naira(-diff)} more than four quarters`
}
