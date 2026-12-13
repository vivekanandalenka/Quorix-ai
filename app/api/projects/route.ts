import { connectDB } from "@/lib/mongodb";
import { handle, requireUser, HttpError } from "@/lib/auth";
import Project from "@/models/Project";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  await connectDB();
  return { projects: await Project.find({ userId: user.uid }).sort({ createdAt: -1 }).lean() };
});

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const { name } = await req.json();
  if (typeof name !== "string" || !name.trim()) throw new HttpError(400, "Project name required");
  await connectDB();
  return { project: await Project.create({ userId: user.uid, name: name.trim().slice(0, 80) }) };
});
