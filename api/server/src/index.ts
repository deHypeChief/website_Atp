import mongoose from "mongoose";
import { Elysia } from "elysia";
import pc from "picocolors";
import { connectDb } from "./config/db.config";
import admin from "./routes/admin/plugin";
import swagger from "@elysiajs/swagger";
import cors from "@elysiajs/cors";
import { allowedOrigins } from "./config/origin.config";
import user from "./routes/user/plugin";
import tour from "./routes/tournament/plugin";
import match from "./routes/match/plugin";
import coach from "./routes/coach/plugin";
import notify from "./routes/notifications/plugin";
import { membershipJob, classReminderJob, storeHoldJob, vendorActivityJob, vendorDeadlineJob, coachFeeJob } from "./middleware/cronJob";
import coachApply from "./routes/coachApply/plugin";
import cron from "./routes/jobs/plugin";
import leader from "./routes/leaderboards/plugin";
import webhook from "./routes/webhook.";
import CoachAssignmentPlugin from "./routes/coachAssigments/plugin";
import subscriptionsPlugin from "./routes/subscriptions/plugin";
import transPlugin from "./routes/transactions/plugin";
import cMatchPlugins from "./routes/customMatch/plugins";
import newsPlugin from "./routes/news/plugin";
import siteContentPlugin from "./routes/siteContent/plugin";
import storePlugin from "./routes/store/plugin";
import storeAccountPlugin from "./routes/store/account";
import uploadsPlugin from "./routes/uploads/plugin";
import vendorPlugin from "./routes/vendor/plugin";
import vendorAdminPlugin from "./routes/vendor/admin";
import engagementPlugin from "./routes/engagement/plugin";
import communityPlugin from "./routes/community/plugin";
import matchCentrePlugin from "./routes/matchCentre/plugin";
import drawPlugin from "./routes/draw/plugin";
import honoursPlugin from "./routes/honours/plugin";
import vaultPlugin from "./routes/vault/plugin";
import tutorialsPlugin from "./routes/tutorials/plugin";
import perksPlugin from "./routes/perks/plugin";
import coachPortalPlugin from "./routes/coachPortal/plugin";


import { checkRequest } from "./lib/rateLimit";
import { checkEnvironment } from "./lib/env";

// Refuse to start without the settings the API can't run safely without.
checkEnvironment();
// Connect to the database
connectDb();
export const app = new Elysia();

// Every response: security headers, no caching of personal data, and request limits.
app.onRequest(({ request, set, server }: any) => {
  set.headers["x-content-type-options"] = "nosniff";
  set.headers["x-frame-options"] = "DENY";
  set.headers["referrer-policy"] = "no-referrer";
  set.headers["strict-transport-security"] = "max-age=31536000; includeSubDomains";
  set.headers["cache-control"] = "no-store";
  const limited = checkRequest(request, server);
  if (limited) {
    set.status = 429;
    set.headers["retry-after"] = String(limited.retryAfter);
    return { message: limited.rule.message || "Too many requests. Try again later." };
  }
});

// One answer for unexpected errors: the detail goes to the server log, never to the browser.
app.onError({ as: "global" }, ({ code, error, set }: any) => {
  if (code === "NOT_FOUND") { set.status = 404; return { message: "Not found" }; }
  if (code === "VALIDATION") { set.status = 400; return { message: validationMessage(error) }; }
  if (code === "PARSE") { set.status = 400; return { message: "The request couldn't be read." }; }
  const status = Number(set.status);
  // Errors thrown on purpose by the sign-in checks carry their own status and a plain message.
  if (status >= 400 && status < 500) return { message: String(error?.message || "Request refused") };
  console.error("Unhandled error:", error);
  set.status = 500;
  return { message: "Something went wrong on our side. Please try again." };
});

/** The first readable message from a validation error, without echoing what was sent. */
function validationMessage(error: any): string {
  try {
    const first = error?.all?.[0] || error?.validator?.Errors?.(error?.value)?.First?.();
    const custom = first?.schema?.error;
    if (typeof custom === "string") return custom;
    if (custom?.message) return custom.message;
  } catch { /* fall through */ }
  return "Some details are missing or not valid. Check the form and try again.";
}

// Apply middlewares 
// The API reference is for development only: in production it would hand anyone a map of every route.
if (process.env.NODE_ENV !== "production" || process.env.ENABLE_API_DOCS === "true") {
  app.use(swagger({ path: "/docs" }));
}

app
  .use(cors({ origin: allowedOrigins }))
  .use(membershipJob)
  .use(classReminderJob)
  .use(storeHoldJob)
  .use(vendorActivityJob)
  .use(vendorDeadlineJob)
  .use(coachFeeJob)
  .use(cron)
  .use(admin)
  .use(user)
  .use(tour)
  .use(match)
  .use(coach)
  .use(notify)
  .use(leader)
  .use(webhook)
  .use(CoachAssignmentPlugin)
  .use(subscriptionsPlugin)
  .use(transPlugin)
  .use(cMatchPlugins)
  .use(newsPlugin)
  .use(siteContentPlugin)
  .use(storePlugin)
  .use(storeAccountPlugin)
  .use(uploadsPlugin)
  .use(vendorPlugin)
  .use(vendorAdminPlugin)
  .use(engagementPlugin)
  .use(communityPlugin)
  .use(matchCentrePlugin)
  .use(drawPlugin)
  .use(honoursPlugin)
  .use(vaultPlugin)
  .use(tutorialsPlugin)
  .use(perksPlugin)
  .use(coachPortalPlugin)
  .use(coachApply)
  .get("/", () => "Server is Up and running 🦊")
  // For an uptime monitor: 200 while the server and database are up, 503 when the database isn't.
  .get("/health", ({ set }) => { const db = mongoose.connection.readyState === 1; if (!db) set.status = 503; return { ok: db, db: db ? "up" : "down", at: new Date().toISOString() }; })
  .listen(Bun.env.PORT || 3002);

console.log(
  `🦊 Elysia is running at ` +
  pc.yellow(`${app.server?.hostname}:${app.server?.port}`)
);




