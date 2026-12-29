// The picture vault (/vault on the website): albums of photographs, managed under Admin → Website → Picture vault.
import Elysia, { t } from "elysia";
import mongoose from "mongoose";
import { isAdmin_Authenticated } from "../../middleware/isAdminAuth";
import { buildObjectKey, deleteFromR2, isR2Configured, uploadToR2 } from "../../config/r2.config";
import { sniffImageType } from "../uploads/plugin";
import SiteContent from "../siteContent/model";
import VaultAlbum, { MAX_PHOTOS_PER_ALBUM, VAULT_TAGS } from "./model";

const MAX_FULL_BYTES = 10 * 1024 * 1024;
const MAX_THUMB_BYTES = 1024 * 1024;
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
// The photos that used to make up the flat gallery appear as one album, so nothing already
// on the website disappears when the vault replaces it.
const LEGACY_SLUG = "club-moments";
// /vault/tutorials is the coach tutorials page, so no album may take that address.
const RESERVED = new Set([LEGACY_SLUG, "tutorials"]);

/** "ATP Junior Championship 2026" → "atp-junior-championship-2026" */
export function slugify(title: string) {
    const base = title.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
    return base || "album";
}

async function uniqueSlug(title: string, exceptId?: string) {
    const base = slugify(title);
    for (let n = 1; n < 500; n++) {
        const slug = n === 1 ? base : `${base}-${n}`;
        if (RESERVED.has(slug)) continue;
        const clash = await VaultAlbum.findOne({ slug, ...(exceptId ? { _id: { $ne: exceptId } } : {}) }).select("_id").lean();
        if (!clash) return slug;
    }
    return `${base}-${Date.now()}`;
}

const cleanTags = (tags?: string[]) => [...new Set((tags || []).filter(tag => (VAULT_TAGS as readonly string[]).includes(tag)))];

const photoView = (p: any) => ({
    id: String(p._id), url: p.url, thumbUrl: p.thumbUrl, width: p.width || 0, height: p.height || 0, caption: p.caption || "",
});

function coverOf(a: any) {
    const photos: any[] = a.photos || [];
    const chosen = a.cover ? photos.find(p => String(p._id) === String(a.cover)) : null;
    const p = chosen || photos[0];
    return p ? { url: p.url, thumbUrl: p.thumbUrl, id: String(p._id) } : null;
}

const albumSummary = (a: any) => ({
    id: String(a._id), slug: a.slug, title: a.title, date: a.date, place: a.place || "", story: a.story || "",
    tags: a.tags || [], published: Boolean(a.published), count: (a.photos || []).length, cover: coverOf(a),
});

const albumFull = (a: any) => ({ ...albumSummary(a), photos: (a.photos || []).map(photoView) });

// Newest event first; albums without a date go by when they were made.
const byDate = (a: any, b: any) =>
    new Date(b.date || b.createdAt || 0).getTime() - new Date(a.date || a.createdAt || 0).getTime();

async function legacyAlbum() {
    const content: any = await SiteContent.findOne({ key: "main" }).select("gallery updatedAt").lean();
    const urls: string[] = (content?.gallery || []).filter(Boolean);
    if (!urls.length) return null;
    const photos = urls.map((url, i) => ({ id: `legacy-${i}`, url, thumbUrl: url, width: 0, height: 0, caption: "" }));
    return {
        id: LEGACY_SLUG, slug: LEGACY_SLUG, title: "Club moments", date: null, place: "Abuja", tags: ["Community"],
        story: "Match days, training mornings and club life from across the season.", published: true,
        count: photos.length, cover: { url: urls[0], thumbUrl: urls[0], id: "legacy-0" }, photos,
    };
}

async function readImage(file: unknown, maxBytes: number, label: string) {
    if (!(file instanceof File)) return { error: `Choose the ${label} to upload`, status: 400 } as const;
    if (file.size > maxBytes) return { error: `The ${label} is too large`, status: 413 } as const;
    const bytes = Buffer.from(await file.arrayBuffer());
    const type = sniffImageType(bytes);
    if (!type || !EXT[type]) return { error: `The ${label} isn't a JPG, PNG or WebP image`, status: 415 } as const;
    return { bytes, type } as const;
}

const toInt = (v: unknown) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 && n < 20000 ? n : 0; };
const validId = (id: string) => mongoose.isValidObjectId(id);

