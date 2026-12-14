"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { Loader2, Menu } from "lucide-react";

import { api } from "@/lib/api";
import { useAuth } from "@/components/AuthProvider";

import Sidebar, {
  ChatItem,
  ProjectItem,
} from "@/components/Sidebar";

import MessageBubble, {
  Msg,
} from "@/components/MessageBubble";

import TypingDots from "@/components/TypingDots";

import ChatInput, {
  Attachment,
} from "@/components/ChatInput";

const EXPLORE = [
  "Explain how JWT authentication works",
  "Write a React hook for debouncing input",
  "Give me a 7-day study plan for DSA",
  "Summarise the MERN stack in simple words",
];

const NORMAL_CHAT_KEY = "quorix:normalChat";
const OPEN_PROJECT_CHAT_KEY = "quorix:openProjectChat";

export default function Home() {
  const { user, loading, logout } = useAuth();
  const router = useRouter();

  // DATA
  const [chats, setChats] = useState<ChatItem[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);

  // NORMAL CHAT ONLY
  const [chatId, setChatId] = useState<string | undefined>();
  const [messages, setMessages] = useState<Msg[]>([]);

  // UI
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showExplore, setShowExplore] = useState(false);

  const bottom = useRef<HTMLDivElement>(null);

  // AUTH
  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  // LOAD ALL CHATS (sidebar shows normal + project chats in Recents)
  const loadChats = useCallback(async () => {
    const data = await api("/api/chats");

    setChats(data.chats || []);
    return data.chats || [];
  }, []);

  // LOAD PROJECT LIST FOR SIDEBAR
  const loadProjects = useCallback(async () => {
    const data = await api("/api/projects");
    setProjects(data.projects || []);
  }, []);

  // OPEN A CHAT
  const openChat = useCallback(async (id: string) => {
    try {
      setError("");

      const data = await api(`/api/chats/${id}`);
      const chat = data.chat;

      if (!chat) {
        throw new Error("Chat not found");
      }

      // A project chat opens on its project page, together with that chat
      if (chat.projectId) {
        localStorage.setItem(OPEN_PROJECT_CHAT_KEY, chat._id);
        router.push(`/projects/${chat.projectId}`);
        return;
      }

      setChatId(chat._id);
      setMessages(chat.messages || []);
      setShowExplore(false);

      localStorage.setItem(NORMAL_CHAT_KEY, chat._id);
    } catch (error: any) {
      console.error("Open chat error:", error);

      // A deleted chat must not stay saved, or it gives a 404 on every reload
      localStorage.removeItem(NORMAL_CHAT_KEY);

      setError(error.message || "Unable to open chat");
    }
  }, [router]);

  // SELECT PROJECT: OPEN SEPARATE PAGE
  const selectProject = useCallback((id: string | null) => {
    if (id) {
      router.push(`/projects/${id}`);
    } else {
      router.push("/");
    }
  }, [router]);

  // INITIAL LOAD
  useEffect(() => {
    if (!user) return;

    let cancelled = false;

    const initialize = async () => {
      try {
        await Promise.all([
          loadProjects(),
          loadChats(),
        ]);

        if (cancelled) return;

        const lastChat = localStorage.getItem(NORMAL_CHAT_KEY);

        if (lastChat) {
          try {
            await openChat(lastChat);
          } catch {
            localStorage.removeItem(NORMAL_CHAT_KEY);
          }
        }
      } catch (error) {
        console.error("Initialization error:", error);
      }
    };

    initialize();

    return () => {
      cancelled = true;
    };
  }, [user, loadProjects, loadChats, openChat]);

  // AUTO SCROLL
  useEffect(() => {
    bottom.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [messages, sending]);

  // NEW NORMAL CHAT
  const newChat = useCallback(() => {
    setChatId(undefined);
    setMessages([]);
    setError("");
    setShowExplore(false);

    localStorage.removeItem(NORMAL_CHAT_KEY);
  }, []);

  // SEND NORMAL CHAT MESSAGE
  const send = async (
    text: string,
    files: Attachment[],
    imageMode: boolean
  ) => {
    if (!text.trim() && files.length === 0) return;
    if (sending) return;

    setError("");
    setSending(true);
    setShowExplore(false);

    const userMessage: Msg = {
      role: "user",
      content: imageMode ? `🎨 ${text}` : text,
      attachments: files.map((file) => ({
        name: file.name,
        type: file.kind,
      })),
    };

    setMessages((previous) => [
      ...previous,
      userMessage,
    ]);

    try {
      const requestBody = imageMode
        ? {
            chatId,
            projectId: null,
            prompt: text,
          }
        : {
            chatId,
            projectId: null,
            message: text,
            attachments: files,
          };

      const data = imageMode
        ? await api("/api/image", {
            method: "POST",
            body: JSON.stringify(requestBody),
          })
        : await api("/api/chat", {
            method: "POST",
            body: JSON.stringify(requestBody),
          });

      const savedChat = data.chat;

      console.log("PDF API RESPONSE:", data);
console.log("SAVED CHAT MESSAGES:", savedChat?.messages);
console.log("PDF URL:", data.fileUrl);

if (!savedChat || savedChat.projectId) {
  throw new Error("This is not a normal chat.");
}

// Keep the PDF details even if they are only in the API response.
const savedMessages: Msg[] = [...(savedChat.messages || [])];

if (data.fileUrl) {
  const assistantIndex = savedMessages
    .map((message) => message.role)
    .lastIndexOf("assistant");

  if (assistantIndex !== -1) {
    savedMessages[assistantIndex] = {
      ...savedMessages[assistantIndex],
      fileUrl:
        savedMessages[assistantIndex].fileUrl || data.fileUrl,
      fileName:
        savedMessages[assistantIndex].fileName ||
        data.fileName ||
        "document.pdf",
    };
  }
}

setChatId(savedChat._id);
setMessages(savedMessages);

      localStorage.setItem(
        NORMAL_CHAT_KEY,
        savedChat._id
      );

      await loadChats();
    } catch (error: any) {
      console.error("Send message error:", error);

      setError(
        error.message ||
          "Something went wrong. Please try again."
      );
    } finally {
      setSending(false);
    }
  };

  // RENAME / PIN / UNPIN CHAT
  const patchChat = async (
    id: string,
    body: object
  ) => {
    try {
      setError("");

      await api(`/api/chats/${id}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      });

      await loadChats();
    } catch (error: any) {
      setError(error.message || "Unable to update chat");
    }
  };

  // DELETE CHAT
  const deleteChat = async (id: string) => {
    try {
      setError("");

      await api(`/api/chats/${id}`, {
        method: "DELETE",
      });

      if (id === chatId) {
        newChat();
      }

      await loadChats();
    } catch (error: any) {
      setError(error.message || "Unable to delete chat");
    }
  };

  // CREATE PROJECT
  const createProject = async (name: string) => {
    try {
      setError("");

      const data = await api("/api/projects", {
        method: "POST",
        body: JSON.stringify({ name }),
      });

      const project = data.project;

      setProjects((previous) => [
        project,
        ...previous,
      ]);

      router.push(`/projects/${project._id}`);
    } catch (error: any) {
      setError(error.message || "Unable to create project");
    }
  };

  // RENAME PROJECT
  const renameProject = async (
    id: string,
    name: string
  ) => {
    try {
      setError("");

      const data = await api(`/api/projects/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ name }),
      });

      setProjects((previous) =>
        previous.map((project) =>
          project._id === id
            ? {
                ...project,
                name: data.project.name,
              }
            : project
        )
      );
    } catch (error: any) {
      setError(error.message || "Unable to rename project");
    }
  };

  // DELETE PROJECT
  const deleteProject = async (id: string) => {
    try {
      setError("");

      await api(`/api/projects/${id}`, {
        method: "DELETE",
      });

      setProjects((previous) =>
        previous.filter((project) => project._id !== id)
      );

      await loadChats(); // its chats become normal chats again
    } catch (error: any) {
      setError(error.message || "Unable to delete project");
    }
  };

  // LOADING
  if (loading || !user) {
    return (
      <div className="grid h-screen place-items-center">
        <Loader2 className="animate-spin" />
      </div>
    );
  }

  return (
    <div className="flex h-[100dvh] overflow-hidden">
      {/* SIDEBAR */}
      <Sidebar
        chats={chats}
        projects={projects}
        activeId={chatId}
        activeProjectId={null}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        userName={user.displayName || user.email}
        onNew={newChat}
        onOpen={openChat}
        onRename={(id, title) =>
          patchChat(id, { title })
        }
        onPin={(id, isPinned) =>
          patchChat(id, { isPinned })
        }
        onDelete={deleteChat}
        onSelectProject={selectProject}
        onCreateProject={createProject}
        onDeleteProject={deleteProject}
        onRenameProject={renameProject}
        onExplore={() => {
          newChat();
          setShowExplore(true);
        }}
        onLogout={logout}
      />

      {/* NORMAL CHAT AREA */}
      <main className="flex min-w-0 flex-1 flex-col">
        {/* MOBILE HEADER */}
        <header className="flex shrink-0 items-center gap-2 border-b border-gray-200 p-2 dark:border-zinc-800 md:hidden">
          <button
            onClick={() => setSidebarOpen(true)}
            className="rounded-lg p-2 hover:bg-gray-100 dark:hover:bg-zinc-900"
          >
            <Menu className="h-5 w-5" />
          </button>

          <span className="font-semibold">
            Quorix AI
          </span>
        </header>

        {/* MESSAGES: fixed side margins (px-3) + centered column (max-w-3xl) */}
        <div className="min-h-0 flex-1 overflow-y-auto px-3">
          <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col gap-6 py-6">
            {messages.length === 0 && (
              <div className="flex flex-1 items-center justify-center text-center">
                <div className="w-full max-w-xl">
                  <h2 className="mb-1 text-3xl font-bold">
                    {showExplore
                      ? "Explore Quorix AI"
                      : "How can I help you today?"}
                  </h2>

                  <p className="mb-4 text-base opacity-60">
                    Chat, generate images, attach files or use your voice.
                  </p>

                  <div className="grid gap-2 sm:grid-cols-2">
                    {EXPLORE.map((suggestion) => (
                      <button
                        key={suggestion}
                        onClick={() =>
                          send(suggestion, [], false)
                        }
                        disabled={sending}
                        className="rounded-xl border border-gray-200 p-3 text-left text-[15px] transition hover:bg-gray-100 dark:border-zinc-800 dark:hover:bg-zinc-900"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {messages.map((message, index) => (
              <MessageBubble
                key={index}
                m={message}
              />
            ))}

            {/* 3-dot wave while the AI is replying */}
            {sending && <TypingDots />}

            {error && (
              <p className="text-sm text-red-500">
                {error}
              </p>
            )}

            <div ref={bottom} />
          </div>
        </div>

        {/* CHAT INPUT */}
        <ChatInput
          onSend={send}
          disabled={sending}
        />
      </main>
    </div>
  );
}