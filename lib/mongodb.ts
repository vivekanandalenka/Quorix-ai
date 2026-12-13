import mongoose from "mongoose";

const uri = process.env.MONGODB_URI as string;
if (!uri) throw new Error("MONGODB_URI is not set");

// Cache the connection across hot reloads / serverless invocations
const g = globalThis as unknown as { _mongoose?: { conn?: typeof mongoose; promise?: Promise<typeof mongoose> } };
const cached = (g._mongoose ||= {});

export async function connectDB() {
  if (cached.conn) return cached.conn;
  cached.promise ||= mongoose.connect(uri, { bufferCommands: false });
  cached.conn = await cached.promise;
  return cached.conn;
}
