import { isValidObjectId } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { handle, requireUser } from "@/lib/auth";
import Chat from "@/models/Chat";

// List chats – optionally filtered by project
export const GET = handle(async (req) => {
  const user = await requireUser(req);

  await connectDB();

  const projectId = new URL(req.url).searchParams.get("projectId");

  const filter: any = {
    userId: user.uid,
  };

  if (projectId) {
    if (!isValidObjectId(projectId)) {
      throw new Error("Invalid project ID");
    }

    filter.projectId = projectId;
  }

  const chats = await Chat.find(filter)
    .select("title isPinned projectId updatedAt")
    .sort({ updatedAt: -1 })
    .limit(200)
    .lean();

  return { chats };
});