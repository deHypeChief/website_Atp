import Elysia from "elysia";
import { isAdmin_Authenticated } from "../../middleware/isAdminAuth";
import { buildObjectKey, deleteFromR2, isR2Configured, r2KeyFromUrl, uploadToR2 } from "../../config/r2.config";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

/**
 * The image type a file really is, read from its first bytes. The type a browser declares is just
 * a label the sender chooses, so it isn't trusted on its own.
 */
export function sniffImageType(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | "image/gif" | null {
  const b = bytes;
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return "image/png";
  if (b.length >= 12 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "image/webp";
  if (b.length >= 6 && (String.fromCharCode(...b.slice(0, 6)) === "GIF87a" || String.fromCharCode(...b.slice(0, 6)) === "GIF89a")) return "image/gif";
  return null;
}

/** Checks and stores one uploaded image in R2. Shared by the admin and the vendor portal. */
export async function handleImageUpload(body: unknown, set: { status?: number | string }) {
    const file = (body as { image?: File })?.image;
    if (!(file instanceof File)) {
      set.status = 400;
      return { message: "Choose an image to upload" };
    }
    if (!allowedTypes.has(file.type)) {
      set.status = 415;
      return { message: "Upload a JPG, PNG, WebP or GIF image" };
    }
    if (file.size > MAX_IMAGE_BYTES) {
      set.status = 413;
      return { message: "Images must be 10 MB or smaller" };
    }
    if (!isR2Configured) {
      set.status = 503;
      return { message: "Cloudflare R2 image storage is not configured" };
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    const realType = sniffImageType(bytes);
    if (!realType) {
      set.status = 415;
      return { message: "That file isn't a JPG, PNG, WebP or GIF image" };
    }
    const ext = realType === "image/png" ? "png" : realType === "image/webp" ? "webp" : realType === "image/gif" ? "gif" : "jpg";
    const key = buildObjectKey(ext);

    try {
      const imageUrl = await uploadToR2(key, bytes, realType);
      return { message: "Image uploaded", imageUrl, key };
    } catch (error) {
      console.error("Cloudflare R2 upload failed", error);
      set.status = 502;
      return { message: "Image upload failed" };
    }
  }

export default new Elysia({ prefix: "/uploads" })
  .use(isAdmin_Authenticated)
  .post("/image", ({ body, set }) => handleImageUpload(body, set))
  .delete("/image", async ({ body, set }) => {
    // Accepts either the stored public URL or the raw object key.
    const { imageUrl, key: rawKey } = (body ?? {}) as { imageUrl?: string; key?: string };
    const key = rawKey ?? (imageUrl ? r2KeyFromUrl(imageUrl) : null);
    if (!key) {
      set.status = 400;
      return { message: "Provide the image key or a URL from this bucket" };
    }
    if (!isR2Configured) {
      set.status = 503;
      return { message: "Cloudflare R2 image storage is not configured" };
    }

    try {
      await deleteFromR2(key);
      return { message: "Image deleted", key };
    } catch (error) {
      console.error("Cloudflare R2 delete failed", error);
      set.status = 502;
      return { message: "Image delete failed" };
    }
  });
