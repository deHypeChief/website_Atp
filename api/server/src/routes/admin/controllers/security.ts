import Elysia from "elysia";
import Admin from "../model";
import AdminActivity from "../activity.model";
import { isAdmin_Authenticated } from "../../../middleware/isAdminAuth";
import SecurityPolicy, { forgetPolicy, mustUseTwoStep, requireTwoStep } from "../policy.model";
import { normalizeRole } from "../../../lib/adminRoles";
import { newSecret, otpauthUrl, seal, unseal, verifyCode } from "../../../lib/totp";

/**
 * Your own sign-in security (two-step with an authenticator app) and the activity log.
 * Mounted under /admin.
 */
const security = new Elysia()
    .use(isAdmin_Authenticated)
    .get("/security", async ({ admin, adminRole }: any) => {
        const required = await requireTwoStep();
        return { twoStep: !!admin.totpEnabled, role: adminRole, requireTwoStep: required, mustSetUpTwoStep: required && mustUseTwoStep(adminRole) && !admin.totpEnabled };
    })
    // Owner only (lib/adminRoles.ts). The owner turning it on must already use two-step themselves.
    .put("/security/policy", async ({ admin, body, set }: any) => {
        const on = Boolean(body?.requireTwoStep);
        if (on && !admin.totpEnabled) { set.status = 400; return { message: "Turn on two-step sign-in for yourself first." }; }
        await SecurityPolicy.updateOne({ key: "primary" }, { $set: { requireTwoStep: on, updatedBy: admin.adminName || admin.adminEmail } }, { upsert: true });
        forgetPolicy();
        return { message: on ? "Two-step sign-in is now required for Owner and Finance admins." : "Two-step sign-in is now optional.", requireTwoStep: on };
    })
    .post("/security/two-step/setup", async ({ admin }: any) => {
        const secret = newSecret();
        await Admin.updateOne({ _id: admin._id }, { $set: { totpPending: seal(secret) } });
        return { secret, otpauthUrl: otpauthUrl(secret, admin.adminEmail) };
    })
    .post("/security/two-step/enable", async ({ admin, body, set }: any) => {
        const doc: any = await Admin.findById(admin._id).select("+totpPending");
        if (!doc?.totpPending) { set.status = 400; return { message: "Start the set-up again" }; }
        const secret = unseal(doc.totpPending);
        if (!verifyCode(secret, body?.code)) { set.status = 400; return { message: "That code didn't match. Check the time on your phone and try the newest code." }; }
        doc.totpSecret = seal(secret); doc.totpPending = ""; doc.totpEnabled = true;
        await doc.save();
        return { message: "Two-step sign-in is on. You'll need a code from your app each time you sign in." };
    })
    .post("/security/two-step/disable", async ({ admin, body, set }: any) => {
        if (mustUseTwoStep(normalizeRole(admin.adminRole)) && await requireTwoStep()) { set.status = 400; return { message: "Two-step sign-in is required for your role, so it can't be turned off." }; }
        const doc: any = await Admin.findById(admin._id).select("+totpSecret");
        if (!doc?.totpEnabled) return { message: "Two-step sign-in is already off" };
        if (!verifyCode(unseal(doc.totpSecret), body?.code)) { set.status = 400; return { message: "That code didn't match" }; }
        doc.totpEnabled = false; doc.totpSecret = "";
        await doc.save();
        return { message: "Two-step sign-in is off." };
    })
    .get("/activity", async ({ query }: any) => {
        const limit = Math.min(500, Math.max(1, Number(query?.limit) || 200));
        return { activity: await AdminActivity.find().sort({ at: -1 }).limit(limit).lean() };
    });

export default security;
