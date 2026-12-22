import type { Elysia } from "elysia";
import { jwtUser } from "./jwt";
import User, { PRIVATE_USER_FIELDS } from "../routes/user/model";

export const isUser_Authenticated = (app: Elysia) =>
    app
        .use(jwtUser)
        .derive(async function handler({ userJwt, set, request: { headers } }) {
            const authorization = headers.get("authorization");
            const token = authorization?.split(" ")[1];
            if (!token) {
                set.status = 401;
                throw new Error('Unauthorized User');
            }

            // Type the payload as UserJWTPayload
            const payload = await userJwt.verify(token);
            if (!payload || !payload.userId) {
                set.status = 401;
                throw new Error('Invalid user token');
            }

            const { userId } = payload;
            const record: any = await User.findById(userId).select('+tokenVersion');
            // A password change, reset or "sign out everywhere" raises tokenVersion; older tokens stop here.
            if (!record || (record.tokenVersion || 0) !== (Number((payload as any).v) || 0)) {
                set.status = 401;
                throw new Error('Please sign in again');
            }
            const user = await User.findById(userId).select(PRIVATE_USER_FIELDS);
            if (!user) {
                set.status = 401;
                throw new Error('User not found');
            }

            return {
                user,
            };
        })
