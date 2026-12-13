import { Schema, model, models } from "mongoose";

const LibraryImageSchema = new Schema(
  {
    userId: { type: String, required: true, index: true },
    imageUrl: { type: String, required: true },
    publicId: { type: String, required: true }, // Cloudflare Images id (needed for deletion)
    prompt: { type: String, default: "" },
    chatId: { type: Schema.Types.ObjectId, ref: "Chat" },
  },
  { timestamps: true }
);
export default models.LibraryImage || model("LibraryImage", LibraryImageSchema);
