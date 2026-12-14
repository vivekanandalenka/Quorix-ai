import { Schema, model, models } from "mongoose";

// Stores generated files (images and PDFs) as bytes in MongoDB
const ImageFileSchema = new Schema(
  {
    publicId: { type: String, required: true, unique: true }, // random id used in the file URL
    userId: { type: String, required: true, index: true },
    contentType: { type: String, default: "image/jpeg" },
    fileName: { type: String, default: "" }, // ADDED: used for PDF downloads
    data: { type: Buffer, required: true },
  },
  { timestamps: true }
);

export default models.ImageFile || model("ImageFile", ImageFileSchema);