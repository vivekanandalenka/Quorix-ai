import crypto from "crypto";
import { connectDB } from "@/lib/mongodb";
import { handle, requireUser } from "@/lib/auth";
import LibraryImage from "@/models/LibraryImage";
import Chat from "@/models/Chat";

// ADDED: adds images that exist in the user's chats but are missing in the Library
async function syncFromChats(userId: string) {
  const rows = await Chat.aggregate([
    { $match: { userId, "messages.imageUrl": { $exists: true } } },
    { $unwind: "$messages" },
    { $match: { "messages.imageUrl": { $exists: true, $ne: null } } },
    {
      $project: {
        _id: 0,
        chatId: "$_id",
        title: "$title",
        imageUrl: "$messages.imageUrl",
        createdAt: "$messages.createdAt",
      },
    },
  ]);

  if (rows.length === 0) return;

  const known = new Set<string>(
    await LibraryImage.find({ userId }).distinct("imageUrl")
  );

  const seen = new Set<string>();
  const docs: any[] = [];

  for (const row of rows) {
    const url = row.imageUrl;

    if (typeof url !== "string" || !url) continue;
    if (known.has(url) || seen.has(url)) continue;

    seen.add(url);

    const idFromUrl = /\/api\/files\/([a-f0-9]{32})/.exec(url)?.[1];

    docs.push({
      userId,
      imageUrl: url,
      publicId:
        idFromUrl ||
        crypto.createHash("sha1").update(url).digest("hex"),
      prompt: row.title || "",
      chatId: row.chatId,
      ...(row.createdAt ? { createdAt: row.createdAt } : {}),
    });
  }

  if (docs.length > 0) {
    await LibraryImage.insertMany(docs, { ordered: false });
  }
}

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  await connectDB();

  // A sync problem must never break the Library page
  try {
    await syncFromChats(user.uid);
  } catch (error) {
    console.error("Library sync failed:", error);
  }

  const images = await LibraryImage.find({ userId: user.uid })
    .sort({ createdAt: -1 })
    .lean();

  return { images, total: images.length };
});