import { groqChat } from "./ai";

// What the user wants from a normal chat message
export type Intent =
  | { type: "image"; prompt: string }
  | { type: "pdf"; title: string; fromPrevious: boolean };

const ROUTER_PROMPT = [
  "You classify the user's latest message in a chat app. Reply with ONLY one JSON object and nothing else.",
  "",
  "1) IMAGE: the user wants a new picture created (image, photo, illustration, logo, poster, wallpaper, painting, avatar). The message can be in any language, including Hindi or Hinglish (for example 'tree ki image banao', 'draw a cat').",
  '   Reply: {"intent":"image","prompt":"a vivid English prompt for an image model: subject, style, lighting, colors, composition, max 60 words"}',
  "",
  "2) PDF: the user wants you to create, give, make, export or download a PDF file or a document (for example 'give me a pdf of python notes', 'is answer ka pdf bana do', 'resume pdf', 'make this a pdf', 'pdf me do').",
  '   Reply: {"intent":"pdf","title":"short document title, max 8 words","from_previous":true or false}',
  "   from_previous is true ONLY when the user wants the assistant's previous answer turned into a PDF (words like this, above, isko, ye, uska) and names no new topic.",
  "",
  '3) Everything else is a normal chat message. Reply: {"intent":"chat"}',
  "Questions about HOW to create pdfs or images with code or libraries (for example 'python code to make a pdf', 'react pdf library'), explanations, writing text and writing code are normal chat.",
  "Use the recent conversation to understand short follow-ups.",
].join("\n");

export async function detectIntent(
  message: string,
  recent: { role: string; content: string }[] = []
): Promise<Intent | null> {
  try {
    const context = recent
      .slice(-4)
      .map((m) => `${m.role}: ${String(m.content).slice(0, 300)}`)
      .join("\n");

    const raw = await groqChat(
      [
        { role: "system", content: ROUTER_PROMPT },
        {
          role: "user",
          content: `${
            context ? `Recent conversation:\n${context}\n\n` : ""
          }Latest user message:\n${message}`,
        },
      ],
      false,
      { temperature: 0, maxTokens: 800 }
    );

    const match = raw.match(/\{[\s\S]*\}/);

    if (!match) return null;

    const parsed = JSON.parse(match[0]);

    if (
      parsed?.intent === "image" &&
      typeof parsed.prompt === "string" &&
      parsed.prompt.trim()
    ) {
      return { type: "image", prompt: parsed.prompt.trim().slice(0, 1000) };
    }

    if (parsed?.intent === "pdf") {
      const title =
        typeof parsed.title === "string" && parsed.title.trim()
          ? parsed.title.trim().slice(0, 80)
          : "Document";

      return { type: "pdf", title, fromPrevious: parsed.from_previous === true };
    }

    return null;
  } catch (error) {
    // If detection fails, continue as a normal text chat
    console.error("Intent detection failed:", error);
    return null;
  }
}