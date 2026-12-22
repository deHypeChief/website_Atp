import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { disableTwoStep, enableTwoStep, getAdminActivity, getMySecurity, setSecurityPolicy, startTwoStep } from '@/apis/endpoints'

const errorText = (e: any) => e?.response?.data?.message || "That didn't work. Try again."
export const ROLE_LABEL: Record<string, string> = { owner: 'Owner', finance: 'Finance', staff: 'Staff' }
export const ROLE_HELP: Record<string, string> = {
  owner: 'Everything, including adding and removing admins',
  finance: 'Everything except admin accounts: prices, perks, payments, refunds and delivery prices too',
  staff: 'Day-to-day work: tournaments, players, coaching, store orders and content; no prices, refunds or payments ledger',
}

/** Your role, from the server, so pages can hide what you can't do. */
export const useMySecurity = () => useQuery({ queryKey: ['my-security'], queryFn: getMySecurity, staleTime: 60_000 })

/** Your own two-step sign-in with an authenticator app. */
export function MySignIn() {
  const qc = useQueryClient()
  const q = useMySecurity()
  const [setup, setSetup] = useState<{ secret: string, otpauthUrl: string } | null>(null)
  const [qr, setQr] = useState('')
  const [code, setCode] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean, text: string } | null>(null)
  useEffect(() => { if (setup) QRCode.toDataURL(setup.otpauthUrl, { margin: 1, width: 180 }).then(setQr).catch(() => setQr('')) }, [setup])
  const done = (r: any) => { setMsg({ ok: true, text: r.message }); setSetup(null); setCode(''); qc.invalidateQueries({ queryKey: ['my-security'] }); qc.invalidateQueries({ queryKey: ['adminAccounts'] }) }
  const start = useMutation({ mutationFn: startTwoStep, onSuccess: s => { setSetup(s); setMsg(null) }, onError: e => setMsg({ ok: false, text: errorText(e) }) })
  const enable = useMutation({ mutationFn: () => enableTwoStep(code), onSuccess: done, onError: e => setMsg({ ok: false, text: errorText(e) }) })
  const disable = useMutation({ mutationFn: () => disableTwoStep(code), onSuccess: done, onError: e => setMsg({ ok: false, text: errorText(e) }) })
  const on = q.data?.twoStep
  return <section className="space-y-4 rounded-lg border bg-card p-5">
    <div>
      <h2 className="text-base font-semibold">Your sign-in</h2>
      <p className="text-sm text-muted-foreground">Role: <strong>{ROLE_LABEL[q.data?.role || 'owner']}</strong> · two-step sign-in is <strong>{on ? 'on' : 'off'}</strong>. With two-step sign-in, a stolen PIN alone can't get into the admin.</p>
    </div>
    {!on && !setup && <Button onClick={() => start.mutate()} disabled={start.isPending}>Set up two-step sign-in</Button>}
    {setup && <form className="grid gap-4 sm:grid-cols-[auto_1fr]" onSubmit={e => { e.preventDefault(); enable.mutate() }}>
      {qr ? <img src={qr} alt="QR code for your authenticator app" className="h-44 w-44 rounded border bg-white p-1" /> : <div className="h-44 w-44" />}
      <div className="space-y-2 text-sm">
        <ol className="list-decimal space-y-1 pl-5">
          <li>Install Google Authenticator, Microsoft Authenticator or Authy on your phone.</li>
          <li>Scan the code, or enter this key by hand: <code className="break-all rounded bg-muted px-1">{setup.secret}</code></li>
          <li>Type the 6-digit code the app shows.</li>
        </ol>
        <div className="flex gap-2"><Input className="w-32" inputMode="numeric" maxLength={6} placeholder="123456" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} aria-label="Code from the app" /><Button type="submit" disabled={code.length !== 6 || enable.isPending}>Turn on</Button><Button type="button" variant="ghost" onClick={() => setSetup(null)}>Cancel</Button></div>
      </div>
    </form>}
    {on && q.data?.requireTwoStep && q.data?.role !== 'staff' && <p className="text-sm text-muted-foreground">Two-step sign-in is required for your role, so it stays on.</p>}
    {on && !(q.data?.requireTwoStep && q.data?.role !== 'staff') && <form className="flex flex-wrap items-center gap-2" onSubmit={e => { e.preventDefault(); if (window.confirm('Turn off two-step sign-in? Your PIN alone will get you in.')) disable.mutate() }}>
      <span className="text-sm text-muted-foreground">To turn it off, enter a code from your app:</span>
      <Input className="w-32" inputMode="numeric" maxLength={6} placeholder="123456" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} aria-label="Code from the app" />
      <Button type="submit" variant="outline" disabled={code.length !== 6 || disable.isPending}>Turn off</Button>
    </form>}
    {msg && <p role="status" className={`text-sm ${msg.ok ? 'text-[#4d7a00] dark:text-[#a6e22e]' : 'text-red-600 dark:text-red-400'}`}>{msg.text}</p>}
  </section>
}

