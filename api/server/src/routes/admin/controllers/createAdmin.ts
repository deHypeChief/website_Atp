import Elysia from "elysia";
import Admin from "../model";
import { createAdminModel } from '../setup'
import { jwtAdmin } from "../../../middleware/jwt";
import { normalizeRole } from "../../../lib/adminRoles";

const createAdmin = new Elysia()
    .use(createAdminModel)
    .use(jwtAdmin)
    // Only a signed-in admin can add another admin. The single exception is a brand-new
    // install with no admins at all, so the first account can be made.
    .post('/createAdmin', async ({ body, set, adminJwt, request: { headers } }) => {
        if (await Admin.estimatedDocumentCount() > 0) {
            const token = headers.get("authorization")?.split(" ")[1];
            const payload: any = token ? await adminJwt.verify(token) : null;
            const caller: any = payload?.adminId && payload.stage !== "two-step" ? await Admin.findById(payload.adminId).select("_id adminRole") : null;
            if (!caller) {
                set.status = 401;
                return { message: "Only a signed-in admin can add another admin." };
            }
            if (normalizeRole(caller.adminRole) !== "owner") {
                set.status = 403;
                return { message: "Only an Owner can add admins." };
            }
        }
        const { adminName, adminEmail, pin } = body

        const existingAdminByEmail = await Admin.findOne({ adminEmail: adminEmail.toLowerCase().trim() });
        if (existingAdminByEmail) {
            set.status = 400;
            return { message: 'Admin with this mail already exists' };
        }
        // The first admin is an Owner; others get the role chosen (Staff unless stated).
        const requested = String((body as any).role || "");
        const role = await Admin.estimatedDocumentCount() === 0 ? "owner" : (["owner", "finance", "staff"].includes(requested) ? requested : "staff");
        const admin = new Admin({ adminName, pin, adminRole: role, adminEmail });
        await admin.save();

        set.status = 201;
        return {
            message: 'Admin registered successfully',
            data: {
                admin: {
                    _id: admin._id,
                    name: admin.adminName,
                    role: admin.adminRole,
                    email: admin.adminEmail,
                },
                auth: {
                    message: 'Sign In to access dashboard',
                },
            },
        };
    }, {
        body: 'createAdminModel'
    })

export default createAdmin