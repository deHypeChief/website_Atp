import Elysia, { t } from "elysia";
import { createRemoteJWKSet, jwtVerify } from "jose";
import User from "../model";
import { findUserByEmail } from "../findByEmail";
import { jwtUser } from "../../../middleware/jwt";

/**
 * Sign in with Google, using Google Identity Services. The browser gets either a signed ID token
 * (checked against Google's public keys) or an access token (checked with Google), then the
 * player is signed in, or their account is created on first use.
 * Only GOOGLE_CLIENT_ID is needed (no client secret, no redirect address).
 */
const CLIENT_ID = Bun.env.GOOGLE_CLIENT_ID || "";
const GOOGLE_KEYS = createRemoteJWKSet(new URL(Bun.env.GOOGLE_JWKS_URL || "https://www.googleapis.com/oauth2/v3/certs"));
const TOKENINFO = Bun.env.GOOGLE_TOKENINFO_URL || "https://oauth2.googleapis.com/tokeninfo";
const USERINFO = Bun.env.GOOGLE_USERINFO_URL || "https://openidconnect.googleapis.com/v1/userinfo";

/**
 * The site's own "Continue with Google" button gets an access token from Google. Google is asked
 * who the token was issued to (it must be ATP's client, so a token from another app is refused)
 * and whose account it is.
 */
async function claimsFromAccessToken(token: string) {
    const info: any = await fetch(`${TOKENINFO}?access_token=${encodeURIComponent(token)}`, { signal: AbortSignal.timeout(10_000) }).then(r => r.ok ? r.json() : null).catch(() => null);
    if (!info || (info.aud !== CLIENT_ID && info.azp !== CLIENT_ID)) return null;
    const profile: any = await fetch(USERINFO, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10_000) }).then(r => r.ok ? r.json() : null).catch(() => null);
    if (!profile?.email || String(profile.email).toLowerCase() !== String(info.email || "").toLowerCase()) return null;
    return { email: profile.email, email_verified: profile.email_verified === true || profile.email_verified === "true", name: profile.name, picture: profile.picture };
}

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
        let claims: any = null;
        if (body.accessToken) claims = await claimsFromAccessToken(body.accessToken);
        else if (body.credential) {
            try { ({ payload: claims } = await jwtVerify(body.credential, GOOGLE_KEYS, { issuer: ["accounts.google.com", "https://accounts.google.com"], audience: CLIENT_ID })); } catch { claims = null; }
        }
        if (!claims) { set.status = 401; return { message: "Google couldn't confirm your sign-in. Try again." }; }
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
    }, { body: t.Object({ credential: t.Optional(t.String({ minLength: 20, maxLength: 4096 })), accessToken: t.Optional(t.String({ minLength: 20, maxLength: 4096 })) }) });

export default socialAuth;
