import { connectDB } from "@/lib/mongodb";
import ImageFile from "@/models/ImageFile";

type Ctx = { params: Promise<{ publicId: string }> };

// Serves a stored image. Works inside <img src="...">.
export async function GET(_req: Request, ctx: Ctx) {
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

  return new Response(body, {
    headers: {
      "Content-Type": file.contentType || "image/jpeg",
      "Content-Length": String(body.length),
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}