import { Bot } from "lucide-react";

// Three dots with a wave animation (shown while the AI is replying)
export default function TypingDots() {
  return (
    <div
      className="flex w-full gap-2 sm:gap-3"
      role="status"
      aria-label="Quorix AI is typing"
    >
      <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-gradient text-white shadow-glow">
        <Bot className="h-4 w-4" />
      </div>

      <div className="flex h-7 items-center gap-1.5 text-gray-400 dark:text-zinc-400">
        <span className="quorix-dot" style={{ animationDelay: "0ms" }} />
        <span className="quorix-dot" style={{ animationDelay: "160ms" }} />
        <span className="quorix-dot" style={{ animationDelay: "320ms" }} />
      </div>
    </div>
  );
}