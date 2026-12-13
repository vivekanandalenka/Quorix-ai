import { Schema, model, models } from "mongoose";

// Stores the generated image bytes in MongoDB (free, no Cloudflare Images needed)
const ImageFileSchema = new Schema(
  {
    publicId: { type: String, required: true, unique: true }, // random id used in the image URL
    userId: { type: String, required: true, index: true },
    contentType: { type: String, default: "image/jpeg" },
    data: { type: Buffer, required: true },
  },
  { timestamps: true }
);

export default models.ImageFile || model("ImageFile", ImageFileSchema);