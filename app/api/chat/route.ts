import { handle, requireUser, HttpError } from "@/lib/auth";
import { getOrCreateChat } from "@/lib/chatStore";
import { groqChat, LLMMessage, generateImage } from "@/lib/ai";
import { detectIntent } from "@/lib/intent"; // CHANGED: decides image / pdf / normal chat
import { saveGeneratedImage, saveGeneratedFile } from "@/lib/imageStore";
import { markdownToPdf, pdfFileName } from "@/lib/pdf"; // ADDED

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
  "- The app creates real images and real PDF files automatically when the user asks for them. Never draw ASCII art or SVG as a substitute for a picture, and never write code to create a PDF unless the user explicitly asks for that code.",
].join("\n");

// ADDED: instructions for writing the text of a PDF document
const DOC_SYSTEM = [
  "You write complete, well-organised documents that will be turned into a PDF file.",
  "Output ONLY the document in Markdown: start with one # title, then ## sections.",
  "Use short paragraphs, bullet lists, numbered lists and tables where they help. Put code in fenced code blocks.",
  "No introduction like 'Here is your document' and no closing remarks. Do not use emojis.",
  "Write in the language the user writes in, but only with Latin letters (English or Hinglish). Never use Hindi or Devanagari script.",
  "Make it detailed but easy to read: about 1 to 3 pages unless the user asks for a different length.",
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

  // Let the AI decide: image, PDF, or a normal chat reply.
  // Skipped for long messages, code blocks and messages with attachments.
 const asksForPdf =
  /\bpdf\b/i.test(message) &&
  /\b(create|make|generate|download|export|convert|prepare|build)\b/i.test(
    message
  );
const intent =
  !imageMode &&
  images.length === 0 &&
  prompt === message
    ? asksForPdf
      ? {
          type: "pdf" as const,
          title:
            message.match(/^#\s+(.+)$/m)?.[1]?.trim() ||
            "Quorix AI Document",
          fromPrevious: false,
        }
      : message.length <= 400 && !message.includes("```")
        ? await detectIntent(
            message,
            chat.messages.slice(-4).map((m: any) => ({
              role: m.role,
              content: m.content,
            }))
          )
        : null
    : null;

  const makeImage = imageMode || intent?.type === "image";
  const makePdf = !makeImage && intent?.type === "pdf";

  let reply = "";
  let imageUrl: string | undefined;
  let fileUrl: string | undefined;
  let fileName: string | undefined;

  if (makeImage) {
    // IMAGE GENERATION (from normal text)
    const finalPrompt = intent?.type === "image" ? intent.prompt : prompt;

    const imageBuffer = await generateImage(finalPrompt);

    const saved = await saveGeneratedImage(
      user.uid,
      imageBuffer,
      finalPrompt,
      chat._id
    );

    imageUrl = saved.imageUrl;
    reply = "Here is your image 🎨";
} else if (makePdf) {
    // ADDED: PDF CREATION (from normal text)
    let markdown = "";

    // "is answer ka pdf bana do": use the previous answer as it is
    if (intent.fromPrevious) {
      const previous = [...chat.messages]
        .reverse()
        .find(
          (m: any) =>
            m.role === "assistant" && m.content && !m.imageUrl && !m.fileUrl
        );

      markdown = previous?.content ?? "";
    }

    // otherwise let the AI write the document
    if (!markdown.trim()) {
      const history: LLMMessage[] = chat.messages
        .slice(-6)
        .map((m: any) => ({ role: m.role, content: m.content }));

      markdown = await groqChat(
        [
          { role: "system", content: DOC_SYSTEM },
          ...history,
          { role: "user", content: message },
        ],
        false,
        { temperature: 0.5, maxTokens: 4096 }
      );
    }

    if (!markdown.trim()) {
      throw new HttpError(502, "Could not write the document. Please try again.");
    }

    const pdfBytes = await markdownToPdf(markdown, intent.title);
    const name = pdfFileName(intent.title);

    const saved = await saveGeneratedFile(
      user.uid,
      pdfBytes,
      "application/pdf",
      name
    );

    fileUrl = saved.fileUrl;
    fileName = name;
    reply = "Your PDF is ready 📄";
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

  // Save assistant response (with the image or PDF link, if any)
  chat.messages.push({
    role: "assistant",
    content: reply,
    ...(imageUrl ? { imageUrl } : {}),
    ...(fileUrl ? { fileUrl, fileName } : {}),
  });

  // Generate title for new chats
  if (chat.title === "New chat") {
    try {
      if (!makeImage && !makePdf) {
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
    fileUrl: fileUrl || null,
  };
});