/** Owner only: make two-step sign-in required for every admin (the default). */
export function SignInRules() {
  const qc = useQueryClient()
  const q = useMySecurity()
  const [msg, setMsg] = useState<{ ok: boolean, text: string } | null>(null)
  const save = useMutation({ mutationFn: setSecurityPolicy, onSuccess: r => { setMsg({ ok: true, text: r.message }); qc.invalidateQueries({ queryKey: ['my-security'] }) }, onError: e => setMsg({ ok: false, text: errorText(e) }) })
  if (q.data?.role !== 'owner') return null
  const required = !!q.data?.requireTwoStep
  return <section className="space-y-3 rounded-lg border bg-card p-5">
    <div>
      <h2 className="text-base font-semibold">Sign-in rules</h2>
      <p className="text-sm text-muted-foreground">Two-step sign-in is <strong>{required ? 'required' : 'optional'}</strong> for every admin. When it's required, an admin without it can only set it up until they have. Keep it on: a stolen PIN alone then isn't enough to get in.</p>
    </div>
    {!q.data?.twoStep && <p className="text-sm text-muted-foreground">Turn on two-step sign-in for yourself first (above).</p>}
    <Button variant={required ? 'outline' : 'default'} disabled={save.isPending || (!required && !q.data?.twoStep)} onClick={() => { if (window.confirm(required ? 'Make two-step sign-in optional again?' : 'Require two-step sign-in for every Owner and Finance admin? Anyone without it will have to set it up before doing anything else.')) save.mutate(!required) }}>{required ? 'Make it optional' : 'Require two-step sign-in'}</Button>
    {msg && <p role="status" className={`text-sm ${msg.ok ? 'text-[#4d7a00] dark:text-[#a6e22e]' : 'text-red-600 dark:text-red-400'}`}>{msg.text}</p>}
  </section>
}

/** Shown instead of the admin pages when an Owner has required two-step sign-in and you haven't set it up. */
export function TwoStepRequired() {
  return <div className="mx-auto max-w-2xl space-y-4">
    <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-5">
      <h1 className="text-xl font-semibold">Set up two-step sign-in to continue</h1>
      <p className="mt-1 text-sm text-muted-foreground">An owner has made two-step sign-in required for your role. Once it's set up, the rest of the admin opens again. It takes about two minutes with an authenticator app on your phone.</p>
    </div>
    <MySignIn />
  </div>
}

/** Plain words for the changes people make most often; anything else shows its address. */
const ACTIONS: Array<[RegExp, string]> = [
  [/^PUT \/perks\/admin\/prices$/, 'Changed membership prices'],
  [/^PUT \/perks\/admin/, 'Changed membership perks'],
  [/^POST \/store\/admin\/orders\/[^/]+\/cancel$/, 'Cancelled a store order'],
  [/^POST \/store\/admin\/orders\/[^/]+\/refund$/, 'Refunded a store order'],
  [/^PUT \/store\/admin\/orders\/[^/]+\/status$/, 'Updated a store order'],
  [/^PUT \/store\/admin\/settings$/, 'Changed store settings'],
  [/^(POST|PUT) \/store\/admin\/products/, 'Saved a product'],
  [/^DELETE \/store\/admin\/products/, 'Archived or deleted a product'],
  [/^PUT \/store\/admin\/complaints/, 'Answered a problem report'],
  [/^POST \/admin\/createAdmin$/, 'Added an admin'],
  [/^PUT \/admin\/admins\/[^/]+\/role$/, "Changed an admin's role"],
  [/^DELETE \/admin\/admins\/[^/]+\/two-step$/, "Reset an admin's two-step sign-in"],
  [/^DELETE \/admin\/admins/, 'Removed an admin'],
  [/^POST \/admin\/security\/two-step\/enable$/, 'Turned on two-step sign-in'],
  [/^POST \/admin\/security\/two-step\/disable$/, 'Turned off two-step sign-in'],
  [/^(POST|PUT|DELETE) \/billing\/packages\/admin/, 'Changed training packages'],
]
const describe = (method: string, path: string) => ACTIONS.find(([re]) => re.test(`${method} ${path}`))?.[1] || `${method} ${path}`

/** Owners only: the last 200 changes made in the admin, and attempts that were refused. */
export function ActivityLog() {
  const q = useQuery({ queryKey: ['admin-activity'], queryFn: getAdminActivity })
  if (q.isError) return null // not an owner
  return <section className="space-y-3 rounded-lg border bg-card p-5">
    <div><h2 className="text-base font-semibold">Activity log</h2><p className="text-sm text-muted-foreground">The last 200 changes made in the admin, newest first. Viewing pages isn't recorded; refused attempts are.</p></div>
    {q.isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : !q.data?.length ? <p className="text-sm text-muted-foreground">Nothing yet.</p> : <div className="max-h-96 overflow-auto rounded-md border">
      <table className="w-full text-sm"><thead className="sticky top-0 bg-card text-left text-xs text-muted-foreground"><tr><th className="p-2 font-medium">When</th><th className="p-2 font-medium">Who</th><th className="p-2 font-medium">What</th><th className="p-2 font-medium">Result</th></tr></thead>
        <tbody>{q.data.map(a => <tr key={a._id} className="border-t"><td className="whitespace-nowrap p-2 text-muted-foreground">{new Date(a.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td><td className="p-2">{a.adminName}</td><td className="p-2">{describe(a.method, a.path)}</td><td className={`p-2 ${a.status >= 400 ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground'}`}>{a.status === 403 ? 'Refused' : a.status >= 400 ? 'Failed' : 'Done'}</td></tr>)}</tbody></table>
    </div>}
  </section>
}