const vaultAdmin = new Elysia({ prefix: "/vault/admin" })
    .use(isAdmin_Authenticated)
    .get("/", async () => {
        const albums: any[] = await VaultAlbum.find({}).lean();
        return { albums: albums.sort(byDate).map(albumSummary), tags: VAULT_TAGS };
    })
    .get("/:id", async ({ params, set }) => {
        if (!validId(params.id)) { set.status = 400; return { message: "Invalid album" }; }
        const a = await VaultAlbum.findById(params.id).lean();
        if (!a) { set.status = 404; return { message: "Album not found" }; }
        return { album: albumFull(a) };
    })
    .post("/", async ({ body }) => {
        const album = await VaultAlbum.create({
            title: body.title, slug: await uniqueSlug(body.title), date: body.date ? new Date(body.date) : null,
            place: body.place || "", story: body.story || "", tags: cleanTags(body.tags), published: false,
        });
        return { message: "Album created", album: albumFull(album) };
    }, { body: t.Object({
        title: t.String({ minLength: 2, maxLength: 120 }), date: t.Optional(t.Union([t.String({ format: "date" }), t.Null()])),
        place: t.Optional(t.String({ maxLength: 120 })), story: t.Optional(t.String({ maxLength: 800 })), tags: t.Optional(t.Array(t.String({ maxLength: 30 }), { maxItems: 6 })),
    }) })
    .patch("/:id", async ({ params, body, set }) => {
        if (!validId(params.id)) { set.status = 400; return { message: "Invalid album" }; }
        const a: any = await VaultAlbum.findById(params.id);
        if (!a) { set.status = 404; return { message: "Album not found" }; }
        if (body.title !== undefined && body.title !== a.title) { a.title = body.title; a.slug = await uniqueSlug(body.title, params.id); }
        if (body.date !== undefined) a.date = body.date ? new Date(body.date) : null;
        if (body.place !== undefined) a.place = body.place;
        if (body.story !== undefined) a.story = body.story;
        if (body.tags !== undefined) a.tags = cleanTags(body.tags);
        if (body.cover !== undefined) {
            if (body.cover !== null && !a.photos.some((p: any) => String(p._id) === body.cover)) { set.status = 400; return { message: "That photo isn't in this album" }; }
            a.cover = body.cover;
        }
        if (body.published !== undefined) {
            if (body.published && !a.photos.length) { set.status = 400; return { message: "Add at least one photo before publishing" }; }
            a.published = body.published;
        }
        await a.save();
        return { message: "Album saved", album: albumFull(a) };
    }, { body: t.Object({
        title: t.Optional(t.String({ minLength: 2, maxLength: 120 })), date: t.Optional(t.Union([t.String({ format: "date" }), t.Null()])),
        place: t.Optional(t.String({ maxLength: 120 })), story: t.Optional(t.String({ maxLength: 800 })), tags: t.Optional(t.Array(t.String({ maxLength: 30 }), { maxItems: 6 })),
        cover: t.Optional(t.Union([t.String(), t.Null()])), published: t.Optional(t.Boolean()),
    }) })
    .delete("/:id", async ({ params, set }) => {
        if (!validId(params.id)) { set.status = 400; return { message: "Invalid album" }; }
        const a: any = await VaultAlbum.findByIdAndDelete(params.id).lean();
        if (!a) { set.status = 404; return { message: "Album not found" }; }
        if (isR2Configured) for (const p of a.photos || []) { deleteFromR2(p.key).catch(() => {}); deleteFromR2(p.thumbKey).catch(() => {}); }
        return { message: "Album deleted" };
    })
    // One photo per request: the full picture and its thumbnail, both resized in the browser first.
    .post("/:id/photos", async ({ params, body, set }) => {
        if (!validId(params.id)) { set.status = 400; return { message: "Invalid album" }; }
        if (!isR2Configured) { set.status = 503; return { message: "Photo storage isn't configured" }; }
        const a: any = await VaultAlbum.findById(params.id).select("photos._id").lean();
        if (!a) { set.status = 404; return { message: "Album not found" }; }
        if ((a.photos || []).length >= MAX_PHOTOS_PER_ALBUM) { set.status = 400; return { message: `An album holds up to ${MAX_PHOTOS_PER_ALBUM} photos. Start a new album.` }; }
        const form = (body ?? {}) as Record<string, unknown>;
        const full = await readImage(form.image, MAX_FULL_BYTES, "photo");
        if ("error" in full) { set.status = full.status; return { message: full.error }; }
        const thumb = await readImage(form.thumb, MAX_THUMB_BYTES, "thumbnail");
        if ("error" in thumb) { set.status = thumb.status; return { message: thumb.error }; }
        const key = buildObjectKey(EXT[full.type], "vault");
        const thumbKey = buildObjectKey(EXT[thumb.type], "vault/thumbs");
        let url: string, thumbUrl: string;
        try {
            [url, thumbUrl] = await Promise.all([uploadToR2(key, full.bytes, full.type), uploadToR2(thumbKey, thumb.bytes, thumb.type)]);
        } catch (error) {
            console.error("Vault upload failed", error);
            deleteFromR2(key).catch(() => {}); deleteFromR2(thumbKey).catch(() => {});
            set.status = 502; return { message: "The photo couldn't be stored. Try again." };
        }
        const caption = typeof form.caption === "string" ? form.caption.trim().slice(0, 200) : "";
        const photo = { _id: new mongoose.Types.ObjectId(), url, key, thumbUrl, thumbKey, width: toInt(form.width), height: toInt(form.height), caption };
        // $push with a size guard, so two uploads at once can't take an album past the limit.
        const updated = await VaultAlbum.findOneAndUpdate(
            { _id: params.id, [`photos.${MAX_PHOTOS_PER_ALBUM - 1}`]: { $exists: false } },
            { $push: { photos: photo } }, { new: true },
        ).lean();
        if (!updated) {
            deleteFromR2(key).catch(() => {}); deleteFromR2(thumbKey).catch(() => {});
            set.status = 400; return { message: `An album holds up to ${MAX_PHOTOS_PER_ALBUM} photos. Start a new album.` };
        }
        return { message: "Photo added", photo: photoView(photo), count: (updated as any).photos.length };
    })
    .patch("/:id/photos/:photoId", async ({ params, body, set }) => {
        if (!validId(params.id) || !validId(params.photoId)) { set.status = 400; return { message: "Invalid photo" }; }
        const r = await VaultAlbum.updateOne({ _id: params.id, "photos._id": params.photoId }, { $set: { "photos.$.caption": body.caption.trim() } });
        if (!r.matchedCount) { set.status = 404; return { message: "Photo not found" }; }
        return { message: "Caption saved" };
    }, { body: t.Object({ caption: t.String({ maxLength: 200 }) }) })
    .delete("/:id/photos/:photoId", async ({ params, set }) => {
        if (!validId(params.id) || !validId(params.photoId)) { set.status = 400; return { message: "Invalid photo" }; }
        const before: any = await VaultAlbum.findOneAndUpdate(
            { _id: params.id, "photos._id": params.photoId },
            { $pull: { photos: { _id: params.photoId } } }, { new: false },
        ).lean();
        if (!before) { set.status = 404; return { message: "Photo not found" }; }
        const p = before.photos.find((x: any) => String(x._id) === params.photoId);
        const remaining = before.photos.length - 1;
        const unset: Record<string, unknown> = {};
        if (String(before.cover) === params.photoId) unset.cover = null;
        if (remaining === 0) unset.published = false; // an empty album can't stay on the website
        if (Object.keys(unset).length) await VaultAlbum.updateOne({ _id: params.id }, { $set: unset });
        if (p && isR2Configured) { deleteFromR2(p.key).catch(() => {}); deleteFromR2(p.thumbKey).catch(() => {}); }
        return { message: "Photo removed", count: remaining };
    })
    .put("/:id/order", async ({ params, body, set }) => {
        if (!validId(params.id)) { set.status = 400; return { message: "Invalid album" }; }
        const a: any = await VaultAlbum.findById(params.id);
        if (!a) { set.status = 404; return { message: "Album not found" }; }
        const current = a.photos.map((p: any) => String(p._id));
        const wanted = body.photoIds;
        // The new order has to name exactly the photos the album has now, so a stale page can't drop any.
        if (wanted.length !== current.length || new Set(wanted).size !== wanted.length || wanted.some(id => !current.includes(id))) {
            set.status = 409; return { message: "The album changed since you opened it. Reload and try again." };
        }
        const byId = new Map(a.photos.map((p: any) => [String(p._id), p]));
        a.photos = wanted.map(id => byId.get(id));
        await a.save();
        return { message: "Order saved", album: albumFull(a) };
    }, { body: t.Object({ photoIds: t.Array(t.String(), { maxItems: MAX_PHOTOS_PER_ALBUM }) }) });

const vaultPublic = new Elysia({ prefix: "/vault" })
    .get("/", async () => {
        const albums: any[] = await VaultAlbum.find({ published: true, "photos.0": { $exists: true } }).lean();
        const list = albums.sort(byDate).map(albumSummary);
        const legacy = await legacyAlbum();
        if (legacy) { const { photos, ...summary } = legacy; list.push(summary); }
        return { albums: list, tags: VAULT_TAGS };
    })
    .get("/album/:slug", async ({ params, set }) => {
        if (params.slug === LEGACY_SLUG) {
            const legacy = await legacyAlbum();
            if (legacy) return { album: legacy };
        }
        const a = await VaultAlbum.findOne({ slug: params.slug.toLowerCase(), published: true, "photos.0": { $exists: true } }).lean();
        if (!a) { set.status = 404; return { message: "Album not found" }; }
        return { album: albumFull(a) };
    });

const vaultPlugin = new Elysia().use(vaultAdmin).use(vaultPublic);
export default vaultPlugin;
