
import { isValidObjectId } from "mongoose";

import Chat from "@/models/Chat";
import Project from "@/models/Project";
import { HttpError } from "./auth";

/**
 * Returns an existing chat owned by the user,
 * or creates a new chat inside the selected project.
 */
export async function getOrCreateChat(
  userId: string,
  chatId?: string,
  projectId?: string | null
) {
  // Validate project ID and ownership
  let validProjectId: string | null = null;

  if (projectId) {
    if (!isValidObjectId(projectId)) {
      throw new HttpError(400, "Invalid project id");
    }

    const project = await Project.findOne({
      _id: projectId,
      userId,
    });

    if (!project) {
      throw new HttpError(404, "Project not found");
    }

    validProjectId = String(project._id);
  }

  // Existing chat
  if (chatId) {
    if (!isValidObjectId(chatId)) {
      throw new HttpError(400, "Invalid chat id");
    }

    const chat = await Chat.findOne({
      _id: chatId,
      userId,
    });

    if (!chat) {
      throw new HttpError(404, "Chat not found");
    }

    const existingProjectId = chat.projectId
      ? String(chat.projectId)
      : null;

    // Do not allow a chat to move between projects.
    if (existingProjectId !== validProjectId) {
      throw new HttpError(
        403,
        "This chat does not belong to the selected project"
      );
    }

    return chat;
  }

  // Create new chat
  return Chat.create({
    userId,
    projectId: validProjectId,
  });
}
