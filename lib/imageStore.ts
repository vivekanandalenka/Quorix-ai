import crypto from "crypto";
import ImageFile from "@/models/ImageFile";
import LibraryImage from "@/models/LibraryImage";

// Detect the real image type from the first bytes
function detectContentType(bytes: Buffer): string {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "image/jpeg";
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return "image/png";
  if (bytes.subarray(0, 4).toString("ascii") === "RIFF") return "image/webp";
  return "image/jpeg";
}

// Saves a generated image in MongoDB AND in the user's Library
export async function saveGeneratedImage(
  userId: string,
  bytes: Buffer,
  prompt: string,
  chatId?: any
) {
  // 128-bit random id: the link cannot be guessed
  const publicId = crypto.randomBytes(16).toString("hex");
  const imageUrl = `/api/files/${publicId}`;

  // 1) the image bytes
  await ImageFile.create({
    publicId,
    userId,
    contentType: detectContentType(bytes),
    data: bytes,
  });

  // 2) the Library entry (every generated image goes here automatically)
  await LibraryImage.create({
    userId,
    imageUrl,
    publicId,
    prompt,
    chatId,
  });

  return { publicId, imageUrl };
}

// ADDED: saves any other generated file (for example a PDF). Not added to the image Library.
export async function saveGeneratedFile(
  userId: string,
  bytes: Buffer,
  contentType: string,
  fileName: string
) {
  const publicId = crypto.randomBytes(16).toString("hex");

  await ImageFile.create({
    publicId,
    userId,
    contentType,
    fileName,
    data: bytes,
  });

  return { publicId, fileUrl: `/api/files/${publicId}` };
}