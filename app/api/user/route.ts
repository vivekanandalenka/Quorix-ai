import { handle, requireUser } from "@/lib/auth";

export const GET = handle(async (req) => {
  const u = await requireUser(req);
  return { uid: u.uid, email: u.email, name: u.name, photoURL: u.photoURL };
});
