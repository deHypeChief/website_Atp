// The championship archive ("Earned on court" on the public Tournaments page).
import Elysia, { t } from "elysia";
import mongoose from "mongoose";
import { isAdmin_Authenticated } from "../../middleware/isAdminAuth";
import { buildObjectKey, deleteFromR2, isR2Configured, uploadToR2 } from "../../config/r2.config";
import Honour from "./model";
import TournamentDraw from "../draw/model";
import Tournament from "../tournament/model";

const IMAGE_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX_BYTES = 10 * 1024 * 1024;
// The file has to really be an image of the type it claims, not just be named like one.
const looksLike = (b: Uint8Array, type: string) =>
    type === "image/jpeg" ? b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff
    : type === "image/png" ? b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47
    : type === "image/webp" ? String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP"
    : false;

const view = (h: any, extra: Record<string, unknown> = {}) => ({
    id: String(h._id), tournament: h.tournament ? String(h.tournament) : null,
    year: h.year, edition: h.edition, division: h.division,
    champion: { name: h.champion?.name || "", photo: h.champion?.photo?.url || null },
    finalist: { name: h.finalist?.name || "", photo: h.finalist?.photo?.url || null },
    onWebsite: Boolean(h.champion?.photo?.url && h.finalist?.photo?.url),
    ...extra,
});

/** Newest first: by the tournament's date, then by when the card was made. */
async function sorted(filter: Record<string, unknown>) {
    const list: any[] = await Honour.find(filter).lean();
    const dates = new Map((await Tournament.find({ _id: { $in: list.map(h => h.tournament).filter(Boolean) } }).select("date").lean()).map((t: any) => [String(t._id), new Date(t.date).getTime()]));
    const at = (h: any) => dates.get(String(h.tournament)) || new Date(h.createdAt).getTime();
    return list.sort((a, b) => at(b) - at(a));
}

const honoursAdmin = new Elysia({ prefix: "/honours/admin" })
    .use(isAdmin_Authenticated)
    .get("/", async () => ({ honours: (await sorted({})).map(h => view(h)) }))
    .patch("/:id", async ({ params, body, set }) => {
        if (!mongoose.isValidObjectId(params.id)) { set.status = 400; return { message: "Invalid record" }; }
        const h: any = await Honour.findById(params.id);
        if (!h) { set.status = 404; return { message: "Not found" }; }
        for (const k of ["year", "edition", "division"] as const) if (body[k] !== undefined) h[k] = body[k];
        if (body.championName !== undefined) h.champion = { ...(h.champion?.toObject?.() || h.champion || {}), name: body.championName };
        if (body.finalistName !== undefined) h.finalist = { ...(h.finalist?.toObject?.() || h.finalist || {}), name: body.finalistName };
        await h.save();
        return { message: "Saved", honour: view(h) };
    }, { body: t.Object({
        year: t.Optional(t.String({ maxLength: 12 })), edition: t.Optional(t.String({ maxLength: 120 })), division: t.Optional(t.String({ maxLength: 80 })),
        championName: t.Optional(t.String({ maxLength: 80 })), finalistName: t.Optional(t.String({ maxLength: 80 })),
    }) })
    .post("/:id/photo/:role", async ({ params, body, set }) => {
        if (!mongoose.isValidObjectId(params.id) || !["champion", "finalist"].includes(params.role)) { set.status = 400; return { message: "Invalid request" }; }
        const role = params.role as "champion" | "finalist";
        const file = (body as { image?: File })?.image;
        if (!file || typeof file === "string") { set.status = 400; return { message: "Choose a photo to upload" }; }
        if (!IMAGE_TYPES[file.type]) { set.status = 415; return { message: "Upload a JPG, PNG or WebP photo" }; }
        if (file.size > MAX_BYTES) { set.status = 413; return { message: "Photos can be up to 10 MB" }; }
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (!looksLike(bytes, file.type)) { set.status = 415; return { message: "That file isn't a valid photo" }; }
        if (!isR2Configured) { set.status = 503; return { message: "Photo storage isn't configured" }; }
        const h: any = await Honour.findById(params.id);
        if (!h) { set.status = 404; return { message: "Not found" }; }
        const key = buildObjectKey(IMAGE_TYPES[file.type], "champions");
        const url = await uploadToR2(key, Buffer.from(bytes), file.type);
        const old = h[role]?.photo?.key;
        h[role] = { ...(h[role]?.toObject?.() || h[role] || {}), photo: { url, key } };
        await h.save();
        if (old) deleteFromR2(old).catch(() => {});
        return { message: `${role === "champion" ? "Champion" : "Finalist"} photo added`, honour: view(h) };
    })
    .delete("/:id/photo/:role", async ({ params, set }) => {
        if (!mongoose.isValidObjectId(params.id) || !["champion", "finalist"].includes(params.role)) { set.status = 400; return { message: "Invalid request" }; }
        const role = params.role as "champion" | "finalist";
        const h: any = await Honour.findById(params.id);
        if (!h) { set.status = 404; return { message: "Not found" }; }
        const old = h[role]?.photo?.key;
        h[role] = { ...(h[role]?.toObject?.() || h[role] || {}), photo: null };
        await h.save();
        if (old && isR2Configured) deleteFromR2(old).catch(() => {});
        return { message: "Photo removed", honour: view(h) };
    })
    .delete("/:id", async ({ params, set }) => {
        if (!mongoose.isValidObjectId(params.id)) { set.status = 400; return { message: "Invalid record" }; }
        const h: any = await Honour.findByIdAndDelete(params.id);
        if (!h) { set.status = 404; return { message: "Not found" }; }
        for (const role of ["champion", "finalist"]) if (h[role]?.photo?.key && isR2Configured) deleteFromR2(h[role].photo.key).catch(() => {});
        return { message: "Removed from the archive" };
    });

/** Public: the cards with both photos, newest first, each linking to its draw when there is one. */
const honoursPublic = new Elysia({ prefix: "/honours" })
    .get("/", async () => {
        const list = (await sorted({ "champion.photo.url": { $exists: true, $ne: null }, "finalist.photo.url": { $exists: true, $ne: null } }));
        const draws = new Set((await TournamentDraw.find({ tournament: { $in: list.map(h => h.tournament).filter(Boolean) }, released: true }).select("tournament").lean()).map((d: any) => String(d.tournament)));
        return { honours: list.map(h => view(h, { drawId: h.tournament && draws.has(String(h.tournament)) ? String(h.tournament) : null })) };
    });

const honoursPlugin = new Elysia().use(honoursAdmin).use(honoursPublic);
export default honoursPlugin;
