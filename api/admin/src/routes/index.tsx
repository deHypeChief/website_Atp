import { useState } from 'react'
import { createFileRoute, redirect } from '@tanstack/react-router'
import '../assets/style/routes/index.css'

import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { Button } from '@/components/ui/button'
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { Header3, Paragraph } from '@/components/typography'
import { Fingerprint } from 'lucide-react'
import { useMutation } from '@tanstack/react-query'
import { useAuth } from '@/hooks/use-auth'
import { useNavigate } from '@tanstack/react-router'

export const Route = createFileRoute('/')({
     beforeLoad: async ({ context }) => {
        const { isAuthenticated } = context.authentication;
        const auth = await isAuthenticated()
        if (auth) {
            throw redirect({ to: '/today' });
        }
    },
    component: () => <Login />,
})

const formSchema = z.object({
    adminEmail: z.string().min(2, {
        message: 'Enter your admin email',
    }),
    pin: z.string().min(6, {
        message: 'Your PIN has at least 6 characters',
    }),
})

function Login() {
    const { adminLogin, adminLoginCode } = useAuth()
    const navigate = useNavigate()
    // Set when the PIN was right but two-step sign-in needs the authenticator code.
    const [ticket, setTicket] = useState('')
    const [code, setCode] = useState('')

    const { mutateAsync: signAdminMutation, isPending } = useMutation({
        mutationFn: adminLogin,
        onSuccess: (result: any) => {
            if (result?.needsCode) { setTicket(result.ticket); return }
            if (result?.signedIn) navigate({ to: "/today" })
        },
    })
    const codeStep = useMutation({
        mutationFn: adminLoginCode,
        onSuccess: (result: any) => {
            if (result?.signedIn) navigate({ to: "/today" })
            else if (result?.expired) { setTicket(''); setCode('') }
        },
    })

    const form = useForm<z.infer<typeof formSchema>>({
        resolver: zodResolver(formSchema),
        defaultValues: {
            adminEmail: '',
            pin: '',
        },
    })
    async function onSubmit(values: z.infer<typeof formSchema>) {
        await signAdminMutation({ adminEmail: values.adminEmail, pin: values.pin })
    }



    return (
        <section className="auth">
            <div className="authWrap">
                <div className="authIcon">
                    <Fingerprint size={40} />
                </div>
                <div className="authInfo">
                    <Header3>Welcome Back</Header3>
                    <Paragraph>Let's login into your account.</Paragraph>
                </div>
                <div className="authForm">
                    {ticket ? <form onSubmit={e => { e.preventDefault(); codeStep.mutate({ ticket, code }) }} className="space-y-4">
                        <label className="grid gap-2 text-sm">Code from your authenticator app
                            <Input autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="123456" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} />
                        </label>
                        <p className="text-xs text-muted-foreground">Open Google Authenticator, Microsoft Authenticator or Authy and enter the 6-digit code for ATP Admin. Lost your phone? Ask an owner to turn off two-step sign-in for you.</p>
                        <div className="formAction flex gap-2">
                            <Button type="submit" disabled={codeStep.isPending || code.length !== 6}>{codeStep.isPending ? "Checking…" : "Sign in"}</Button>
                            <Button type="button" variant="ghost" onClick={() => { setTicket(''); setCode('') }}>Back</Button>
                        </div>
                    </form> :
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)}>
                            <FormField
                                control={form.control}
                                name="adminEmail"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Admin Email</FormLabel>
                                        <FormControl>
                                            <Input placeholder="Enter your email address" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="pin"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>AdminPin</FormLabel>
                                        <FormControl>
                                            <PasswordInput placeholder="Enter your pin" autoComplete="current-password" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <div className="formAction">
                                <Button type="submit" disabled={isPending}>
                                    {
                                        isPending? "Signing Admin..." : "Login"
                                    }
                                </Button>
                            </div>
                        </form>
                    </Form>}
                </div>
            </div>
        </section>
    )
}


// add pre text => HELP
// report a problem => admin 
// sponsip

// mempership page   2kids, 



// coach bind star assigment(random)