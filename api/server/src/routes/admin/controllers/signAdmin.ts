import Elysia from "elysia";
import Admin from "../model";

import { jwtAdmin } from "../../../middleware/jwt";
import { loginAdminModel } from "../setup";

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
                admin.loginFails = (admin.loginFails || 0) + 1;
                if (admin.loginFails >= 8) { admin.lockedUntil = new Date(Date.now() + 15 * 60_000); admin.loginFails = 0; }
                await admin.save();
                set.status = 400;
                return 'Invalid credentials';
            }
            admin.loginFails = 0; admin.lockedUntil = null; admin.lastLoginAt = new Date();
            await admin.save();

            // Sign the JWT token
            const token = await adminJwt.sign({
                adminId: admin._id.toString(),
                adminEmail: admin.adminEmail,
            });

            return {
                message: 'Login successful',
                data: {
                    admin: {
                        _id: admin._id,
                        name: admin.adminName,
                        role: admin.adminRole,
                        email: admin.adminEmail,
                    },
                    auth: {
                        token: token,
                    },
                },
            };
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
    .post('/verify', async ({ set, body, adminJwt }) => {
        const { token } = body;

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