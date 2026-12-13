import { HttpError } from "./auth";

type Part =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

export type LLMMessage = {
  role: "system" | "user" | "assistant";
  content: string | Part[];
};

const CF = () =>
  `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}`;

const cfHeaders = () => ({
  Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`,
});

// Reads Cloudflare's own error message so we can show the real reason
function cloudflareReason(data: any): string {
  const message = data?.errors?.[0]?.message;
  return typeof message === "string" && message ? `: ${message}` : "";
}

function cloudflareHint(status: number): string {
  return status === 401 || status === 403
    ? " (check CLOUDFLARE_API_TOKEN permissions: Workers AI and Images)"
    : "";
}

// TEXT AI - GROQ
// CHANGED: optional temperature / maxTokens
export async function groqChat(
  messages: LLMMessage[],
  vision = false,
  options: { temperature?: number; maxTokens?: number } = {}
): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY;

  if (!apiKey) {
    throw new HttpError(500, "GROQ_API_KEY is missing in .env.local");
  }

  const model = vision
    ? process.env.GROQ_VISION_MODEL || "openai/gpt-oss-120b"
    : process.env.GROQ_TEXT_MODEL || "openai/gpt-oss-120b";

  const res = await fetch(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: options.temperature ?? 0.7,
        // More room, because reasoning models also spend tokens thinking
        max_tokens: options.maxTokens ?? 4096,
        // Keeps gpt-oss thinking short so the full answer fits
        ...(model.includes("gpt-oss")
          ? { reasoning_effort: "low" }
          : {}),
      }),
    }
  );

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    console.error("Groq API Error:", data);

    throw new HttpError(
      502,
      `Groq API error (${res.status}): ${
        data?.error?.message || "Request failed"
      }`
    );
  }

  return data.choices?.[0]?.message?.content ?? "";
}

// ADDED: decides if a normal chat message is a request to create an image.
// Returns a ready-to-use English image prompt, or null for a normal chat reply.
const IMAGE_ROUTER_PROMPT = [
  "You decide whether the user's latest message asks you to CREATE, GENERATE or DRAW a new picture (image, photo, illustration, logo, poster, wallpaper, painting, avatar, etc.).",
  "The message can be in any language, including Hindi or Hinglish (for example: 'tree ki image banao', 'ek sunset banao', 'draw a cat').",
  "Short requests that only name a thing to draw, such as 'a red car' right after the assistant offered to create an image, also count.",
  "These are NOT image requests: questions about code, explanations, text writing, asking how to make or draw something, or requests for ASCII art / SVG code.",
  "If it IS an image request, write a vivid English prompt for an image model: subject, style, lighting, colors and composition, at most 60 words, keeping the user's intent. Use the recent conversation if the user says things like 'make it blue' or 'one more'.",
  'Reply with ONLY one JSON object and nothing else: {"image": true, "prompt": "..."} or {"image": false}.',
].join("\n");

export async function detectImageRequest(
  message: string,
  recent: { role: string; content: string }[] = []
): Promise<string | null> {
  try {
    const context = recent
      .slice(-4)
      .map((m) => `${m.role}: ${String(m.content).slice(0, 300)}`)
      .join("\n");

    const raw = await groqChat(
      [
        { role: "system", content: IMAGE_ROUTER_PROMPT },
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
      parsed?.image === true &&
      typeof parsed.prompt === "string" &&
      parsed.prompt.trim()
    ) {
      return parsed.prompt.trim().slice(0, 1000);
    }

    return null;
  } catch (error) {
    // If detection fails, just continue as a normal text chat
    console.error("Image intent detection failed:", error);
    return null;
  }
}

// IMAGE GENERATION - CLOUDFLARE FLUX
export async function generateImage(prompt: string): Promise<Buffer> {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const apiToken = process.env.CLOUDFLARE_API_TOKEN;

  if (!accountId || !apiToken) {
  throw new HttpError(
    500,
    "Cloudflare credentials are missing in .env.local"
  );
}

// DEBUG: Check Cloudflare configuration
console.log("Cloudflare Images configuration:", {
  accountIdExists: Boolean(accountId),
  tokenExists: Boolean(apiToken),
  accountIdLength: accountId?.length,
  tokenLength: apiToken?.length,
});

  const model =
    process.env.CLOUDFLARE_FLUX_MODEL ||
    "@cf/black-forest-labs/flux-1-schnell";

  const res = await fetch(`${CF()}/ai/run/${model}`, {
    method: "POST",
    headers: {
      ...cfHeaders(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      prompt,
      steps: 4,
    }),
  });

  console.log("Cloudflare image status:", res.status);
  console.log(
    "Cloudflare image content type:",
    res.headers.get("content-type")
  );

  if (!res.ok) {
    const errorText = await res.text();
    console.error("Cloudflare image error:", errorText);

    let data: any = {};

    try {
      data = JSON.parse(errorText);
    } catch {
      // not JSON, ignore
    }

    throw new HttpError(
      502,
      `Image generation failed (${res.status})${cloudflareReason(
        data
      )}${cloudflareHint(res.status)}`
    );
  }

  const contentType = res.headers.get("content-type") || "";

  // Some image endpoints can return image bytes directly.
  if (contentType.startsWith("image/")) {
    const arrayBuffer = await res.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  // FLUX REST API normally returns JSON containing result.image.
  const data = await res.json();

  const base64Image =
    data?.result?.image ||
    data?.image;

  if (typeof base64Image !== "string" || !base64Image.length) {
    console.error("Cloudflare response:", data);

    throw new HttpError(
      502,
      "Cloudflare returned no generated image. Check the server logs."
    );
  }

  return Buffer.from(base64Image, "base64");
}

// UPLOAD GENERATED IMAGE TO CLOUDFLARE IMAGES
export async function uploadToCloudflareImages(
  bytes: Buffer,
  filename: string
) {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const apiToken = process.env.CLOUDFLARE_API_TOKEN;

  if (!accountId || !apiToken) {
    throw new HttpError(
      500,
      "Cloudflare credentials are missing in .env.local"
    );
  }

  const form = new FormData();

  form.append(
    "file",
    new Blob([new Uint8Array(bytes)], { type: "image/jpeg" }),
    filename
  );

  const res = await fetch(`${CF()}/images/v1`, {
    method: "POST",
    headers: cfHeaders(),
    body: form,
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok || !data.success) {
    console.error("Cloudflare Images upload error:", data);

    throw new HttpError(
      502,
      `Cloudflare image upload failed (${res.status})${cloudflareReason(
        data
      )}${cloudflareHint(res.status)}`
    );
  }

  const publicId = data.result?.id;
  const imageUrl = data.result?.variants?.[0];

  if (!publicId || !imageUrl) {
    throw new HttpError(
      502,
      "Cloudflare did not return a valid image URL"
    );
  }

  return {
    publicId,
    imageUrl,
  };
}

// DELETE IMAGE FROM CLOUDFLARE
export async function deleteFromCloudflareImages(
  publicId: string
) {
  const res = await fetch(
    `${CF()}/images/v1/${publicId}`,
    {
      method: "DELETE",
      headers: cfHeaders(),
    }
  );

  if (!res.ok) {
    console.error("Cloudflare image deletion failed:", await res.text());
  }
}