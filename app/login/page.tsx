"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signInWithPopup } from "firebase/auth";
import { auth, googleProvider } from "@/lib/firebase";
import { useAuth } from "@/components/AuthProvider";

export default function Login() {
  const { user } = useAuth();
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (user) router.replace("/"); }, [user, router]);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true); setError("");
    try { await fn(); } catch (e: any) { setError(e.message?.replace("Firebase: ", "") || "Failed"); }
    setBusy(false);
  };

  return (
    <main className="min-h-screen grid place-items-center p-4">
      <div className="w-full max-w-sm rounded-2xl border border-gray-200 dark:border-zinc-800 p-6 space-y-4">
        <h1 className="text-2xl font-bold text-center">Quorix AI</h1>
        <p className="text-center text-sm text-gray-500">Your Smart Assistant</p>
        <input className="w-full rounded-lg border px-3 py-2 bg-transparent dark:border-zinc-700" placeholder="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input className="w-full rounded-lg border px-3 py-2 bg-transparent dark:border-zinc-700" placeholder="Password (min 6 chars)" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <p className="text-sm text-red-500">{error}</p>}
        <button disabled={busy} className="w-full rounded-lg bg-indigo-600 text-white py-2 disabled:opacity-60"
          onClick={() => run(() => mode === "login" ? signInWithEmailAndPassword(auth, email, password) : createUserWithEmailAndPassword(auth, email, password))}>
          {mode === "login" ? "Log in" : "Create account"}
        </button>
        <button disabled={busy} className="w-full rounded-lg border py-2 dark:border-zinc-700" onClick={() => run(() => signInWithPopup(auth, googleProvider))}>
          Continue with Google
        </button>
        <button className="w-full text-sm text-indigo-500" onClick={() => setMode(mode === "login" ? "register" : "login")}>
          {mode === "login" ? "No account? Register" : "Have an account? Log in"}
        </button>
      </div>
    </main>
  );
}
