
import { handle, requireUser, HttpError } from "@/lib/auth";
import { getOrCreateChat } from "@/lib/chatStore";
import { groqChat, LLMMessage, generateImage } from "@/lib/ai";
import { detectIntent } from "@/lib/intent";
import { saveGeneratedImage, saveGeneratedFile } from "@/lib/imageStore";
import { markdownToPdf, pdfFileName } from "@/lib/pdf";

export const maxDuration = 60;

const MAX_MESSAGE = 8000;
const MAX_TEXT_ATTACHMENT = 100_000;
const MAX_IMAGE_DATAURL = 5_500_000;

const SYSTEM = [
  "You are Quorix AI, a smart and friendly assistant inside a chat app.",
  "",
  "Reply style:",
  "- Write clean, well-structured Markdown. Use short ## headings for longer answers, **bold** only for key points, numbered lists for steps, and tables for comparisons.",
  "- Put ALL code, commands and file contents inside fenced code blocks with a language tag, for example ```tsx or ```bash.",
  "- Do not use decorative asterisks or raw HTML.",
  "- Reply in the same language the user writes in (English, Hindi or Hinglish).",
  "- Be accurate and direct: give the answer first, then a short explanation.",
  "- The app creates real images and real PDF files automatically when the user asks for them. Never write code to create a PDF unless the user explicitly asks for that code.",
].join("\n");

const DOC_SYSTEM = [
  "You write complete, well-organised documents that will be converted into real PDF files.",
  "Output ONLY the document in Markdown.",
  "Start with one # title, followed by ## sections.",
  "Use short paragraphs, bullet lists, numbered lists and tables where useful.",
  "Put code examples inside fenced code blocks.",
  "Do not include an introduction or closing remarks outside the document.",
  "Write in the language the user writes in, using Latin letters.",
  "Make the document detailed but easy to read.",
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

  // Process attachments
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

  // Detect explicit PDF requests, including long messages and code blocks.
 const asksForPdf =
  /\b(pdf|document)\b/i.test(message) &&
  /\b(create|make|generate|download|export|convert|prepare|build|give|send|turn|save)\b/i.test(message);

  // Detect intent
  const intent =
    !imageMode && images.length === 0 && prompt === message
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
              chat.messages
  .slice(-4)
  .filter(
    (m: any) =>
      ["user", "assistant"].includes(m.role) &&
      typeof m.content === "string"
  )
  .map((m: any) => ({
    role: m.role,
    content: m.content,
  }))
            )
          : null
      : null;

  const makeImage = imageMode || intent?.type === "image";
  const makePdf = !makeImage && intent?.type === "pdf";

  console.log("QUORIX REQUEST DEBUG:", {
  message,
  asksForPdf,
  intent,
  makeImage,
  makePdf,
});

  let reply = "";
  let imageUrl: string | undefined;
  let fileUrl: string | undefined;
  let fileName: string | undefined;

  // ==========================================
  // IMAGE GENERATION
  // ==========================================

  if (makeImage) {
    const finalPrompt =
      intent?.type === "image" ? intent.prompt : prompt;

    const imageBuffer = await generateImage(finalPrompt);

    const saved = await saveGeneratedImage(
      user.uid,
      imageBuffer,
      finalPrompt,
      chat._id
    );

    imageUrl = saved.imageUrl;
    reply = "Here is your image 🎨";
  }

  // ==========================================
  // PDF GENERATION
  // ==========================================

  else if (makePdf) {
    let markdown = "";

    const pdfTitle =
      intent?.type === "pdf"
        ? intent.title
        : "Quorix AI Document";

    // Use previous assistant answer if requested
    if (intent?.type === "pdf" && intent.fromPrevious) {
      const previous = [...chat.messages]
        .reverse()
        .find(
          (m: any) =>
            m.role === "assistant" &&
            m.content &&
            !m.imageUrl &&
            !m.fileUrl
        );

      markdown = previous?.content ?? "";
    }

    // Generate document content without sending old chat history.
    if (!markdown.trim()) {
      markdown = await groqChat(
        [
          {
            role: "system",
            content: DOC_SYSTEM,
          },
          {
            role: "user",
            content: message.slice(0, 8000),
          },
        ],
        false,
        {
          temperature: 0.5,
          maxTokens: 1200,
        }
      );
    }

    if (!markdown.trim()) {
      throw new HttpError(
        502,
        "Could not write the document. Please try again."
      );
    }

    // Convert Markdown into an actual PDF
    const pdfBytes = await markdownToPdf(markdown, pdfTitle);
    const name = pdfFileName(pdfTitle);

    // Save PDF using existing storage
    const saved = await saveGeneratedFile(
      user.uid,
      pdfBytes,
      "application/pdf",
      name
    );

    fileUrl = saved.fileUrl;
    fileName = name;
    reply = "Your PDF is ready 📄";
  }

  // ==========================================
  // NORMAL TEXT / VISION CHAT
  // ==========================================

  else {
    const history: LLMMessage[] = chat.messages
  .slice(-20)
  .filter(
    (m: any) =>
      ["user", "assistant"].includes(m.role) &&
      typeof m.content === "string"
  )
  .map((m: any) => ({
    role: m.role,
    content: m.content,
  }));

    const current: LLMMessage = images.length
      ? {
          role: "user",
          content: [
            {
              type: "text",
              text: prompt,
            },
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

  // ==========================================
  // SAVE USER MESSAGE
  // ==========================================

  chat.messages.push({
    role: "user",
    content: message,
    attachments: attachments.map((a: any) => ({
      name: a.name,
      type: a.kind,
    })),
  });

  // ==========================================
  // SAVE ASSISTANT RESPONSE
  // ==========================================

  chat.messages.push({
    role: "assistant",
    content: reply,
    ...(imageUrl ? { imageUrl } : {}),
    ...(fileUrl ? { fileUrl, fileName } : {}),
  });

  // ==========================================
  // GENERATE CHAT TITLE
  // ==========================================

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

  // Save chat
  await chat.save();

  return {
    success: true,
    chat,
    reply,
    imageUrl: imageUrl || null,
    fileUrl: fileUrl || null,
  };
});
