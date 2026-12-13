"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Download, Loader2, Trash2, X } from "lucide-react";
import { api, downloadImage } from "@/lib/api";
import { useAuth } from "@/components/AuthProvider";

type Img = { _id: string; imageUrl: string; prompt: string };

export default function Library() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [images, setImages] = useState<Img[]>([]);
  const [preview, setPreview] = useState<Img | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(""); // ADDED
  const [broken, setBroken] = useState<Record<string, boolean>>({}); // ADDED

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;

    api("/api/library")
      .then((d) => setImages(d.images || []))
      .catch((e) => setError(e.message || "Unable to load the Library"))
      .finally(() => setBusy(false));
  }, [user]);

  const remove = async (img: Img) => {
    if (!confirm("Delete this image permanently?")) return;

    try {
      await api(`/api/library/${img._id}`, { method: "DELETE" });
      setImages((p) => p.filter((i) => i._id !== img._id));
      setPreview(null);
    } catch (e: any) {
      setError(e.message || "Unable to delete the image");
    }
  };

  return (
    <div className="mx-auto min-h-screen max-w-6xl p-4 md:p-8">
      <div className="mb-6 flex items-center gap-3">
        <Link
          href="/"
          className="flex items-center gap-1 rounded-lg border px-3 py-1.5 text-sm dark:border-zinc-700"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Chat
        </Link>

        <h1 className="flex-1 text-xl font-bold">Library</h1>

        <span className="text-sm opacity-60">
          {images.length} image{images.length !== 1 && "s"}
        </span>
      </div>

      {error && <p className="mb-4 text-sm text-red-500">{error}</p>}

      {busy ? (
        <Loader2 className="animate-spin" />
      ) : images.length === 0 ? (
        <p className="opacity-60">
          No images yet. Ask Quorix to draw something in the chat!
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {images.map((img) => (
            <button
              key={img._id}
              onClick={() => setPreview(img)}
              className="aspect-square overflow-hidden rounded-xl border border-gray-200 bg-gray-100 dark:border-zinc-800 dark:bg-zinc-900"
            >
              {broken[img._id] ? (
                <span className="grid h-full w-full place-items-center p-2 text-xs opacity-60">
                  Image not available
                </span>
              ) : (
                <img
                  src={img.imageUrl}
                  alt={img.prompt}
                  loading="lazy"
                  onError={() =>
                    setBroken((prev) => ({ ...prev, [img._id]: true }))
                  }
                  className="h-full w-full object-cover transition hover:scale-105"
                />
              )}
            </button>
          ))}
        </div>
      )}

      {preview && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4"
          onClick={() => setPreview(null)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl bg-white p-3 dark:bg-zinc-900"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={preview.imageUrl}
              alt={preview.prompt}
              className="max-h-[70vh] w-full rounded-xl object-contain"
            />

            <p className="mt-2 line-clamp-2 text-sm opacity-70">
              {preview.prompt}
            </p>

            <div className="mt-3 flex gap-2">
              <button
                onClick={() => downloadImage(preview.imageUrl)}
                className="flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-sm text-white"
              >
                <Download className="h-4 w-4" /> Download
              </button>

              <button
                onClick={() => remove(preview)}
                className="flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-sm text-white"
              >
                <Trash2 className="h-4 w-4" /> Delete
              </button>

              <button
                onClick={() => setPreview(null)}
                className="ml-auto p-1.5"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}