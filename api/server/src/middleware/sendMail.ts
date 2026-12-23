import Elysia from "elysia";
import { transporter } from "../config/nodemail.config";

import { atpLayout, shopLayout } from "../lib/emailLayout";
export { esc } from "../lib/escape";
export { emailButton, emailCode, emailNote, emailPanel, orderSummary } from "../lib/emailLayout";

/** The sender line: a display name and the address in angle brackets, as mail servers expect. */
export const mailFrom = (name = "ATP Team") => ({ name, address: String(process.env.MAIL || "") });

/** An email in the main ATP look: accounts, coaching, tournaments, payments, the team. */
export function atpEmail(payload: { title: string; content: string; preheader?: string }): string {
    return atpLayout(payload);
}

/** An email in the ATP ROYALE shop look: orders and vendors. */
export function shopEmail(payload: { title: string; content: string; preheader?: string }): string {
    return shopLayout(payload);
}

/**
 * Sends one ATP email outside a request handler.
 *
 * Background work — a fixture notice, a reminder — has no Elysia context to derive
 * `mailConfig` from, and must never fail the action that triggered it, so a transport
 * error is logged and swallowed.
 */
export async function sendAtpMail(to: string, subject: string, html: string, from = "ATP Team") {
    if (!to) return false;
    try {
        await transporter.sendMail({ from: mailFrom(from), to, subject, html });
        return true;
    } catch (error) {
        console.error("Error sending email:", error);
        return false;
    }
}

export const sendMail = (app: Elysia) =>
  app
    .derive(async function handler() {
      // Fire and forget: a mail problem is logged, never turned into the request's answer.
      function mailConfig(to: string, subject: string, html: string) {
        if (!to) return;
        transporter.sendMail({ from: mailFrom(), to, subject, html }).catch((error: unknown) => console.error("Error sending email:", error));
      }

      return {
        mailConfig,
        generateAtpEmail: atpEmail,
      }
    })
