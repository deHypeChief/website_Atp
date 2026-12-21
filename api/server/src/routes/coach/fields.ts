/**
 * The coach profile, as the admin edits it and as the website may show it.
 */
export const PLAN_TIERS = ["kids", "regular", "standard", "premium"];
// Fields only the admin sees: the website never receives a coach's email or phone number.
export const PRIVATE_FIELDS = "-email -phone -comment.userID -portalAccess -tokenVersion -lastLoginAt -passwordSetAt -loginFails -lockedUntil -registration";
/** What a player sees of their own coach: as public, plus who wrote each review (by name). */
export const PLAYER_VIEW_FIELDS = "-email -phone -portalAccess -tokenVersion -lastLoginAt -passwordSetAt -loginFails -lockedUntil -registration";

const text = (value: unknown, max: number) => String(value ?? "").trim().slice(0, max);
const list = (value: unknown, maxItems = 20, maxLen = 80) =>
    [...new Set((Array.isArray(value) ? value : [])
        .map(item => text(item, maxLen))
        .filter(Boolean))].slice(0, maxItems);

/**
 * Reads the admin form into schema fields, or says what's wrong.
 * With `partial`, fields left out keep their saved values.
 */
export function readCoachBody(body: any, { partial = false } = {}): { fields: Record<string, unknown> } | { error: string } {
    const has = (key: string) => body && Object.prototype.hasOwnProperty.call(body, key);
    const fields: Record<string, unknown> = {};

    if (!partial || has("coachName")) {
        const name = text(body?.coachName, 80);
        if (name.length < 2) return { error: "Add the coach's name." };
        fields.coachName = name;
    }
    if (!partial || has("email")) {
        const email = text(body?.email, 254).toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { error: "Add a valid email address for the coach." };
        fields.email = email;
    }
    if (!partial || has("bioInfo")) {
        const bio = text(body?.bioInfo, 1500);
        if (bio.length < 20) return { error: "Write a short bio (at least a sentence) for the coach's profile." };
        fields.bioInfo = bio;
    }
    if (!partial || has("imageUrl")) {
        const image = text(body?.imageUrl, 1000);
        if (!image) return { error: "Add a photo of the coach." };
        fields.imageUrl = image;
    }
    if (!partial || has("level")) {
        const level = text(body?.level, 40).toLowerCase() || "regular";
        fields.level = level;
    }
    if (has("title")) fields.title = text(body.title, 60);
    if (has("phone")) fields.phone = text(body.phone, 30);
    if (has("experienceYears")) fields.experienceYears = Math.min(70, Math.max(0, Math.round(Number(body.experienceYears) || 0)));
    for (const key of ["playerLevels", "ageGroups", "specialties", "certifications", "venues"]) {
        if (has(key)) fields[key] = list(body[key]);
    }
    if (has("availability")) fields.availability = text(body.availability, 200);
    if (has("active")) fields.active = Boolean(body.active);
    if (has("kind")) fields.kind = body.kind === "independent" ? "independent" : "atp";
    if (has("order")) fields.order = Math.round(Number(body.order) || 0);
    return { fields };
}
