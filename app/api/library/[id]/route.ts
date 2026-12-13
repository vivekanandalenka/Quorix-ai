import { isValidObjectId } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { handle, requireUser, HttpError } from "@/lib/auth";
import { deleteFromCloudflareImages } from "@/lib/ai";
import LibraryImage from "@/models/LibraryImage";

type Ctx = { params: Promise<{ id: string }> };

export const DELETE = handle<Ctx>(async (req, ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  if (!isValidObjectId(id)) throw new HttpError(400, "Invalid id");
  await connectDB();
  const img = await LibraryImage.findOne({ _id: id, userId: user.uid });
  if (!img) throw new HttpError(404, "Image not found");
  await deleteFromCloudflareImages(img.publicId);
  await img.deleteOne();
  return { ok: true };
});
