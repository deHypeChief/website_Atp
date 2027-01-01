import Elysia from "elysia";
import { isAdmin_Authenticated } from "../../middleware/isAdminAuth";
import { isUser_Authenticated } from "../../middleware/isUserAuth";
import { CommunityComment, CommunityTopic } from "./model";
import { sendNotifications } from "../notifications/service";
import { flagPremiumAuthors } from "../../lib/memberPerks";
import mongoose from "mongoose";
import { hit } from "../../lib/rateLimit";
import { raiseAlert } from "../../lib/alerts";

const HOUR = 60 * 60_000, DAY = 24 * HOUR;
const POSTS_PER_DAY = 5, COMMENTS_PER_HOUR = 30, HIDE_AFTER_REPORTS = 3;
/** Accounts younger than a week; accounts from before sign-up dates were stored count as established. */
export const isNewAccount = (user: any) => Boolean(user?.createdAt) && Date.now() - new Date(user.createdAt).getTime() < 7 * DAY;

const publicCommunity = new Elysia()
  .get("/topics", async ({ query }) => {
    const participantId = ((query as { participantId?: string }).participantId || "").trim().slice(0, 128);
    const topics = await CommunityTopic.find({ status: { $in: ["published", "locked"] } })
      .select("+likedBy")
      .populate("author", "fullName username picture")
      .sort({ pinned: -1, lastActivityAt: -1 })
      .lean();
    const previews = await Promise.all(topics.map(topic => CommunityComment.find({ topic: topic._id, status: "visible" })
      .select("body author createdAt")
      .populate("author", "fullName username picture")
      .sort({ createdAt: -1 })
      .limit(5)
      .lean()));
    // Premium badge beside members' names.
    return {
      topics: await flagPremiumAuthors(topics.map(({ likedBy = [], ...topic }, index) => ({
        ...topic,
        likeCount: topic.likeCount || 0,
        viewCount: topic.viewCount || 0,
        hasLiked: Boolean(participantId && likedBy.includes(participantId)),
        previewComments: previews[index],
      }))),
    };
  })
  .get("/topics/:id", async ({ params: { id }, query, set }) => {
    const viewerId = ((query as { viewerId?: string }).viewerId || "").trim().slice(0, 128);
    let topic = viewerId ? await CommunityTopic.findOneAndUpdate(
      { _id: id, status: { $in: ["published", "locked"] }, viewers: { $ne: viewerId } },
      { $addToSet: { viewers: viewerId }, $inc: { viewCount: 1 } },
      { new: true },
    ).populate("author", "fullName username picture") : null;
    if (!topic) topic = await CommunityTopic.findOne({ _id: id, status: { $in: ["published", "locked"] } }).populate("author", "fullName username picture");
    if (!topic) { set.status = 404; return { message: "Discussion not found." }; }
    const comments = await CommunityComment.find({ topic: id }).populate("author", "fullName username picture").sort({ createdAt: 1 });
    const [topicOut] = await flagPremiumAuthors([topic.toObject()]);
    const commentsOut = await flagPremiumAuthors(comments.map(comment => { const value = comment.toObject(); return value.status === "removed" ? { ...value, body: "" } : value; }));
    return { topic: topicOut, comments: commentsOut };
  });

