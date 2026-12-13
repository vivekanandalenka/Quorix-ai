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
// CHANGED: now needs prompt and chatId, so the Library entry is created here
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

  // 2) ADDED: the Library entry (every generated image goes here automatically)
  await LibraryImage.create({
    userId,
    imageUrl,
    publicId,
    prompt,
    chatId,
  });

  return { publicId, imageUrl };
}