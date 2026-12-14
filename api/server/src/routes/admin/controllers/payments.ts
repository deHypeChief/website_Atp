import Elysia from "elysia";
import { isAdmin_Authenticated } from "../../../middleware/isAdminAuth";
import { Subscription } from "../../subscriptions/model";
import Match from "../../match/model";
import StoreOrder from "../../store/order.model";
import { parseNaira, referenceStream } from "./analytics";

type Kind = "membership" | "training" | "renewal" | "tournament" | "store";
type Row = {
    id: string, date: string | Date, kind: Kind, description: string, amount: number,
    status: "paid" | "failed" | "pending", reference: string,
    player: { _id: string, name: string, email: string } | null, note?: string,
};

/**
 * Money section: one list of every payment.
 * - Memberships, training, renewals and webhook-recorded tournament entries come from each
 *   player's payment history (the payments Paystack confirmed), one row per reference.
 * - Tournament entries with no payment-history row (the browser confirmed it first, or an
 *   admin added it) come from the registration, at the tournament's listed fee.
 * - Store orders that were paid.
 * Mounted under /admin.
 */
const payments = new Elysia()
    .use(isAdmin_Authenticated)
    .get("/payments", async () => {
        const [subs, regs, orders]: any[] = await Promise.all([
            Subscription.find({ "paymentHistory.0": { $exists: true } }, { user: 1, paymentHistory: 1 }).populate("user", "fullName username email").lean(),
            Match.find({}, { user: 1, tournament: 1, flutterPaymentId: 1, manualNote: 1 }).populate("user", "fullName username email").populate("tournament", "name price").lean(),
            StoreOrder.find({ paymentStatus: "Paid" }, { orderNumber: 1, user: 1, total: 1, memberDiscount: 1, paidAt: 1, createdAt: 1, paymentReference: 1, items: 1 }).populate("user", "fullName username email").lean(),
        ]);
        const who = (u: any) => u ? { _id: String(u._id), name: u.fullName || u.username || "Player", email: u.email || "" } : null;
        const rows: Row[] = [];
        const seen = new Set<string>();
        for (const s of subs) for (const p of s.paymentHistory || []) {
            const ref = p.transactionRef || `${s._id}-${p.date}-${p.amount}`;
            if (seen.has(ref)) continue;
            const stream = p.type === "ticket" ? "tournament" : referenceStream(p.transactionRef);
            if (stream === "store") continue;   // store orders are listed from the orders themselves
            seen.add(ref);
            const kind: Kind = stream === "renewal" && p.type === "membership" ? "renewal" : stream as Kind;
            rows.push({
                id: ref, date: p.date, kind, amount: Number(p.amount) || 0, status: p.status || "paid", reference: p.transactionRef || "", player: who(s.user),
                description: kind === "tournament" ? "Tournament entry" : kind === "renewal" ? "Membership auto-renewal" : kind === "training" ? "Training plan" : "Membership",
            });
        }
        for (const r of regs) {
            if (!r.flutterPaymentId || seen.has(r.flutterPaymentId)) {
                // Recorded above from the payment history: add the tournament's name to that row.
                const row = rows.find(x => x.reference && x.reference === r.flutterPaymentId);
                if (row && r.tournament?.name) row.description = `Entry: ${r.tournament.name}`;
                continue;
            }
            seen.add(r.flutterPaymentId);
            rows.push({
                id: r.flutterPaymentId, date: r._id.getTimestamp(), kind: "tournament", status: "paid", reference: r.manualNote ? "" : r.flutterPaymentId,
                amount: parseNaira(r.tournament?.price), description: `Entry: ${r.tournament?.name || "Deleted tournament"}`, player: who(r.user),
                note: r.manualNote ? `Added by admin: ${r.manualNote}` : "Amount is the listed fee",
            });
        }
        for (const o of orders) {
            rows.push({
                id: o.paymentReference, date: o.paidAt || o.createdAt, kind: "store", status: "paid", reference: o.paymentReference, amount: Number(o.total) || 0, player: who(o.user),
                description: `Order ${o.orderNumber} · ${(o.items || []).reduce((n: number, i: any) => n + (i.quantity || 1), 0)} item(s)`,
                note: o.memberDiscount ? `Premium price, ${o.memberDiscount}% off` : undefined,
            });
        }
        rows.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        return { payments: rows };
    });

export default payments;
