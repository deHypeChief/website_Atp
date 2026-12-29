import { test, expect, mock } from "bun:test";
import mongoose from "mongoose";
import { Elysia } from "elysia";
import { jwt } from "@elysiajs/jwt";

// Storage stand-in: "uploaded" holds what the browser would have PUT straight to R2.
const uploaded = new Map<string, { size: number, type: string }>();
const deleted: string[] = [];
mock.module("../src/config/r2.config", () => ({
  isR2Configured: true,
  buildObjectKey: (ext: string, folder = "atp") => `${folder}/${Math.random().toString(36).slice(2)}.${ext}`,
  uploadToR2: async (key: string) => `https://cdn.test/${key}`,
  deleteFromR2: async (key: string) => { deleted.push(key); },
  presignUpload: async (key: string) => `https://r2.test/${key}?signed=1`,
  headObject: async (key: string) => uploaded.get(key) || null,
  r2PublicUrl: (k: string) => `https://cdn.test/${k}`, r2KeyFromUrl: () => null, isOwnImageUrl: () => true, default: {},
}));
const mails: any[] = [];
mock.module("../src/config/nodemail.config", () => ({ default: { sendMail: async (m: any) => { mails.push(m); return {}; } }, transporter: { sendMail: async (m: any) => { mails.push(m); return {}; }, verify: async () => true } }));

