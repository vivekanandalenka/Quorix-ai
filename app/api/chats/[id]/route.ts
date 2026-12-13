import { isValidObjectId } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { handle, requireUser, HttpError } from "@/lib/auth";
import Chat from "@/models/Chat";

type Ctx = { params: Promise<{ id: string }> };

async function findOwned(req: Request, ctx: Ctx) {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  if (!isValidObjectId(id)) throw new HttpError(400, "Invalid id");
  await connectDB();
  return { user, id };
}

export const GET = handle<Ctx>(async (req, ctx) => {
  const { user, id } = await findOwned(req, ctx);
  const chat = await Chat.findOne({ _id: id, userId: user.uid }).lean();
  if (!chat) throw new HttpError(404, "Chat not found");
  return { chat };
});

// Rename / pin / move to project (whitelisted fields only)
export const PATCH = handle<Ctx>(async (req, ctx) => {
  const { user, id } = await findOwned(req, ctx);
  const body = await req.json();
  const update: any = {};
  if (typeof body.title === "string" && body.title.trim()) update.title = body.title.trim().slice(0, 80);
  if (typeof body.isPinned === "boolean") update.isPinned = body.isPinned;
  if ("projectId" in body) update.projectId = body.projectId && isValidObjectId(body.projectId) ? body.projectId : null;
  const chat = await Chat.findOneAndUpdate({ _id: id, userId: user.uid }, update, { new: true }).select("title isPinned projectId updatedAt");
  if (!chat) throw new HttpError(404, "Chat not found");
  return { chat };
});

export const DELETE = handle<Ctx>(async (req, ctx) => {
  const { user, id } = await findOwned(req, ctx);
  const r = await Chat.deleteOne({ _id: id, userId: user.uid });
  if (!r.deletedCount) throw new HttpError(404, "Chat not found");
  return { ok: true };
});
