import Elysia from "elysia";
import mongoose from "mongoose";
import Admin from "../model";
import { isAdmin_Authenticated } from "../../../middleware/isAdminAuth";
import { normalizeRole } from "../../../lib/adminRoles";

const owners = async () => (await Admin.find().select("adminRole").lean()).filter((a: any) => normalizeRole(a.adminRole) === "owner").length;

/**
 * Who can sign in to the admin, their roles, and removing an account. Mounted under
 * /admin. Changes here are Owner-only (lib/adminRoles.ts), and at least one Owner remains.
 */
const adminAccounts = new Elysia({ prefix: "/admins" })
    .use(isAdmin_Authenticated)
    .get("/", async () => {
        const admins: any[] = await Admin.find().select("adminName adminEmail adminRole lastLoginAt createdAt totpEnabled").sort({ _id: 1 }).lean();
        return {
            admins: admins.map((a) => ({
                _id: a._id, name: a.adminName, email: a.adminEmail, role: normalizeRole(a.adminRole), twoStep: !!a.totpEnabled,
                createdAt: a.createdAt || a._id.getTimestamp(), lastLoginAt: a.lastLoginAt || null,
            })),
        };
    })
    .put("/:id/role", async ({ params, body, set, admin }: any) => {
        const role = String(body?.role);
        if (!["owner", "finance", "staff"].includes(role)) { set.status = 400; return { message: "Choose Owner, Finance or Staff" }; }
        if (!mongoose.isValidObjectId(params.id)) { set.status = 400; return { message: "Invalid account" }; }
        const target: any = await Admin.findById(params.id);
        if (!target) { set.status = 404; return { message: "Account not found" }; }
        if (normalizeRole(target.adminRole) === "owner" && role !== "owner" && await owners() <= 1) { set.status = 400; return { message: "There must be at least one Owner." }; }
        target.adminRole = role;
        await target.save();
        return { message: `${target.adminName} is now ${role === "owner" ? "an Owner" : role === "finance" ? "Finance" : "Staff"}.` };
    })
    // For an admin who has lost their phone: they sign in with their PIN and set it up again.
    .delete("/:id/two-step", async ({ params, set }: any) => {
        if (!mongoose.isValidObjectId(params.id)) { set.status = 400; return { message: "Invalid account" }; }
        const target: any = await Admin.findByIdAndUpdate(params.id, { $set: { totpEnabled: false, totpSecret: "", totpPending: "" } });
        if (!target) { set.status = 404; return { message: "Account not found" }; }
        return { message: `Two-step sign-in turned off for ${target.adminName}. They should set it up again.` };
    })
    .delete("/:id", async ({ params, set, admin }: any) => {
        if (!mongoose.isValidObjectId(params.id)) { set.status = 400; return { message: "Invalid account" }; }
        if (String(admin._id) === params.id) { set.status = 400; return { message: "You can't remove your own account." }; }
        const target: any = await Admin.findById(params.id).select("adminRole");
        if (!target) { set.status = 404; return { message: "Account not found" }; }
        if (normalizeRole(target.adminRole) === "owner" && await owners() <= 1) { set.status = 400; return { message: "There must be at least one Owner." }; }
        const removed = await Admin.findByIdAndDelete(params.id);
        return { message: `${removed!.adminName} can no longer sign in to the admin.` };
    });

export default adminAccounts;
