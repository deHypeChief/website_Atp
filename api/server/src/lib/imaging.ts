/**
 * The image service (api/imaging) turns a phone photo of an item into a clean cut-out on a
 * transparent background. It runs as its own service; IMAGING_URL points at it.
 */
const BASE = (Bun.env.IMAGING_URL || "").replace(/\/$/, "");
const TOKEN = Bun.env.IMAGING_TOKEN || "";

export const imagingConfigured = Boolean(BASE);

/** Returns the cut-out as WebP, or a message saying why it couldn't be made. */
export async function cutOut(file: File): Promise<{ ok: true; image: Buffer } | { ok: false; message: string }> {
  if (!BASE) return { ok: false, message: "Background removal isn't switched on yet. ATP will tidy this photo." };
  const form = new FormData();
  form.append("image", file, file.name || "photo.jpg");
  try {
    const response = await fetch(`${BASE}/cutout`, { method: "POST", body: form, headers: TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}, signal: AbortSignal.timeout(90_000) });
    if (response.ok) return { ok: true, image: Buffer.from(await response.arrayBuffer()) };
    const data: any = await response.json().catch(() => ({}));
    if (response.status === 422 && data?.detail) return { ok: false, message: String(data.detail) };
    console.error("Image service refused a photo", response.status, data);
  } catch (error) {
    console.error("Image service unreachable", error);
  }
  return { ok: false, message: "We couldn't remove the background this time. ATP will tidy this photo." };
}
