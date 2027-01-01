import Elysia from "elysia";
import Admin from "../model";

import { jwtAdmin } from "../../../middleware/jwt";
import { loginAdminModel } from "../setup";
import { unseal, verifyCode } from "../../../lib/totp";
import { normalizeRole } from "../../../lib/adminRoles";

const signedIn = async (admin: any, adminJwt: any) => ({
    message: "Login successful",
    data: {
        admin: { _id: admin._id, name: admin.adminName, role: normalizeRole(admin.adminRole), email: admin.adminEmail },
        auth: { token: await adminJwt.sign({ adminId: admin._id.toString(), adminEmail: admin.adminEmail }) },
    },
});

const failedAttempt = async (admin: any) => {
    admin.loginFails = (admin.loginFails || 0) + 1;
    if (admin.loginFails >= 8) { admin.lockedUntil = new Date(Date.now() + 15 * 60_000); admin.loginFails = 0; }
    await admin.save();
};

const signAdmin = new Elysia()
    .use(loginAdminModel)
    .use(jwtAdmin)
    .post('/signAdmin', async ({ body, set, adminJwt }) => {
        const { adminEmail, pin } = body;

        try{
            const admin = await Admin.findOne({ adminEmail: String(adminEmail).toLowerCase().trim() });
            if (!admin) {
                set.status = 400;
                return 'Invalid credentials';
            }
            if (admin.lockedUntil && admin.lockedUntil > new Date()) {
                set.status = 429;
                return { message: "Too many wrong PINs. Try again in 15 minutes." };
            }
            if (!(await admin.comparePin(pin))) {
                await failedAttempt(admin);
                set.status = 400;
                return 'Invalid credentials';
            }
            // Two-step sign-in: the PIN alone isn't enough. A short-lived ticket carries the
            // admin to the code step.
            if (admin.totpEnabled) {
                const ticket = await adminJwt.sign({ adminId: admin._id.toString(), stage: "two-step", exp: Math.floor(Date.now() / 1000) + 300 } as any);
                return { message: "Enter the code from your authenticator app", needsCode: true, ticket };
            }
            admin.loginFails = 0; admin.lockedUntil = null; admin.lastLoginAt = new Date();
            await admin.save();
            return await signedIn(admin, adminJwt);
        }catch (err) {
            console.log(err)
            set.status = 500
            return {
                message: "Error while validating"
            }
        }
    }, {
        body: 'loginAdminModel'
    })
    .post('/signAdmin/code', async ({ body, set, adminJwt }: any) => {
        const payload: any = body?.ticket ? await adminJwt.verify(body.ticket) : null;
        if (!payload || payload.stage !== "two-step") { set.status = 401; return { message: "Your sign-in timed out. Start again." }; }
        const admin: any = await Admin.findById(payload.adminId).select("+totpSecret");
        if (!admin || !admin.totpEnabled) { set.status = 401; return { message: "Start again" }; }
        if (admin.lockedUntil && admin.lockedUntil > new Date()) { set.status = 429; return { message: "Too many wrong attempts. Try again in 15 minutes." }; }
        if (!verifyCode(unseal(admin.totpSecret), body?.code)) {
            await failedAttempt(admin);
            set.status = 400; return { message: "That code didn't match. Try the newest code in your app." };
        }
        admin.loginFails = 0; admin.lockedUntil = null; admin.lastLoginAt = new Date();
        await admin.save();
        return await signedIn(admin, adminJwt);
    })
    .post('/verify', async ({ set, body, adminJwt }) => {
        const { token } = body as { token?: string };

        if (!token) {
            set.status = 400; // Bad Request
            return { message: "Token is required" };
        }

        try {
            // Verify the token using the secret key
            const decoded = await adminJwt.verify(token);

            if (!decoded) {
                set.status = 401
                return {
                    isValid: false,
                    message: "Invalid or expired token",
                    decoded
                };
            }

            if ((decoded as any).stage === "two-step") { set.status = 401; return { isValid: false, message: "Sign-in not finished" }; }
            const isAdmin = await Admin.findById(decoded.adminId)

            if(!isAdmin){
                set.status = 401; // Unauthorized
                
                return {
                    isValid: false,
                    message: "Admin not found",
                };
            }

            set.status = 200;
            return {
                isValid: true,
                admin: decoded, // Optionally return decoded admin data
            };
        } catch (error) {
            set.status = 401; // Unauthorized
            return {
                isValid: false,
                message: "Invalid or expired token",
            };
        }
    });


export default signAdmin