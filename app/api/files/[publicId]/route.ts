import { connectDB } from "@/lib/mongodb";
import ImageFile from "@/models/ImageFile";

type Ctx = { params: Promise<{ publicId: string }> };

// Serves a stored file (image or PDF). Works inside <img src> and as a download link.
export async function GET(req: Request, ctx: Ctx) {
  const { publicId } = await ctx.params;

  // ids are 32 hex characters
  if (!/^[a-f0-9]{32}$/.test(publicId)) {
    return new Response("Not found", { status: 404 });
  }

  await connectDB();

  const file = await ImageFile.findOne({ publicId });

  if (!file) {
    return new Response("Not found", { status: 404 });
  }

  const body = new Uint8Array(file.data as Buffer);

  const headers: Record<string, string> = {
    "Content-Type": file.contentType || "image/jpeg",
    "Content-Length": String(body.length),
    "Cache-Control": "public, max-age=31536000, immutable",
  };

  // ADDED: PDFs open in the browser, or download when ?download=1 is used
  const isPdf = file.contentType === "application/pdf";
  const download = new URL(req.url).searchParams.get("download") === "1";

  if (isPdf || download) {
    const safeName = String(file.fileName || "document.pdf").replace(/[^\w.\- ]/g, "_");

    headers["Content-Disposition"] = `${download ? "attachment" : "inline"}; filename="${safeName}"`;
  }

  return new Response(body, { headers });
}