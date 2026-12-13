import { auth } from "./firebase";

/** Fetch wrapper that attaches the Firebase ID token. */
export async function api<T = any>(
  path: string,
  opts: RequestInit = {}
): Promise<T> {
  const user = auth.currentUser;

  if (!user) {
    throw new Error("Please login first. Firebase user not found.");
  }

  const token = await user.getIdToken();
  const method = opts.method || "GET";

  const res = await fetch(path, {
    ...opts,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...opts.headers,
    },
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    // ADDED: shows exactly which request failed and why
    console.error(
      `API ${method} ${path} -> ${res.status}:`,
      data.error || res.statusText
    );

    throw new Error(
      data.error || res.statusText || `Request failed (${res.status})`
    );
  }

  return data;
}

export async function downloadImage(
  url: string,
  name = "quorix-image.jpg"
) {
  try {
    const blob = await (await fetch(url)).blob();
    const a = document.createElement("a");

    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();

    URL.revokeObjectURL(a.href);
  } catch {
    window.open(url, "_blank");
  }
}