test("coach tutorials: upload, review, publish", async () => {
  await mongoose.connect(`${process.env.TEST_MONGO_URL || "mongodb://127.0.0.1:27999"}/zz_tutorials`); await mongoose.connection.db!.dropDatabase();
  const db = mongoose.connection.db!;
  await db.collection("adminsecuritypolicies").insertOne({ key: "primary", requireTwoStep: false });
  const { default: tutorials, weekStart } = await import("../src/routes/tutorials/plugin");
  const base = `http://localhost:${new Elysia().use(tutorials).listen(0).server!.port}`;

  const aid = new mongoose.Types.ObjectId(); await db.collection("admins").insertOne({ _id: aid, adminName: "Ada", adminEmail: "ada@atp.test", pin: "x", adminRole: "staff" });
  const c1 = new mongoose.Types.ObjectId(); await db.collection("coaches").insertOne({ _id: c1, coachName: "Coach Tarfa Adom", email: "tarfa@c.test", portalAccess: true, title: "Junior coach", imageUrl: "https://cdn.test/t.jpg" });
  const c2 = new mongoose.Types.ObjectId(); await db.collection("coaches").insertOne({ _id: c2, coachName: "Coach Musa Ibrahim", email: "musa@c.test", portalAccess: true });
  const sg = new Elysia().use(jwt({ name: "a", secret: "a" })).use(jwt({ name: "c", secret: "u:coach" }))
    .get("/a/:id", ({ a, params }) => a.sign({ adminId: params.id })).get("/c/:id", ({ c, params }) => c.sign({ coachId: params.id, tv: 0 })).listen(0);
  const tok = async (p: string) => (await fetch(`http://localhost:${sg.server!.port}${p}`)).text();
  const H = (t: string) => ({ authorization: `Bearer ${t}`, "content-type": "application/json" });
  const A = H(await tok("/a/" + aid)), C1 = H(await tok("/c/" + c1)), C2 = H(await tok("/c/" + c2));
  const j = async (r: Response) => ({ status: r.status, ...(await r.json().catch(() => ({})) as any) });
  const req = (m: string, p: string, h: any, b?: any) => fetch(base + p, { method: m, headers: h, body: b === undefined ? undefined : JSON.stringify(b) }).then(j);
  const draft = { title: "Split-step timing", description: "Hop as they hit.", topic: "Footwork", level: "Everyone", contentType: "video/mp4", sizeBytes: 40_000_000 };

  // Coaches only.
  expect((await req("GET", "/coach/portal/tutorials", H(""))).status).toBe(401);
  expect((await req("GET", "/coach/portal/tutorials", A)).status).toBe(401);

  // Step 1 checks the file type, size and topic.
  expect((await req("POST", "/coach/portal/tutorials", C1, { ...draft, contentType: "image/gif" })).status).toBe(415);
  expect((await req("POST", "/coach/portal/tutorials", C1, { ...draft, sizeBytes: 900_000_000 })).status).toBe(413);
  expect((await req("POST", "/coach/portal/tutorials", C1, { ...draft, topic: "Juggling" })).status).toBe(422);
  const s1 = await req("POST", "/coach/portal/tutorials", C1, draft);
  expect(s1.status).toBe(200); expect(s1.uploadUrl).toContain("r2.test/tutorials/"); expect(s1.tutorial.status).toBe("uploading");
  const id = s1.tutorial.id;
  const key = s1.uploadUrl.split("r2.test/")[1].split("?")[0];

  // Submitting before the file is there fails; uploads in progress are invisible to admins.
  expect((await req("POST", `/coach/portal/tutorials/${id}/submit`, C1, { durationSec: 300 })).status).toBe(400);
  expect((await req("GET", "/tutorials/admin", A)).tutorials.length).toBe(0);
  // Another coach can't touch it.
  uploaded.set(key, { size: 39_000_000, type: "video/mp4" });
  expect((await req("POST", `/coach/portal/tutorials/${id}/submit`, C2, { durationSec: 300 })).status).toBe(404);
  const sent = await req("POST", `/coach/portal/tutorials/${id}/submit`, C1, { durationSec: 300.4 });
  expect(sent.status).toBe(200); expect(sent.tutorial.status).toBe("pending"); expect(sent.tutorial.durationSec).toBe(300); expect(sent.tutorial.sizeBytes).toBe(39_000_000);
  await new Promise(r => setTimeout(r, 30));
  expect(mails.some(m => m.to === "ada@atp.test" && /review/i.test(m.subject))).toBe(true);
  expect((await req("POST", `/coach/portal/tutorials/${id}/submit`, C1, { durationSec: 300 })).status).toBe(409);

  // A file that turns out not to be a video is thrown away.
  const bad = await req("POST", "/coach/portal/tutorials", C1, { ...draft, title: "Not a video" });
  const badKey = bad.uploadUrl.split("r2.test/")[1].split("?")[0];
  uploaded.set(badKey, { size: 1000, type: "text/html" });
  expect((await req("POST", `/coach/portal/tutorials/${bad.tutorial.id}/submit`, C1, { durationSec: 10 })).status).toBe(400);
  expect(deleted).toContain(badKey);

  // Not on the website until approved.
  expect((await req("GET", "/tutorials", H(""))).tutorials.length).toBe(0);
  expect((await req("GET", `/tutorials/${id}`, H(""))).status).toBe(404);

  // Admin sees who posted this week.
  const queue = await req("GET", "/tutorials/admin", A);
  expect(queue.tutorials.length).toBe(1); expect(queue.tutorials[0].coach.name).toBe("Coach Tarfa Adom");
  expect(queue.week.find((w: any) => w.name === "Coach Tarfa Adom").posted).toBe(true);
  expect(queue.week.find((w: any) => w.name === "Coach Musa Ibrahim").posted).toBe(false);
  expect((await req("GET", "/coach/portal/tutorials", C1)).thisWeek).toBe(true);

  // Send back with a note; the coach edits and resubmits; then approve.
  expect((await req("POST", `/tutorials/admin/${id}/send-back`, A, { note: "" })).status).toBe(422);
  const back = await req("POST", `/tutorials/admin/${id}/send-back`, A, { note: "Please film it in landscape." });
  expect(back.tutorial.status).toBe("changes");
  await new Promise(r => setTimeout(r, 30));
  expect(mails.some(m => m.to === "tarfa@c.test" && /needs a change/.test(m.subject) && m.html.includes("landscape"))).toBe(true);
  expect((await req("POST", `/tutorials/admin/${id}/approve`, A)).status).toBe(200); // approving after a send-back is allowed
  expect((await req("PATCH", `/coach/portal/tutorials/${id}`, C1, { title: "Changed" })).status).toBe(409); // live ones are locked
  await req("POST", `/tutorials/admin/${id}/send-back`, A, { note: "Taking it down for a fix." });
  const re = await req("PATCH", `/coach/portal/tutorials/${id}`, C1, { title: "Split-step timing, in landscape", resubmit: true });
  expect(re.tutorial.status).toBe("pending"); expect(re.message).toBe("Sent back for review");
  const ok = await req("POST", `/tutorials/admin/${id}/approve`, A);
  expect(ok.tutorial.status).toBe("approved");
  await new Promise(r => setTimeout(r, 30));
  expect(mails.some(m => m.to === "tarfa@c.test" && /live/.test(m.subject))).toBe(true);

  // On the website, without private fields.
  const pub = await req("GET", "/tutorials", H(""));
  expect(pub.tutorials.length).toBe(1); expect(pub.tutorials[0].coach.name).toBe("Coach Tarfa Adom");
  expect(pub.tutorials[0].status).toBeUndefined(); expect(pub.tutorials[0].reviewNote).toBeUndefined();
  expect(JSON.stringify(pub)).not.toContain("videoKey");
  expect((await req("GET", `/tutorials/${id}`, H(""))).tutorial.title).toBe("Split-step timing, in landscape");
  await req("POST", `/tutorials/${id}/view`, H(""));
  expect((await req("GET", `/tutorials/${id}`, H(""))).tutorial.views).toBe(1);

  // Limits: five waiting at once.
  for (let i = 0; i < 5; i++) await req("POST", "/coach/portal/tutorials", C2, { ...draft, title: `Lesson ${i + 1}` });
  expect((await req("POST", "/coach/portal/tutorials", C2, draft)).status).toBe(429);

  // Deleting removes the files.
  const before = deleted.length;
  expect((await req("DELETE", `/tutorials/admin/${id}`, A)).status).toBe(200);
  expect(deleted.length).toBe(before + 1); // video (no cover was added)
  expect((await req("GET", "/tutorials", H(""))).tutorials.length).toBe(0);

  // The week starts on Monday in Lagos.
  expect(weekStart(new Date("2026-12-30T10:00:00Z")).toISOString()).toBe("2026-12-27T23:00:00.000Z");
  expect(weekStart(new Date("2026-12-27T23:30:00Z")).toISOString()).toBe("2026-12-27T23:00:00.000Z");

  await mongoose.disconnect();
}, 30000);
