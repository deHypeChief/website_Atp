import Header from '@/components/blocks/header/header'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/hooks/use-auth'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Input } from '@/components/ui/input'
import { addAdminAccount, getAdminAccounts, getMailStatus, removeAdminAccount, sendTestMail } from '@/apis/endpoints'
import { useQueryClient } from '@tanstack/react-query'

export const Route = createFileRoute('/_admin/settings')({
  component: () => <Settings />,
})

function Settings() {
  const { adminLogout } = useAuth()
  const navigate = useNavigate()

  function handleLogout() {
    adminLogout()
    navigate({ to: "/" })
  }
  return (
    <div className="settings">
      <Header title='Settings' subText='Create and manage your settings here'></Header>

      <div className="userContent grid max-w-2xl gap-6">
        <AdminAccounts />
        <MailCheck />
        <div><Button variant={"destructive"} onClick={handleLogout}>Logout Admin</Button></div>
      </div>
    </div>
  )
}
/** Email health: password reset codes, invites and receipts all depend on it. */
function MailCheck() {
  const status = useQuery({ queryKey: ['mailStatus'], queryFn: getMailStatus, staleTime: 0, refetchOnWindowFocus: false })
  const [to, setTo] = useState('')
  const test = useMutation({ mutationFn: () => sendTestMail(to) })
  const s = status.data
  const result = test.data || (test.error as any)?.response?.data
  return (
    <section className="rounded-lg border p-5 space-y-4">
      <div>
        <h2 className="text-base font-semibold">Email</h2>
        <p className="text-sm text-muted-foreground">Password reset codes, coach invites, receipts and reminders are sent by email. Check it works here.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        {status.isLoading || status.isFetching ? <span>Checking the mail server…</span> : s ? (
          <span className={s.ok ? 'font-medium text-[#4d7a00] dark:text-[#a6e22e]' : 'font-medium text-red-600 dark:text-red-400'}>
            {s.ok ? `Connected: ${s.host}:${s.port} as ${s.sender}` : 'Email is not working'}
          </span>
        ) : <span className="text-red-600">Couldn't check. {(status.error as any)?.message}</span>}
        <Button type="button" variant="outline" size="sm" disabled={status.isFetching} onClick={() => status.refetch()}>Check again</Button>
      </div>
      {s && !s.ok && s.problem && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{s.problem}</p>}
      <form className="flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); test.mutate() }}>
        <Input type="email" required value={to} onChange={e => setTo(e.target.value)} placeholder="Send a test to… (your email)" className="max-w-xs" />
        <Button type="submit" disabled={test.isPending}>{test.isPending ? 'Sending…' : 'Send test email'}</Button>
      </form>
      {result?.message && <p role="status" className={`text-sm ${result.ok ? 'text-[#4d7a00] dark:text-[#a6e22e]' : 'text-red-600 dark:text-red-400'}`}>{result.message}</p>}
    </section>
  )
}

const when = (d?: string | null) => d ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Never'

/** Everyone who can sign in to this admin. Check it for accounts you don't recognise. */
function AdminAccounts() {
  const qc = useQueryClient()
  const { admin } = useAuth()
  const me = admin()?._id
  const { data: admins = [], isLoading, isError } = useQuery({ queryKey: ['adminAccounts'], queryFn: getAdminAccounts })
  const [form, setForm] = useState({ adminName: '', adminEmail: '', pin: '' })
  const [msg, setMsg] = useState<{ ok: boolean, text: string } | null>(null)
  const fail = (e: any) => setMsg({ ok: false, text: e?.response?.data?.message || 'That didn\'t work. Try again.' })
  const add = useMutation({ mutationFn: () => addAdminAccount(form), onSuccess: () => { setMsg({ ok: true, text: `${form.adminName} can now sign in with ${form.adminEmail} and the PIN you set.` }); setForm({ adminName: '', adminEmail: '', pin: '' }); qc.invalidateQueries({ queryKey: ['adminAccounts'] }) }, onError: fail })
  const remove = useMutation({ mutationFn: removeAdminAccount, onSuccess: r => { setMsg({ ok: true, text: r.message }); qc.invalidateQueries({ queryKey: ['adminAccounts'] }) }, onError: fail })
  return (
    <section className="rounded-lg border p-5 space-y-4">
      <div>
        <h2 className="text-base font-semibold">Admin accounts</h2>
        <p className="text-sm text-muted-foreground">Everyone who can sign in here. Remove any account you don't recognise.</p>
      </div>
      {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : isError ? <p className="text-sm text-red-600">Couldn't load the accounts.</p> : (
        <ul className="divide-y rounded-md border">
          {admins.map(a => (
            <li key={a._id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{a.name}{a._id === me && <span className="ml-2 text-xs text-muted-foreground">(you)</span>}</p>
                <p className="truncate text-muted-foreground">{a.email}</p>
              </div>
              <div className="text-xs text-muted-foreground">Added {when(a.createdAt)}<br />Last sign-in {when(a.lastLoginAt)}</div>
              {a._id !== me && <Button type="button" variant="outline" size="sm" className="text-red-600" disabled={remove.isPending}
                onClick={() => { if (window.confirm(`Remove ${a.name} (${a.email})? They won't be able to sign in to the admin.`)) remove.mutate(a._id) }}>Remove</Button>}
            </li>
          ))}
        </ul>
      )}
      <form className="grid gap-2 sm:grid-cols-[1fr_1fr_10rem_auto]" onSubmit={e => { e.preventDefault(); setMsg(null); add.mutate() }}>
        <Input required placeholder="Full name" value={form.adminName} onChange={e => setForm({ ...form, adminName: e.target.value })} aria-label="Full name" />
        <Input required type="email" placeholder="Email" value={form.adminEmail} onChange={e => setForm({ ...form, adminEmail: e.target.value })} aria-label="Email" />
        <Input required minLength={6} type="password" autoComplete="new-password" placeholder="PIN (6+ characters)" value={form.pin} onChange={e => setForm({ ...form, pin: e.target.value })} aria-label="PIN" />
        <Button type="submit" disabled={add.isPending}>{add.isPending ? 'Adding…' : 'Add admin'}</Button>
      </form>
      {msg && <p role="status" className={`text-sm ${msg.ok ? 'text-[#4d7a00] dark:text-[#a6e22e]' : 'text-red-600 dark:text-red-400'}`}>{msg.text}</p>}
    </section>
  )
}