const memberCommunity = new Elysia()
  .use(isUser_Authenticated)
  // Reacting is a member action: the public website shows every like but only signed-in
  // players can add one. The stored identity stays the participant id so likes recorded
  // before this route required authentication are still counted.
  .post("/topics/:id/like", async ({ params: { id }, user, set }) => {
    // One like per account: the player's id, never an id the browser makes up.
    const participantId = String(user._id);
    if (!mongoose.isValidObjectId(id)) { set.status = 404; return { message: "Discussion not found." }; }
    const topic = await CommunityTopic.findOne({ _id: id, status: { $in: ["published", "locked"] } }).select("+likedBy");
    if (!topic) { set.status = 404; return { message: "Discussion not found." }; }
    const liked = topic.likedBy.includes(participantId);
    const likedBy = topic.likedBy as unknown as mongoose.Types.Array<string>;
    if (liked) likedBy.pull(participantId);
    else likedBy.addToSet(participantId);
    topic.likeCount = topic.likedBy.length;
    await topic.save();
    return { liked: !liked, likeCount: topic.likeCount };
  })
  .post("/topics", async ({ body, user, set }) => {
    const payload = body as { title?: string; prompt?: string; tag?: string };
    const title = payload.title?.trim();
    const prompt = payload.prompt?.trim();
    if (!title || !prompt) { set.status = 400; return { message: "Add a title and something to discuss." }; }
    if (title.length > 140 || prompt.length > 2500) { set.status = 400; return { message: "Keep the title under 140 characters and the post under 2,500." }; }
    if (!hit(`community-post:${user._id}`, POSTS_PER_DAY, DAY).ok) { set.status = 429; return { message: `You can start up to ${POSTS_PER_DAY} discussions a day. Try again tomorrow.` }; }
    // Accounts younger than a week wait for an admin to approve their first posts.
    const held = isNewAccount(user);
    const topic = await CommunityTopic.create({ author: user._id, title, prompt, tag: String(payload.tag || "").trim().slice(0, 40) || "Open court", status: held ? "draft" : "published" });
    await topic.populate("author", "fullName username picture");
    if (held) await raiseAlert("community_review", "A new member's post is waiting", `${user.fullName || user.username} posted "${title}". Approve it in the admin under Community.`);
    set.status = 201; return { message: held ? "Thanks. Your post will appear once ATP has checked it." : "Post published.", topic, held };
  })
  .post("/topics/:id/comments", async ({ params: { id }, body, user, set }) => {
    const payload = body as { body?: string; parentId?: string };
    const text = payload.body?.trim();
    if (!text) { set.status = 400; return { message: "Write a response before posting." }; }
    if (text.length > 1500) { set.status = 400; return { message: "Keep your response under 1,500 characters." }; }
    if (!mongoose.isValidObjectId(id) || (payload.parentId && !mongoose.isValidObjectId(payload.parentId))) { set.status = 404; return { message: "Discussion not found." }; }
    if (!hit(`community-comment:${user._id}`, COMMENTS_PER_HOUR, HOUR).ok) { set.status = 429; return { message: "You're replying very fast. Take a break and try again later." }; }
    const topic = await CommunityTopic.findOne({ _id: id, status: "published" });
    if (!topic) { set.status = 409; return { message: "This discussion is closed." }; }
    let parent = null;
    if (payload.parentId) { parent = await CommunityComment.findOne({ _id: payload.parentId, topic: id, status: "visible" }); if (!parent) { set.status = 400; return { message: "The reply you selected is unavailable." }; } }
    const comment = await CommunityComment.create({ topic: id, author: user._id, parent: parent?._id || null, body: text });
    topic.replyCount += 1; topic.lastActivityAt = new Date(); await topic.save();
    await comment.populate("author", "fullName username picture");

    // Tell the people whose content was engaged with. The commenter never gets notified
    // about their own comment, and replying on your own post sends one notification, not two.
    const actor = user.fullName || user.username || "An ATP member";
    const link = `/u/community?topic=${id}`;
    const notified = new Set([user._id.toString()]);
    const notifications = [];
    const parentAuthorId = parent?.author?.toString();
    if (parentAuthorId && !notified.has(parentAuthorId)) {
      notified.add(parentAuthorId);
      notifications.push({ userID: parentAuthorId, title: "New reply to your comment", message: `${actor} replied to your comment on "${topic.title}".`, category: "community" as const, link });
    }
    // Admin-created topics have no author, so there is nobody to notify.
    const topicAuthorId = topic.author?.toString();
    if (topicAuthorId && !notified.has(topicAuthorId)) {
      notifications.push({ userID: topicAuthorId, title: "New comment on your post", message: `${actor} commented on "${topic.title}".`, category: "community" as const, link });
    }
    await sendNotifications(notifications);

    set.status = 201; return { message: "Response posted.", comment };
  })
  // Anyone signed in can report a post or a comment once. Three reports hide it until an admin looks.
  .post("/topics/:id/report", async ({ params: { id }, body, user, set }) => {
    if (!mongoose.isValidObjectId(id)) { set.status = 404; return { message: "Discussion not found." }; }
    const reason = String((body as any)?.reason || "").trim().slice(0, 300);
    const topic: any = await CommunityTopic.findOneAndUpdate({ _id: id, reportedBy: { $ne: String(user._id) } }, { $addToSet: { reportedBy: String(user._id) }, $inc: { reportCount: 1 } }, { new: true });
    if (!topic) return { message: "Thanks. We've already got your report." };
    if (topic.reportCount >= HIDE_AFTER_REPORTS && topic.status === "published") { topic.status = "draft"; await topic.save(); }
    await raiseAlert("community_report", "A post was reported", `"${topic.title}" was reported${reason ? `: ${reason}` : ""}. It has ${topic.reportCount} report(s)${topic.status === "draft" ? " and is hidden until you review it" : ""}. Check it in the admin under Community.`);
    return { message: "Thanks. ATP will take a look." };
  })
  .post("/comments/:id/report", async ({ params: { id }, body, user, set }) => {
    if (!mongoose.isValidObjectId(id)) { set.status = 404; return { message: "Comment not found." }; }
    const reason = String((body as any)?.reason || "").trim().slice(0, 300);
    const comment: any = await CommunityComment.findOneAndUpdate({ _id: id, reportedBy: { $ne: String(user._id) } }, { $addToSet: { reportedBy: String(user._id) }, $inc: { reportCount: 1 } }, { new: true });
    if (!comment) return { message: "Thanks. We've already got your report." };
    if (comment.reportCount >= HIDE_AFTER_REPORTS && comment.status === "visible") { comment.status = "removed"; await comment.save(); }
    await raiseAlert("community_report", "A comment was reported", `A comment was reported${reason ? `: ${reason}` : ""}. It has ${comment.reportCount} report(s)${comment.status === "removed" ? " and is hidden until you review it" : ""}. Check it in the admin under Community.`);
    return { message: "Thanks. ATP will take a look." };
  });

