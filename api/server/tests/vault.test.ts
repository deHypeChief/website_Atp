import { test, expect, mock } from "bun:test";
import mongoose from "mongoose";
import { Elysia } from "elysia";
import { jwt } from "@elysiajs/jwt";

// Photo storage is an in-memory stand-in.
const stored = new Set<string>();
const deleted: string[] = [];
mock.module("../src/config/r2.config", () => ({
  isR2Configured: true,
  buildObjectKey: (ext: string, folder = "atp") => `${folder}/${Math.random().toString(36).slice(2)}.${ext}`,
  uploadToR2: async (key: string) => { stored.add(key); return `https://cdn.test/${key}`; },
  deleteFromR2: async (key: string) => { deleted.push(key); stored.delete(key); },
  r2KeyFromUrl: () => null, isOwnImageUrl: () => true, r2PublicUrl: (k: string) => `https://cdn.test/${k}`, default: {},
}));
mock.module("../src/config/nodemail.config", () => ({ default: { sendMail: async () => ({}) }, transporter: { sendMail: async () => ({}), verify: async () => true } }));

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1]);
const PNG_AS_JPEG_LIE = new Uint8Array([0x3c, 0x73, 0x76, 0x67, 0x20, 0x20, 0x20, 0x20]); // "<svg" named .jpg

