import type { Elysia } from "elysia";
import Admin from "../routes/admin/model";
import AdminActivity from "../routes/admin/activity.model";
import { jwtAdmin } from "./jwt";
import { blockedBy, normalizeRole } from "../lib/adminRoles";
import { mustUseTwoStep, requireTwoStep } from "../routes/admin/policy.model";

/**
 * Every admin request: a valid admin token, an admin that still exists, and a role allowed
 * to make this request (lib/adminRoles.ts). Changes (anything but GET) are written to the
 * activity log after the response.
 */
export const isAdmin_Authenticated = (app: Elysia) =>
  app
    .use(jwtAdmin)
    .derive(async function handler({ adminJwt, set, request }) {
      const token = request.headers.get("authorization")?.split(" ")[1];
      if (!token) {
        set.status = 401
        throw new Error('Unauthorized Admin');
      }
      const payload = await adminJwt.verify(token);
      // The ticket between the PIN and the authenticator code is not a sign-in.
      if (!payload || !payload.adminId || (payload as any).stage === "two-step") {
        set.status = 401
        throw new Error('Invalid admin token');
      }
      const admin = await Admin.findById(payload.adminId).select('-pin');
      if (!admin) {
        set.status = 401
        throw new Error('Admin not found');
      }
      const path = new URL(request.url).pathname;
      // When an Owner has made two-step sign-in required, an Owner or Finance admin without it
      // can only set it up (Settings shows them how) until they have.
      if (!(admin as any).totpEnabled && mustUseTwoStep(normalizeRole(admin.adminRole)) && await requireTwoStep()) {
        const settingUp = (request.method === "GET" && path === "/admin/security") || (request.method === "POST" && /^\/admin\/security\/two-step\/(setup|enable)$/.test(path));
        if (!settingUp) {
          set.status = 403
          throw new Error("Two-step sign-in is required for your role. Set it up under Settings first.");
        }
      }
      const rule = blockedBy(admin.adminRole, request.method, path);
      if (rule) {
        // Refused attempts are logged too: they're the ones worth noticing.
        await AdminActivity.create({ admin: admin._id, adminName: admin.adminName, method: request.method, path, status: 403 }).catch(() => {});
        set.status = 403
        throw new Error(`Your admin role can't ${rule.what}. Ask an owner.`);
      }
      return { admin, adminRole: normalizeRole(admin.adminRole) };
    })
    .onAfterResponse(async ({ request, set, ...ctx }: any) => {
      const admin = ctx.admin;
      if (!admin || request.method === "GET" || request.method === "OPTIONS") return;
      try {
        await AdminActivity.create({ admin: admin._id, adminName: admin.adminName, method: request.method, path: new URL(request.url).pathname, status: Number(set.status) || 200 });
      } catch (error) {
        console.error("Activity log write failed", error);
      }
    })
