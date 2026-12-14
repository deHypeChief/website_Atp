import Header from '@/components/blocks/header/header'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/hooks/use-auth'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Input } from '@/components/ui/input'
import { getMailStatus, sendTestMail } from '@/apis/endpoints'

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
