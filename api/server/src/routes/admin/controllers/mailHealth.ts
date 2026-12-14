import Elysia, { t } from "elysia";
import { isAdmin_Authenticated } from "../../../middleware/isAdminAuth";
import { transporter } from "../../../config/nodemail.config";
import { atpEmail } from "../../../middleware/sendMail";

/** Turns a mail error into a plain explanation. Never includes the password. */
function explain(err: any): string {
    const code = String(err?.code || ""), text = String(err?.response || err?.message || "");
    if (code === "EAUTH" || /535|auth/i.test(text)) return "The mail server refused the login. Check MAIL (the full email address) and MAIL_PASS (that mailbox's password) in the server's environment settings.";
    if (code === "ECONNECTION" || code === "ETIMEDOUT" || code === "ESOCKET" || /timeout|ECONNREFUSED|ENOTFOUND/i.test(text)) return "The server couldn't reach the mail server (smtp.hostinger.com, port 465). The host may be blocking outgoing mail; ask the hosting provider to allow port 465.";
    if (/sender|from/i.test(text)) return "The mail server rejected the sender address. MAIL must be a mailbox on your Hostinger email.";
    return text.slice(0, 300) || "Unknown mail error.";
}

/** Lets the admin see whether email works, and send a test, because password resets depend on it. */
const mailHealth = new Elysia({ prefix: "/mail" })   // mounted inside the admin plugin, which adds "/admin"
    .use(isAdmin_Authenticated)
    .get("/status", async () => {
        const opts: any = (transporter as any).options || {};
        const configured = Boolean(process.env.MAIL && process.env.MAIL_PASS);
        const base = { configured, sender: process.env.MAIL || null, host: opts.host || null, port: opts.port || null };
        if (!configured) return { ...base, ok: false, problem: "MAIL and/or MAIL_PASS aren't set in the server's environment settings, so no email can be sent." };
        try {
            await Promise.race([transporter.verify(), new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error("timeout"), { code: "ETIMEDOUT" })), 15000))]);
            return { ...base, ok: true, problem: null };
        } catch (err) {
            return { ...base, ok: false, problem: explain(err) };
        }
    })
    .post("/test", async ({ body, set }) => {
        const to = body.to.trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(to)) { set.status = 400; return { message: "Enter a valid email address." }; }
        try {
            const info: any = await transporter.sendMail({
                from: `"ATP Team" ${process.env.MAIL}`, to, subject: "ATP test email",
                html: atpEmail({ title: "Email is working", content: `<p>This is a test from the ATP admin. If you're reading it, password reset codes and notifications can reach players.</p><p>Sent ${new Date().toLocaleString("en-GB", { timeZone: "Africa/Lagos" })}.</p>` }),
            });
            const rejected = (info?.rejected || []).length;
            if (rejected) { set.status = 502; return { ok: false, message: `The mail server refused to deliver to ${to}.` }; }
            return { ok: true, message: `Sent to ${to}. Check the inbox and the spam folder. If it isn't there in a few minutes, the mailbox may be marking ATP mail as spam.` };
        } catch (err) {
            set.status = 502;
            return { ok: false, message: explain(err) };
        }
    }, { body: t.Object({ to: t.String() }) });

export default mailHealth;
