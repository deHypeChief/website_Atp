import Elysia from "elysia";
import { isAdmin_Authenticated } from "../../middleware/isAdminAuth";
import { isUser_Authenticated } from "../../middleware/isUserAuth";
import Engagement from "./model";
import mongoose from "mongoose";
import { hit } from "../../lib/rateLimit";

const publicEngagement = new Elysia()
  .get("/", async ({ query }) => {
    const participantId = ((query as { participantId?: string }).participantId || "").trim().slice(0, 128);
    const items = await Engagement.find({ status: { $in: ["published", "closed"] } })
      .select("-options.isCorrect")
      .populate("author", "fullName username picture")
      .sort({ featured: -1, createdAt: -1 })
      .lean();
    return {
      items: items.map(({ participants = [], ...item }) => ({
        ...item,
        hasResponded: Boolean(participantId && participants.includes(participantId)),
      })),
    };
  });

const memberEngagement = new Elysia()
  .use(isUser_Authenticated)
  // Voting is a member action. Guests still read every question and its running tally on
  // the public clubhouse, but casting an answer needs a player account.
  .post("/:id/respond", async ({ params: { id }, body, user, set }) => {
    // One answer per account, counted in a single step so two quick taps can't vote twice.
    const voter = String(user._id);
    const optionId = String((body as { optionId?: string }).optionId || "");
    if (!mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(optionId)) { set.status = 400; return { message: "Choose an answer before continuing." }; }
    const current: any = await Engagement.findOne({ _id: id, status: "published" }).select("closesAt participants options._id").lean();
    if (!current) { set.status = 404; return { message: "This question is no longer available." }; }
    if (current.closesAt && new Date(current.closesAt).getTime() < Date.now()) { set.status = 409; return { message: "This question has closed." }; }
    if ((current.participants || []).includes(voter)) { set.status = 409; return { message: "You have already answered this question." }; }
    if (!current.options.some((o: any) => String(o._id) === optionId)) { set.status = 400; return { message: "That answer is not available." }; }
    const item: any = await Engagement.findOneAndUpdate(
      { _id: id, status: "published", participants: { $ne: voter }, "options._id": optionId },
      { $inc: { "options.$.votes": 1, totalResponses: 1 }, $push: { participants: voter } },
      { new: true },
    );
    if (!item) { set.status = 409; return { message: "You have already answered this question." }; }
    const option = item.options.id(optionId);
    return {
      message: item.kind === "quiz" ? (option.isCorrect ? "Correct answer." : "Answer recorded.") : "Vote recorded.",
      result: { selectedOptionId: optionId, correctOptionId: item.kind === "quiz" ? item.options.find((entry: any) => entry.isCorrect)?._id : undefined, explanation: item.explanation, options: item.options.map((entry: any) => ({ _id: entry._id, label: entry.label, votes: entry.votes })), totalResponses: item.totalResponses },
    };
  })
  .post("/", async ({ body, user, set }) => {
    const payload = body as { question?: string; options?: Array<{ label?: string }> };
    const question = payload.question?.trim();
    const options = (payload.options || []).map(option => ({ label: option.label?.trim() })).filter(option => option.label);
    if (!question || question.length > 220) { set.status = 400; return { message: "Add a poll question under 220 characters." }; }
    if (options.length < 2 || options.length > 6) { set.status = 400; return { message: "A poll needs between two and six options." }; }
    if (options.some(option => String(option.label).length > 120)) { set.status = 400; return { message: "Keep each option under 120 characters." }; }
    if (!hit(`poll:${user._id}`, 3, 24 * 60 * 60_000).ok) { set.status = 429; return { message: "You can start up to 3 polls a day. Try again tomorrow." }; }
    const item = await Engagement.create({ author: user._id, kind: "poll", question, kicker: "Member poll", options, status: "published" });
    await item.populate("author", "fullName username picture");
    set.status = 201; return { message: "Poll published.", item };
  });

/** The fields an admin may set on a question; vote counts and voters are never set by hand. */
function engagementFields(body: any) {
  const out: Record<string, unknown> = {};
  for (const key of ["kind", "question", "kicker", "explanation", "status", "featured", "closesAt"]) if (body && key in body) out[key] = body[key];
  if (Array.isArray(body?.options)) out.options = body.options.map((o: any) => ({ ...(o?._id ? { _id: o._id } : {}), label: String(o?.label || "").trim(), isCorrect: Boolean(o?.isCorrect), votes: Math.max(0, Number(o?.votes) || 0) }));
  return out;
}

const adminEngagement = new Elysia({ prefix: "/admin" })
  .use(isAdmin_Authenticated)
  .get("/", async () => ({ items: await Engagement.find().select("-participants").sort({ createdAt: -1 }) }))
  .post("/", async ({ body, set }) => {
    const payload = body as any;
    if (payload.kind === "quiz" && payload.options?.filter((option: any) => option.isCorrect).length !== 1) { set.status = 400; return { message: "A quiz needs exactly one correct answer." }; }
    try { const item = await Engagement.create(engagementFields(payload)); set.status = 201; return { message: "Question created.", item }; }
    catch { set.status = 400; return { message: "Check the question and answer options." }; }
  })
  .put("/:id", async ({ params: { id }, body, set }) => {
    const payload = body as any;
    if (payload.kind === "quiz" && payload.options?.filter((option: any) => option.isCorrect).length !== 1) { set.status = 400; return { message: "A quiz needs exactly one correct answer." }; }
    try { const item = await Engagement.findByIdAndUpdate(id, engagementFields(payload), { new: true, runValidators: true }); if (!item) { set.status = 404; return { message: "Question not found." }; } return { message: "Question updated.", item }; }
    catch { set.status = 400; return { message: "Question could not be updated." }; }
  })
  .delete("/:id", async ({ params: { id }, set }) => { const item = await Engagement.findByIdAndDelete(id); if (!item) { set.status = 404; return { message: "Question not found." }; } return { message: "Question deleted." }; });

export default new Elysia({ prefix: "/engagement" }).use(publicEngagement).use(memberEngagement).use(adminEngagement);
