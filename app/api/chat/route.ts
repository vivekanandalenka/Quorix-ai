import { handle, requireUser, HttpError } from "@/lib/auth";
import { getOrCreateChat } from "@/lib/chatStore";
import {
  groqChat,
  LLMMessage,
  generateImage,
  detectImageRequest,
} from "@/lib/ai";
import { saveGeneratedImage } from "@/lib/imageStore"; // CHANGED
import LibraryImage from "@/models/LibraryImage";

export const maxDuration = 60;

const MAX_MESSAGE = 8000;
const MAX_TEXT_ATTACHMENT = 100_000;
const MAX_IMAGE_DATAURL = 5_500_000;

const SYSTEM = [
  "You are Quorix AI, a smart and friendly assistant inside a chat app.",
  "",
  "Reply style:",
  "- Write clean, well-structured Markdown. Use short ## headings for longer answers, **bold** only for key terms, numbered lists for steps, and tables for comparisons.",
  "- Put ALL code, commands and file contents inside fenced code blocks with a language tag, for example ```tsx or ```bash. Never write code as plain text.",
  "- Do not use decorative asterisks or raw HTML. Keep paragraphs short and easy to scan. A few relevant emojis are fine, but do not overuse them.",
  "- Reply in the same language the user writes in (English, Hindi or Hinglish).",
  "- Be accurate and direct: give the answer first, then a short explanation.",
  "- The app creates real images automatically when the user asks for a picture. Never draw ASCII art or SVG as a substitute for a picture. Only write SVG or ASCII if the user explicitly asks for that code.",
].join("\n");

export const POST = handle(async (req) => {
  const user = await requireUser(req);

  const {
    chatId,
    projectId,
    message,
    attachments = [],
    imageMode = false,
  } = await req.json();

  if (
    typeof message !== "string" ||
    !message.trim() ||
    message.length > MAX_MESSAGE
  ) {
    throw new HttpError(400, "Message is empty or too long");
  }

  const chat = await getOrCreateChat(user.uid, chatId, projectId);

  let prompt = message;
  const images: string[] = [];

  for (const a of attachments.slice(0, 4)) {
    if (a.kind === "text" && typeof a.content === "string") {
      prompt += `\n\n[Attached file: ${a.name}]\n${a.content.slice(
        0,
        MAX_TEXT_ATTACHMENT
      )}`;
    }

    if (a.kind === "image" && typeof a.dataUrl === "string") {
      if (a.dataUrl.length > MAX_IMAGE_DATAURL) {
        throw new HttpError(413, `${a.name} is too large`);
      }

      images.push(a.dataUrl);
    }
  }

  // Let the AI decide if this normal message is an image request.
  // Skipped for long messages, code blocks and messages with attachments.
  const imagePrompt =
    !imageMode &&
    images.length === 0 &&
    prompt === message &&
    message.length <= 400 &&
    !message.includes("```")
      ? await detectImageRequest(
          message,
          chat.messages.slice(-4).map((m: any) => ({
            role: m.role,
            content: m.content,
          }))
        )
      : null;

  const makeImage = imageMode || imagePrompt !== null;

  let reply = "";
  let imageUrl: string | undefined;

  // IMAGE GENERATION (from normal text)
  if (makeImage) {
    const finalPrompt = imagePrompt ?? prompt;

    // 1) Generate with Cloudflare Workers AI (FLUX, free)
    const imageBuffer = await generateImage(finalPrompt);

    // 2) CHANGED: store in MongoDB instead of Cloudflare Images
   const saved = await saveGeneratedImage(
  user.uid,
  imageBuffer,
  prompt,
  chatId
);

    imageUrl = saved.imageUrl;

    // 3) Save in the user's Library
    await LibraryImage.create({
      userId: user.uid,
      imageUrl: saved.imageUrl,
      publicId: saved.publicId,
      prompt: finalPrompt,
      chatId: chat._id,
    });

    reply = "Here is your image 🎨";
  } else {
    // NORMAL TEXT / VISION CHAT MODE
    const history: LLMMessage[] = chat.messages
      .slice(-20)
      .map((m: any) => ({
        role: m.role,
        content: m.content,
      }));

    const current: LLMMessage = images.length
      ? {
          role: "user",
          content: [
            { type: "text", text: prompt },
            ...images.map((url) => ({
              type: "image_url" as const,
              image_url: { url },
            })),
          ],
        }
      : {
          role: "user",
          content: prompt,
        };

    reply = await groqChat(
      [{ role: "system", content: SYSTEM }, ...history, current],
      images.length > 0
    );

    reply = reply || "Sorry, I couldn't generate a response.";
  }

  // Save user message
  chat.messages.push({
    role: "user",
    content: message,
    attachments: attachments.map((a: any) => ({
      name: a.name,
      type: a.kind,
    })),
  });

  // Save assistant response and generated image URL
  chat.messages.push({
    role: "assistant",
    content: reply,
    ...(imageUrl ? { imageUrl } : {}),
  });

  // Generate title for new chats
  if (chat.title === "New chat") {
    try {
      if (!makeImage) {
        const title = await groqChat([
          {
            role: "system",
            content:
              "Write a 3-5 word title for this conversation. Reply with the title only.",
          },
          {
            role: "user",
            content: message.slice(0, 500),
          },
        ]);

        chat.title =
          title.trim().replace(/^["']|["']$/g, "").slice(0, 60) ||
          message.slice(0, 40);
      } else {
        chat.title = message.slice(0, 40);
      }
    } catch {
      chat.title = message.slice(0, 40);
    }
  }

  await chat.save();

  return {
    success: true,
    chat,
    reply,
    imageUrl: imageUrl || null,
  };
});