import Elysia from "elysia";
import Admin from "../model";
import AdminActivity from "../activity.model";
import { isAdmin_Authenticated } from "../../../middleware/isAdminAuth";
import { newSecret, otpauthUrl, seal, unseal, verifyCode } from "../../../lib/totp";

/**
 * Your own sign-in security (two-step with an authenticator app) and the activity log.
 * Mounted under /admin.
 */
const security = new Elysia()
    .use(isAdmin_Authenticated)
    .get("/security", async ({ admin, adminRole }: any) => ({ twoStep: !!admin.totpEnabled, role: adminRole }))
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