/** The fields an admin may set on a discussion; anything else in the request is ignored. */
function topicFields(body: unknown) {
  const b: any = body || {};
  const out: Record<string, unknown> = {};
  for (const key of ["title", "prompt", "tag", "status", "pinned"]) if (key in b) out[key] = b[key];
  if (out.status === "published") out.reportCount = 0;
  return out;
}

const adminCommunity = new Elysia({ prefix: "/admin" })
  .use(isAdmin_Authenticated)
  .get("/topics", async () => ({ topics: await CommunityTopic.find().populate("author", "fullName username").sort({ reportCount: -1, pinned: -1, lastActivityAt: -1 }) }))
  .post("/topics", async ({ body, set }) => { try { const topic = await CommunityTopic.create(topicFields(body)); set.status = 201; return { message: "Discussion created.", topic }; } catch { set.status = 400; return { message: "Add a title and discussion prompt." }; } })
  .put("/topics/:id", async ({ params: { id }, body, set }) => { const topic = await CommunityTopic.findByIdAndUpdate(id, topicFields(body), { new: true, runValidators: true }); if (!topic) { set.status = 404; return { message: "Discussion not found." }; } return { message: "Discussion updated.", topic }; })
  .delete("/topics/:id", async ({ params: { id }, set }) => { const topic = await CommunityTopic.findByIdAndDelete(id); if (!topic) { set.status = 404; return { message: "Discussion not found." }; } await CommunityComment.deleteMany({ topic: id }); return { message: "Discussion deleted." }; })
  .get("/comments", async () => ({ comments: await CommunityComment.find().populate("author", "fullName username email").populate("topic", "title").sort({ createdAt: -1 }).limit(250) }))
  .put("/comments/:id/status", async ({ params: { id }, body, set }) => { const status = (body as { status?: string }).status; if (!status || !["visible", "removed"].includes(status)) { set.status = 400; return { message: "Invalid moderation status." }; } const comment = await CommunityComment.findByIdAndUpdate(id, { status }, { new: true }); if (!comment) { set.status = 404; return { message: "Comment not found." }; } return { message: status === "removed" ? "Comment removed." : "Comment restored.", comment }; });

export default new Elysia({ prefix: "/community" }).use(publicCommunity).use(memberCommunity).use(adminCommunity);
