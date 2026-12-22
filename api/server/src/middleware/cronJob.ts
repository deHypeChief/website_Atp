import { cron, Patterns } from "@elysiajs/cron";
import Elysia from "elysia";
import { atpEmail, sendAtpMail } from "./sendMail";
import { runSubscriptionExpiry } from "../routes/jobs/expiry";
import { sendClassReminders } from "../routes/coachPortal/reminders";
import { checkCoachRegistrations } from "../routes/coachApply/service";
import { onceAcrossServers } from "../lib/jobLock";
import { chargeSavedCard } from "../lib/paystackApi";

// Every hour: remind players a week, 3 days and a day before a plan ends; end plans whose
// time is up, and tell the players.
// Runs inside the server (it used to call a URL that didn't exist, so nothing ever expired).
// Members who chose auto-renew are charged on the card saved from their last membership payment.
export const membershipJob = new Elysia({ name: "cron_Membership" })
    .use(
        cron({
            name: "membershipCleanup",
            pattern: Patterns.EVERY_HOUR,
            async run() {
                try {
                    const r: any = await onceAcrossServers("membershipCleanup", () => runSubscriptionExpiry({ mail: sendAtpMail, atpEmail, charge: chargeSavedCard }));
                    if (!r) return;
                    if (r.membershipsEnded || r.trainingEnded || r.renewed || r.failed) console.log("Plan expiry:", JSON.stringify(r));
                } catch (err) {
                    console.error("Plan expiry check failed:", err);
                }
            },
        })
    );

// Every hour: remind players of a class in the next 24 hours, once per class.
export const classReminderJob = new Elysia({ name: "cron_ClassReminders" })
    .use(
        cron({
            name: "classReminders",
            pattern: Patterns.EVERY_HOUR,
            async run() {
                try {
                    const n = await onceAcrossServers("classReminders", () => sendClassReminders());
                    if (n) console.log(`Class reminders sent for ${n} class(es)`);
                } catch (err) {
                    console.error("Class reminders failed:", err);
                }
            },
        })
    );

// Every 5 minutes: unpaid store orders whose stock hold has run out are checked with
// Paystack (a missed notification still gets honoured), then expired and their stock returned.
export const storeHoldJob = new Elysia({ name: "cron_StoreHolds" })
    .use(
        cron({
            name: "storeHolds",
            pattern: "*/5 * * * *",
            async run() {
                try {
                    const { expireUnpaidOrders } = await import("../routes/store/service");
                    const r = await onceAcrossServers("storeHolds", () => expireUnpaidOrders());
                    if (!r) return;
                    if (r.confirmed || r.expired || r.closed) console.log("Store holds:", JSON.stringify(r));
                } catch (err) {
                    console.error("Store hold check failed:", err);
                }
            },
        })
    );

// Once a day (about 9am in Lagos): warn, then pause, vendors who have stopped trading.
export const vendorActivityJob = new Elysia({ name: "cron_VendorActivity" })
    .use(
        cron({
            name: "vendorActivity",
            pattern: "0 8 * * *",
            async run() {
                try {
                    const { checkInactiveVendors } = await import("../routes/vendor/service");
                    const r = await onceAcrossServers("vendorActivity", () => checkInactiveVendors());
                    if (!r) return;
                    if (r.warned || r.paused) console.log("Vendor activity:", JSON.stringify(r));
                } catch (err) {
                    console.error("Vendor activity check failed:", err);
                }
            },
        })
    );

// Every hour: vendors who haven't confirmed a paid order in 24 hours (refund), or are late bringing it to ATP.
export const vendorDeadlineJob = new Elysia({ name: "cron_VendorDeadlines" })
    .use(
        cron({
            name: "vendorDeadlines",
            pattern: "20 * * * *",
            async run() {
                try {
                    const { runVendorDeadlines } = await import("../routes/store/service");
                    const r = await onceAcrossServers("vendorDeadlines", () => runVendorDeadlines());
                    if (!r) return;
                    if (r.refunded || r.reminded || r.late) console.log("Vendor deadlines:", JSON.stringify(r));
                } catch (err) {
                    console.error("Vendor deadline check failed:", err);
                }
            },
        })
    );

// Every day at 9:10: remind independent coaches before their yearly fee is due; hide a coach
// from the website once it is more than a week overdue (they renew from the portal).
export const coachFeeJob = new Elysia({ name: "cron_CoachFee" })
    .use(
        cron({
            name: "coachFee",
            pattern: "10 9 * * *",
            async run() {
                try {
                    const r = await onceAcrossServers("coachFees", () => checkCoachRegistrations());
                    if (!r) return;
                    if (r.reminded || r.hidden) console.log("Coach fees:", JSON.stringify(r));
                } catch (err) {
                    console.error("Coach fee check failed:", err);
                }
            },
        })
    );
