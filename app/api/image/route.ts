import {
  handle,
  requireUser,
  HttpError,
} from "@/lib/auth";
import { getOrCreateChat } from "@/lib/chatStore";
import { generateImage } from "@/lib/ai";
import { saveGeneratedImage } from "@/lib/imageStore"; // CHANGED
import LibraryImage from "@/models/LibraryImage";

export const maxDuration = 60;

export const POST = handle(async (req) => {
  const user = await requireUser(req);

  const { chatId, projectId, prompt } = await req.json();

  // Validate prompt
  if (
    typeof prompt !== "string" ||
    !prompt.trim() ||
    prompt.trim().length > 1000
  ) {
    throw new HttpError(
      400,
      "Please enter a valid image prompt."
    );
  }

  const cleanPrompt = prompt.trim();

  // Get or create chat
  const chat = await getOrCreateChat(
    user.uid,
    chatId,
    projectId
  );

  // Generate image with Cloudflare FLUX (free)
  const imageBytes = await generateImage(cleanPrompt);

  if (!imageBytes || imageBytes.length === 0) {
    throw new HttpError(
      502,
      "Image generation returned an empty image."
    );
  }

  // CHANGED: store in MongoDB instead of Cloudflare Images
  const { publicId, imageUrl } = await saveGeneratedImage(
  user.uid,
  imageBytes,
  prompt
);

  // Save image in user's library
  await LibraryImage.create({
    userId: user.uid,
    imageUrl,
    publicId,
    prompt: cleanPrompt,
    chatId: chat._id,
  });

  // Save messages in the chat
  chat.messages.push({
    role: "user",
    content: `🎨 Generate image: ${cleanPrompt}`,
  });

  chat.messages.push({
    role: "assistant",
    content: "Here is your generated image!",
    imageUrl,
  });

  // Set chat title
  if (chat.title === "New chat") {
    chat.title = cleanPrompt.slice(0, 40);
  }

  await chat.save();

  return {
    chat,
  };
});