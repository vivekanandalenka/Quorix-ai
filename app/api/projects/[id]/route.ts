
import { isValidObjectId } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { handle, requireUser, HttpError } from "@/lib/auth";
import Project from "@/models/Project";
import Chat from "@/models/Chat";

type Ctx = { params: Promise<{ id: string }> };

// GET: Fetch one project
export const GET = handle<Ctx>(async (req, ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;

  if (!isValidObjectId(id)) {
    throw new HttpError(400, "Invalid project id");
  }

  await connectDB();

  const project = await Project.findOne({
    _id: id,
    userId: user.uid,
  }).lean();

  if (!project) {
    throw new HttpError(404, "Project not found");
  }

  return { project };
});

// PATCH: Rename project
export const PATCH = handle<Ctx>(async (req, ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  const { name } = await req.json();

  if (!isValidObjectId(id)) {
    throw new HttpError(400, "Invalid project id");
  }

  if (typeof name !== "string" || !name.trim()) {
    throw new HttpError(400, "Project name required");
  }

  await connectDB();

  const project = await Project.findOneAndUpdate(
    {
      _id: id,
      userId: user.uid,
    },
    {
      name: name.trim().slice(0, 80),
    },
    {
      new: true,
      runValidators: true,
    }
  );

  if (!project) {
    throw new HttpError(404, "Project not found");
  }

  return { project };
});

// DELETE: Delete project and move its chats to no project
export const DELETE = handle<Ctx>(async (req, ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;

  if (!isValidObjectId(id)) {
    throw new HttpError(400, "Invalid project id");
  }

  await connectDB();

  const result = await Project.deleteOne({
    _id: id,
    userId: user.uid,
  });

  if (!result.deletedCount) {
    throw new HttpError(404, "Project not found");
  }

  await Chat.updateMany(
    {
      userId: user.uid,
      projectId: id,
    },
    {
      $set: { projectId: null },
    }
  );

  return { ok: true };
});
