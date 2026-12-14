"use client";

import { Children, isValidElement, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import ReactMarkdown from "react-markdown";
import type { Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { Bot, Check, Copy, Download, ExternalLink, FileText, Paperclip, X } from "lucide-react";
import { downloadImage } from "@/lib/api";

export type Msg = {
  role: "user" | "assistant";
  content: string;
  imageUrl?: string;
    fileUrl?: string;
  fileName?: string;
  attachments?: { name: string; type: string }[];
};

// Copy text (works on https/localhost and has a fallback for other cases)
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement("textarea");
      area.value = text;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(area);
      return ok;
    } catch {
      return false;
    }
  }
}

// Flatten React children into plain text
const textOf = (node: ReactNode): string => {
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  return "";
};

// ADDED: full-screen image viewer. Tap outside the image (or press Esc) to close.
function ImageLightbox({
  url,
  onClose,
}: {
  url: string;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    // stop the page behind from scrolling while the image is open
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    document.addEventListener("keydown", onKey);

    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  return createPortal(
    // The dark background: tapping it closes the viewer
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Image preview"
      onClick={onClose}
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/85 p-3 sm:p-6"
    >
      {/* Close button (top right) */}
      <button
        type="button"
        onClick={onClose}
        title="Close"
        className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25 sm:right-5 sm:top-5"
      >
        <X className="h-5 w-5" />
      </button>

      {/* Tapping the image or its buttons must NOT close the viewer */}
      <div
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-full max-w-full flex-col items-center gap-4"
      >
        <img
          src={url}
          alt="Generated"
          className="max-h-[78vh] max-w-[92vw] rounded-xl object-contain shadow-2xl sm:max-w-[85vw]"
        />

        <button
          type="button"
          onClick={() => downloadImage(url)}
          className="flex items-center gap-2 rounded-full bg-brand-gradient px-5 py-2.5 text-base font-medium text-white shadow-glow"
        >
          <Download className="h-5 w-5" />
          Download
        </button>
      </div>
    </div>,
    document.body
  );
}

// Code block with language label + Copy button
function CodeBlock({ children }: { children?: ReactNode }) {
  const [copied, setCopied] = useState(false);

  const child = Children.toArray(children)[0];

  let language = "";
  let code = "";

  if (isValidElement(child)) {
    const props = child.props as {
      className?: string;
      children?: ReactNode;
    };

    language = /language-([\w+-]+)/.exec(props.className || "")?.[1] || "";
    code = textOf(props.children).replace(/\n$/, "");
  }

  const handleCopy = async () => {
    if (await copyText(code)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  return (
    <div className="my-4 overflow-hidden rounded-xl border border-gray-700/50 bg-[#0b0e1f]">
      <div className="flex items-center justify-between gap-2 bg-[#151a35] px-3 py-2 text-sm text-gray-300">
        <span className="truncate">{language || "text"}</span>

        <button
          type="button"
          onClick={handleCopy}
          title="Copy code"
          className="flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 hover:bg-white/10"
        >
          {copied ? (
            <Check className="h-4 w-4 text-green-400" />
          ) : (
            <Copy className="h-4 w-4" />
          )}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>

      <pre className="overflow-x-auto p-4 text-[15px] leading-relaxed text-[#e6edf3]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

// Styling for every markdown element
const markdownComponents: Components = {
  h1: ({ children }) => (
    <h1 className="mb-3 mt-6 text-2xl font-bold first:mt-0">{children}</h1>
  ),
  h2: ({ children }) => (
    <h2 className="mb-2 mt-6 text-xl font-bold first:mt-0">{children}</h2>
  ),
  h3: ({ children }) => (
    <h3 className="mb-2 mt-5 text-lg font-semibold first:mt-0">{children}</h3>
  ),
  p: ({ children }) => <p className="my-3 leading-7">{children}</p>,
  strong: ({ children }) => (
    <strong className="font-semibold">{children}</strong>
  ),
  ul: ({ children }) => (
    <ul className="my-3 list-disc space-y-1.5 pl-6">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="my-3 list-decimal space-y-1.5 pl-6">{children}</ol>
  ),
  li: ({ children }) => <li className="leading-7">{children}</li>,
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="break-words text-indigo-500 underline"
    >
      {children}
    </a>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-4 border-l-4 border-indigo-400 pl-4 opacity-90">
      {children}
    </blockquote>
  ),
  hr: () => (
    <hr className="my-5 border-gray-300 dark:border-zinc-700" />
  ),
  // Tables scroll inside their own box, so the page never overflows
  table: ({ children }) => (
    <div className="my-4 w-full overflow-x-auto rounded-lg border border-gray-200 dark:border-zinc-700">
      <table className="w-full min-w-max border-collapse text-[15px]">
        {children}
      </table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border-b border-gray-200 bg-gray-100 px-4 py-2.5 text-left font-semibold dark:border-zinc-700 dark:bg-zinc-800">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="border-t border-gray-200 px-4 py-2.5 align-top dark:border-zinc-700">
      {children}
    </td>
  ),
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
};

// Copy icon: visible on hover (desktop), always visible on touch screens
const hoverIconClass =
  "rounded-md p-1.5 text-gray-500 transition-opacity hover:bg-gray-100 hover:text-gray-900 dark:hover:bg-zinc-800 dark:hover:text-white opacity-100 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100";

export default function MessageBubble({ m }: { m: Msg }) {
  const [copied, setCopied] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false); // ADDED

  const handleCopy = async () => {
    if (await copyText(m.content)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  // USER MESSAGE: "You" label, message below it, copy icon under the message
  if (m.role === "user") {
    return (
      <div className="group flex w-full flex-col items-end">
        <span className="mb-1 text-sm font-semibold text-gray-500 dark:text-zinc-400">
          You
        </span>

        <div className="min-w-0 max-w-[90%] rounded-2xl rounded-tr-md bg-brand-gradient px-4 py-2.5 text-white shadow-glow md:max-w-[80%]">
          {m.attachments?.map((a, i) => (
            <div
              key={i}
              className="mb-1 flex items-center gap-1 text-sm opacity-80"
            >
              <Paperclip className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{a.name}</span>
            </div>
          ))}

          <p className="whitespace-pre-wrap break-words text-base leading-7 md:text-[17px]">
            {m.content}
          </p>
        </div>

        {/* Fixed height, so the layout does not jump when the icon appears */}
        <div className="mt-1 flex h-8 items-center">
          <button
            type="button"
            onClick={handleCopy}
            title="Copy message"
            className={hoverIconClass}
          >
            {copied ? (
              <Check className="h-4 w-4 text-green-500" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>
    );
  }

  // ASSISTANT MESSAGE: avatar + label + formatted markdown
  return (
    <div className="group flex w-full gap-2 sm:gap-3">
      <div className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-gradient text-white shadow-glow">
        <Bot className="h-[18px] w-[18px]" />
      </div>

      <div className="min-w-0 flex-1">
        <span className="mb-1 block text-sm font-semibold text-gray-500 dark:text-zinc-400">
          Quorix AI
        </span>

        <div className="prose-chat text-base leading-7 md:text-[17px]">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={markdownComponents}
          >
            {m.content}
          </ReactMarkdown>
        </div>

        {/* CHANGED: the image is now a button. Tap it to open the full image. */}
        {m.imageUrl && (
          <div className="mt-3 max-w-full">
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              title="Tap to open"
              aria-label="Open image"
              className="block max-w-full hover:cursor-pointer overflow-hidden rounded-xl border border-black/10 transition hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500"
            >
              <img
                src={m.imageUrl}
                alt="Generated"
                loading="lazy"
                className="w-64 max-w-full sm:w-72"
              />
            </button>
          </div>
        )}

                {/* ADDED: PDF card (Open + Download) */}
        {m.fileUrl && (
          <div className="mt-3 flex max-w-full items-center gap-3 rounded-xl border border-gray-200 p-3 dark:border-zinc-700 sm:max-w-sm">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-300">
              <FileText className="h-6 w-6" />
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold">
                {m.fileName || "document.pdf"}
              </p>
              <p className="text-xs text-gray-500 dark:text-zinc-400">PDF document</p>
            </div>

            <a
              href={m.fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Open"
              className="rounded-md p-2 hover:bg-gray-100 dark:hover:bg-zinc-800"
            >
              <ExternalLink className="h-4 w-4" />
            </a>

            <a
              href={`${m.fileUrl}?download=1`}
              download={m.fileName || "document.pdf"}
              title="Download PDF"
              className="rounded-md p-2 hover:bg-gray-100 dark:hover:bg-zinc-800"
            >
              <Download className="h-4 w-4" />
            </a>
          </div>
        )}

        {/* Action icons (fixed height, no layout jump) */}
        <div className="mt-1 flex h-8 items-center gap-1">
          {m.content && (
            <button
              type="button"
              onClick={handleCopy}
              title="Copy response"
              className={hoverIconClass}
            >
              {copied ? (
                <Check className="h-4 w-4 text-green-500" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </button>
          )}

          {/* Download stays always visible */}
          {m.imageUrl && (
            <button
              type="button"
              onClick={() => downloadImage(m.imageUrl!)}
              title="Download image"
              className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900 dark:hover:bg-zinc-800 dark:hover:text-white"
            >
              <Download className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* ADDED: the full-screen image viewer */}
      {previewOpen && m.imageUrl && (
        <ImageLightbox
          url={m.imageUrl}
          onClose={() => setPreviewOpen(false)}
        />
      )}
    </div>
  );
}