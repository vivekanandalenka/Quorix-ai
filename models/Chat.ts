
import { Schema, model, models } from "mongoose";

const MessageSchema = new Schema(
  {
    role: {
      type: String,
      enum: ["user", "assistant"],
      required: true,
    },
    content: {
      type: String,
      default: "",
    },
    imageUrl: {
      type: String,
      default: undefined,
    },
    attachments: [
      {
        name: String,
        type: String,
      },
    ],
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

const ChatSchema = new Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true,
    },
    title: {
      type: String,
      default: "New chat",
    },
    messages: [MessageSchema],
    isPinned: {
      type: Boolean,
      default: false,
    },
    projectId: {
      type: Schema.Types.ObjectId,
      ref: "Project",
      default: null,
    },
  },
  { timestamps: true }
);

export default models.Chat || model("Chat", ChatSchema);
