import Elysia, { t } from "elysia";
import { createRemoteJWKSet, jwtVerify } from "jose";
import User from "../model";
import { findUserByEmail } from "../findByEmail";
import { jwtUser } from "../../../middleware/jwt";

/**
 * Sign in with Google, using Google Identity Services: the browser shows Google's button and
 * gets a signed ID token from Google; this checks the token's signature and audience with
 * Google's public keys, then signs the player in, or creates their account on first use.
 * Only GOOGLE_CLIENT_ID is needed (no client secret, no redirect address).
 */
const CLIENT_ID = Bun.env.GOOGLE_CLIENT_ID || "";
const GOOGLE_KEYS = createRemoteJWKSet(new URL(Bun.env.GOOGLE_JWKS_URL || "https://www.googleapis.com/oauth2/v3/certs"));

async function freeUsername(email: string) {
    const base = (email.split("@")[0] || "player").toLowerCase().replace(/[^a-z0-9._-]/g, "").slice(0, 24) || "player";
    for (let i = 0; i < 20; i++) {
        const name = i ? `${base}${Math.floor(1000 + Math.random() * 9000)}` : base;
        if (!(await User.exists({ username: name }))) return name;
    }
    return `${base}${Date.now()}`;
}

const socialAuth = new Elysia({ prefix: "/social" })
    .use(jwtUser)
    // Which sign-in buttons to show.
    .get("/config", () => ({ google: CLIENT_ID || null }))
    .post("/google", async ({ body, set, userJwt }) => {
        if (!CLIENT_ID) { set.status = 503; return { message: "Google sign-in isn't switched on yet." }; }
        let claims: any;
        try {
            ({ payload: claims } = await jwtVerify(body.credential, GOOGLE_KEYS, { issuer: ["accounts.google.com", "https://accounts.google.com"], audience: CLIENT_ID }));
        } catch {
            set.status = 401; return { message: "Google couldn't confirm your sign-in. Try again." };
        }
        const email = String(claims.email || "").toLowerCase();
        if (!email || claims.email_verified !== true) { set.status = 401; return { message: "Your Google account's email isn't verified." }; }

        let user: any = await findUserByEmail(email);
        if (!user) {
            user = await User.create({ username: await freeUsername(email), email, fullName: String(claims.name || "").trim(), picture: String(claims.picture || ""), socialAuth: true, socialType: "google" });
        } else {
            const update: any = { socialAuth: true };
            if (!user.socialType) update.socialType = "google";
            if (!user.picture && claims.picture) update.picture = String(claims.picture);
            if (!user.fullName && claims.name) update.fullName = String(claims.name);
            await User.updateOne({ _id: user._id }, { $set: update });
        }
        const token = await userJwt.sign({ userId: String(user._id), email: user.email });
        const safe = await User.findById(user._id).select("-password -socialToken -loginFails -lockedUntil");
        return { message: "Login successful", data: { user: safe, auth: { message: "Auth token generated", token } } };
    }, { body: t.Object({ credential: t.String({ minLength: 20, maxLength: 4096 }) }) });

export default socialAuth;
