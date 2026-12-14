import Elysia from "elysia";
import mongoose from "mongoose";
import Admin from "../model";
import { isAdmin_Authenticated } from "../../../middleware/isAdminAuth";

/** Who can sign in to the admin, and removing an account. Mounted under /admin. */
const adminAccounts = new Elysia({ prefix: "/admins" })
    .use(isAdmin_Authenticated)
    .get("/", async () => {
        const admins: any[] = await Admin.find().select("adminName adminEmail adminRole lastLoginAt createdAt").sort({ _id: 1 }).lean();
        return {
            admins: admins.map((a) => ({
                _id: a._id, name: a.adminName, email: a.adminEmail, role: a.adminRole,
                createdAt: a.createdAt || a._id.getTimestamp(), lastLoginAt: a.lastLoginAt || null,
            })),
        };
    })
    .delete("/:id", async ({ params, set, admin }: any) => {
        if (!mongoose.isValidObjectId(params.id)) { set.status = 400; return { message: "Invalid account" }; }
        if (String(admin._id) === params.id) { set.status = 400; return { message: "You can't remove your own account." }; }
        if (await Admin.countDocuments() <= 1) { set.status = 400; return { message: "There must be at least one admin." }; }
        const removed = await Admin.findByIdAndDelete(params.id);
        if (!removed) { set.status = 404; return { message: "Account not found" }; }
        return { message: `${removed.adminName} can no longer sign in to the admin.` };
    });

export default adminAccounts;
