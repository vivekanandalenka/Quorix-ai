
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();

const privateKey = process.env.FIREBASE_PRIVATE_KEY
  ?.replace(/\\n/g, "\n")
  .trim();

if (!projectId) {
  throw new Error("FIREBASE_PROJECT_ID is missing in environment variables.");
}

if (!clientEmail) {
  throw new Error("FIREBASE_CLIENT_EMAIL is missing in environment variables.");
}

if (!privateKey) {
  throw new Error("FIREBASE_PRIVATE_KEY is missing in environment variables.");
}

const app =
  getApps()[0] ??
  initializeApp({
    credential: cert({
      projectId,
      clientEmail,
      privateKey,
    }),
  });

export const adminAuth = getAuth(app);

export default app;