test("picture vault: albums, photos, publishing and the public pages", async () => {
  await mongoose.connect(`${process.env.TEST_MONGO_URL || "mongodb://127.0.0.1:27999"}/zz_vault`); await mongoose.connection.db!.dropDatabase();
  const db = mongoose.connection.db!;
  await db.collection("adminsecuritypolicies").insertOne({ key: "primary", requireTwoStep: false });
  const { default: vault, slugify } = await import("../src/routes/vault/plugin");
  const base = `http://localhost:${new Elysia().use(vault).listen(0).server!.port}`;
  const sid = new mongoose.Types.ObjectId(); await db.collection("admins").insertOne({ _id: sid, adminName: "Sam", adminEmail: "s@a.test", pin: "x", adminRole: "staff" });
  const sg = new Elysia().use(jwt({ name: "a", secret: "a" })).get("/a/:id", ({ a, params }) => a.sign({ adminId: params.id })).listen(0);
  const token = await (await fetch(`http://localhost:${sg.server!.port}/a/${sid}`)).text();
  const A = { authorization: `Bearer ${token}` };
  const j = async (r: Response) => ({ status: r.status, ...(await r.json().catch(() => ({})) as any) });
  const req = (m: string, p: string, b?: any, h: any = A) => fetch(base + p, { method: m, headers: { ...h, "content-type": "application/json" }, body: b === undefined ? undefined : JSON.stringify(b) }).then(j);
  const upload = (id: string, image: Uint8Array = JPEG, thumb: Uint8Array = JPEG, extra: Record<string, string> = {}) => {
    const f = new FormData();
    f.append("image", new File([image as BlobPart], "a.jpg", { type: "image/jpeg" }));
    f.append("thumb", new File([thumb as BlobPart], "a-thumb.jpg", { type: "image/jpeg" }));
    for (const [k, v] of Object.entries(extra)) f.append(k, v);
    return fetch(`${base}/vault/admin/${id}/photos`, { method: "POST", headers: A, body: f }).then(j);
  };

  expect(slugify("ATP Junior Championship 2026!")).toBe("atp-junior-championship-2026");
  expect(slugify("Àbújà Open")).toBe("abuja-open");

  // Admin only.
  expect((await req("GET", "/vault/admin", undefined, {})).status).toBe(401);

  // Create: drafts get unique slugs and unknown tags are dropped.
  const a1 = await req("POST", "/vault/admin", { title: "ATP Junior Championship 2026", date: "2026-08-30", place: "Abuja", tags: ["Juniors", "Tournaments", "Nope"] });
  expect(a1.status).toBe(200); expect(a1.album.slug).toBe("atp-junior-championship-2026"); expect(a1.album.tags).toEqual(["Juniors", "Tournaments"]); expect(a1.album.published).toBe(false);
  const a2 = await req("POST", "/vault/admin", { title: "ATP Junior Championship 2026" });
  expect(a2.album.slug).toBe("atp-junior-championship-2026-2");
  const id = a1.album.id;

  // Can't publish an empty album.
  expect((await req("PATCH", `/vault/admin/${id}`, { published: true })).status).toBe(400);

  // Photos: both files must really be images.
  expect((await upload(id, PNG_AS_JPEG_LIE)).status).toBe(415);
  expect((await upload(id, JPEG, PNG_AS_JPEG_LIE)).status).toBe(415);
  const p1 = await upload(id, JPEG, JPEG, { width: "2400", height: "1600", caption: "  The champion  " });
  expect(p1.status).toBe(200); expect(p1.photo.caption).toBe("The champion"); expect(p1.photo.width).toBe(2400); expect(p1.count).toBe(1);
  const p2 = await upload(id); const p3 = await upload(id);
  expect(p3.count).toBe(3);
  expect(stored.size).toBe(6); // full picture and thumbnail for each

  // Drafts stay off the website.
  expect((await req("GET", "/vault", undefined, {})).albums.length).toBe(0);
  expect((await req("GET", `/vault/album/${a1.album.slug}`, undefined, {})).status).toBe(404);

  // Publish, set a cover, reorder, caption.
  expect((await req("PATCH", `/vault/admin/${id}`, { published: true, cover: p2.photo.id })).album.cover.id).toBe(p2.photo.id);
  expect((await req("PATCH", `/vault/admin/${id}`, { cover: new mongoose.Types.ObjectId().toString() })).status).toBe(400);
  expect((await req("PUT", `/vault/admin/${id}/order`, { photoIds: [p1.photo.id, p2.photo.id] })).status).toBe(409); // must name every photo
  const ordered = await req("PUT", `/vault/admin/${id}/order`, { photoIds: [p3.photo.id, p1.photo.id, p2.photo.id] });
  expect(ordered.album.photos.map((p: any) => p.id)).toEqual([p3.photo.id, p1.photo.id, p2.photo.id]);
  expect((await req("PATCH", `/vault/admin/${id}/photos/${p3.photo.id}`, { caption: "Rackets up" })).status).toBe(200);

  const pub = await req("GET", "/vault", undefined, {});
  expect(pub.albums.length).toBe(1); expect(pub.albums[0].count).toBe(3); expect(pub.albums[0].cover.id).toBe(p2.photo.id); expect(pub.albums[0].photos).toBeUndefined();
  const one = await req("GET", `/vault/album/${a1.album.slug}`, undefined, {});
  expect(one.album.photos[0].caption).toBe("Rackets up"); expect(one.album.photos[0].thumbUrl).toContain("vault/thumbs/");
  expect(JSON.stringify(one)).not.toContain("\"key\""); // storage keys stay private

  // Renaming moves the slug.
  const renamed = await req("PATCH", `/vault/admin/${id}`, { title: "Junior Championship, August 2026" });
  expect(renamed.album.slug).toBe("junior-championship-august-2026");

  // Removing the cover photo clears the cover; removing the last photo takes the album off the website.
  const r1 = await req("DELETE", `/vault/admin/${id}/photos/${p2.photo.id}`);
  expect(r1.count).toBe(2); expect(deleted.length).toBe(2);
  expect((await req("GET", `/vault/admin/${id}`)).album.cover.id).toBe(p3.photo.id); // falls back to the first photo
  await req("DELETE", `/vault/admin/${id}/photos/${p1.photo.id}`); await req("DELETE", `/vault/admin/${id}/photos/${p3.photo.id}`);
  const empty = await req("GET", `/vault/admin/${id}`);
  expect(empty.album.count).toBe(0); expect(empty.album.published).toBe(false);
  expect((await req("GET", "/vault", undefined, {})).albums.length).toBe(0);

  // The old flat gallery shows as one album so nothing disappears.
  await db.collection("sitecontents").insertOne({ key: "main", gallery: ["https://cdn.test/a.jpg", "https://cdn.test/b.jpg"] });
  const withLegacy = await req("GET", "/vault", undefined, {});
  expect(withLegacy.albums.map((a: any) => a.slug)).toEqual(["club-moments"]); expect(withLegacy.albums[0].count).toBe(2);
  expect((await req("GET", "/vault/album/club-moments", undefined, {})).album.photos.length).toBe(2);
  expect((await req("POST", "/vault/admin", { title: "Club moments" })).album.slug).toBe("club-moments-2"); // the legacy slug stays free

  // Deleting an album deletes its photos from storage.
  const p4 = await upload(a2.album.id);
  expect(p4.status).toBe(200);
  const before = deleted.length;
  expect((await req("DELETE", `/vault/admin/${a2.album.id}`)).status).toBe(200);
  await new Promise(r => setTimeout(r, 20));
  expect(deleted.length).toBe(before + 2);

  await mongoose.disconnect();
});
