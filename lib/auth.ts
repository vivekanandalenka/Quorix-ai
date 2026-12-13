
import { NextResponse } from "next/server";
import { adminAuth } from "./firebaseAdmin";
import { connectDB } from "./mongodb";
import User from "@/models/User";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Verifies the Firebase ID token and returns the user. */
export async function requireUser(req: Request) {
  const header = req.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ")
    ? header.slice(7)
    : "";

  if (!token) {
    throw new HttpError(401, "Unauthorized");
  }

  let decoded;

  try {
    decoded = await adminAuth.verifyIdToken(token);
  } catch {
    throw new HttpError(401, "Invalid or expired token");
  }

  await connectDB();

  const user = await User.findOne({ uid: decoded.uid });

  if (user) {
    user.email = decoded.email || user.email;
    user.name = decoded.name || user.name;
    user.photoURL = decoded.picture || user.photoURL;

    await user.save();
    return user;
  }

  // Check whether this email already belongs to another UID.
  const normalizedEmail = decoded.email?.trim().toLowerCase();

  const existingEmailUser = normalizedEmail
    ? await User.findOne({ email: normalizedEmail })
    : null;

  if (existingEmailUser) {
    throw new HttpError(
      409,
      "This email is already linked to another account. Please check your existing user account."
    );
  }

  try {
    return await User.create({
      uid: decoded.uid,
      email: normalizedEmail,
      name: decoded.name,
      photoURL: decoded.picture,
    });
  } catch (error: any) {
    // Handle duplicate key errors caused by simultaneous requests.
    if (error.code === 11000) {
      const existingUser = await User.findOne({
        uid: decoded.uid,
      });

      if (existingUser) {
        return existingUser;
      }

      const emailUser = normalizedEmail
        ? await User.findOne({ email: normalizedEmail })
        : null;

      if (emailUser) {
        throw new HttpError(
          409,
          "This email is already linked to another account."
        );
      }
    }

    throw error;
  }
}

/** Wraps a route handler with uniform error handling. */
export function handle<C = unknown>(
  fn: (req: Request, ctx: C) => Promise<Response | object>
) {
  return async (req: Request, ctx: C) => {
    try {
      const out = await fn(req, ctx);

      return out instanceof Response
        ? out
        : NextResponse.json(out);
    } catch (e: any) {
      const status = e instanceof HttpError ? e.status : 500;

      if (status === 500) {
        console.error(e);
      }

      return NextResponse.json(
        {
          error:
            status === 500
              ? "Something went wrong"
              : e.message,
        },
        { status }
      );
    }
  };
}
