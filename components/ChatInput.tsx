"use client";

import { useRef, useState } from "react";
import { Mic, MicOff, Paperclip, Send, X } from "lucide-react";

export type Attachment = {
  name: string;
  kind: "text" | "image";
  content?: string;
  dataUrl?: string;
};

const MAX_BYTES = 3 * 1024 * 1024;
const TEXT_EXT = [".txt", ".md", ".csv", ".json"];

export default function ChatInput({
  onSend,
  disabled,
}: {
  onSend: (
    text: string,
    files: Attachment[],
    imageMode: boolean
  ) => void;
  disabled: boolean;
}) {
  const [text, setText] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState("");

  const recRef = useRef<any>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Read selected files
  const readFile = (f: File) =>
    new Promise<Attachment | null>((resolve) => {
      if (f.size > MAX_BYTES) {
        setError(`${f.name} is larger than 4 MB`);
        return resolve(null);
      }

      const reader = new FileReader();

      if (f.type.startsWith("image/")) {
        reader.onload = () =>
          resolve({
            name: f.name,
            kind: "image",
            dataUrl: reader.result as string,
          });

        reader.readAsDataURL(f);
      } else if (
        TEXT_EXT.some((ext) => f.name.toLowerCase().endsWith(ext))
      ) {
        reader.onload = () =>
          resolve({
            name: f.name,
            kind: "text",
            content: reader.result as string,
          });

        reader.readAsText(f);
      } else {
        setError(
          "Only images, TXT, MD, CSV and JSON files are supported"
        );
        resolve(null);
      }
    });

  // Handle file selection
  const onPick = async (list: FileList | null) => {
    setError("");

    if (!list) return;

    const selectedFiles = await Promise.all(
      Array.from(list).map(readFile)
    );

    const validFiles = selectedFiles.filter(
      (file): file is Attachment => file !== null
    );

    setFiles((previous) =>
      [...previous, ...validFiles].slice(0, 4)
    );

    if (fileRef.current) {
      fileRef.current.value = "";
    }
  };

  // Voice input
  const toggleMic = () => {
    setError("");

    const SpeechRecognition =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setError(
        "Speech recognition is not supported in this browser"
      );
      return;
    }

    if (listening) {
      recRef.current?.stop();
      return;
    }

    const recognition = new SpeechRecognition();

    recognition.lang = "en-US";
    recognition.interimResults = false;

    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;

      setText((previous) =>
        previous ? previous + " " + transcript : transcript
      );
    };

    recognition.onerror = (event: any) => {
      setError(
        event.error === "not-allowed"
          ? "Microphone permission denied"
          : `Voice error: ${event.error}`
      );
    };

    recognition.onend = () => {
      setListening(false);
    };

    recRef.current = recognition;
    recognition.start();
    setListening(true);
  };

  // CHANGED: everything is sent as normal text.
  // The server decides if the message is an image request.
  const submit = () => {
    if (!text.trim() || disabled) return;

    onSend(text.trim(), files, false);

    setText("");
    setFiles([]);
    setError("");
  };

  return (
    <div className="border-t border-gray-200 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-zinc-800">
      <div className="mx-auto w-full max-w-3xl">
        {error && (
          <p className="mb-1 text-xs text-red-500">
            {error}
          </p>
        )}

        {/* Selected attachments */}
        {files.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {files.map((file, index) => (
              <span
                key={`${file.name}-${index}`}
                className="flex max-w-full items-center gap-1 rounded-lg bg-gray-100 px-2 py-1 text-xs dark:bg-zinc-800"
              >
                {file.kind === "image" && (
                  <img
                    src={file.dataUrl}
                    alt=""
                    className="h-6 w-6 shrink-0 rounded object-cover"
                  />
                )}

                <span className="min-w-0 max-w-[10rem] truncate sm:max-w-[16rem]">
                  {file.name}
                </span>

                <button
                  type="button"
                  onClick={() =>
                    setFiles((previous) =>
                      previous.filter((_, i) => i !== index)
                    )
                  }
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Chat input */}
        <div className="flex w-full min-w-0 items-end gap-1 rounded-2xl border border-gray-300 px-2 py-1 dark:border-zinc-700">
          <input
            ref={fileRef}
            type="file"
            multiple
            hidden
            accept="image/*,.txt,.md,.csv,.json"
            onChange={(event) => onPick(event.target.files)}
          />

          {/* Attachment button */}
          <button
            type="button"
            title="Attach"
            onClick={() => fileRef.current?.click()}
            className="shrink-0 p-2"
          >
            <Paperclip className="h-5 w-5" />
          </button>

          {/* Message textarea */}
          <textarea
            value={text}
            rows={1}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                !event.shiftKey
              ) {
                event.preventDefault();
                submit();
              }
            }}
            placeholder="Message Quorix AI..."
            className="max-h-40 min-w-0 flex-1 resize-none bg-transparent py-2 outline-none"
          />

          {/* Voice input */}
          <button
            type="button"
            title="Voice input"
            onClick={toggleMic}
            className={`shrink-0 p-2 ${
              listening ? "animate-pulse text-red-500" : ""
            }`}
          >
            {listening ? (
              <MicOff className="h-5 w-5" />
            ) : (
              <Mic className="h-5 w-5" />
            )}
          </button>

          {/* Send button */}
          <button
            type="button"
            onClick={submit}
            disabled={disabled || !text.trim()}
            className="shrink-0 rounded-xl bg-brand-gradient shadow-glow p-2 text-white disabled:opacity-40"
          >
            <Send className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}