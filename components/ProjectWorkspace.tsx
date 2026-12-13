"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  FolderOpen,
  Loader2,
  Menu,
  MessageSquarePlus,
  MoreHorizontal,
  Pencil,
  Pin,
  Trash2,
} from "lucide-react";

import { api } from "@/lib/api";
import { useAuth } from "@/components/AuthProvider";

import Sidebar, {
  ChatItem,
  ProjectItem,
} from "@/components/Sidebar";

import MessageBubble, {
  Msg,
} from "@/components/MessageBubble";

import TypingDots from "@/components/TypingDots"; // ADDED

import ChatInput, {
  Attachment,
} from "@/components/ChatInput";

type Project = ProjectItem & {
  description?: string;
};

// A project chat clicked from Recents (home page / another project) is opened through this key
const OPEN_CHAT_KEY = "quorix:openProjectChat";
const NORMAL_CHAT_KEY = "quorix:normalChat";

const formatDate = (value?: string) => {
  if (!value) return "";
  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
      });
};

export default function ProjectWorkspace({
  projectId,
}: {
  projectId: string;
}) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();

  // DATA
  const [project, setProject] = useState<Project | null>(null);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [chats, setChats] = useState<ChatItem[]>([]);

  // PROJECT CHAT ONLY
  const [chatId, setChatId] = useState<string | undefined>();
  const [messages, setMessages] = useState<Msg[]>([]);

  // UI
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const bottom = useRef<HTMLDivElement>(null);

  // AUTH CHECK
  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  // LOAD PROJECT LIST
  const loadProjects = useCallback(async () => {
    const data = await api("/api/projects");
    setProjects(data.projects || []);
  }, []);

  // LOAD ALL CHATS (sidebar shows all; this page filters this project's chats)
  const loadChats = useCallback(async () => {
    const data = await api("/api/chats");

    setChats(data.chats || []);
    return data.chats || [];
  }, []);

  // INITIAL LOAD
  useEffect(() => {
    if (!user) return;

    let cancelled = false;

    const initialize = async () => {
      try {
        setError("");
        setMenuOpen(false);
        setProject(null);
        setChats([]);
        setChatId(undefined);
        setMessages([]);

        const [projectData, projectList, chatData] =
          await Promise.all([
            api(`/api/projects/${projectId}`),
            api("/api/projects"),
            api("/api/chats"),
          ]);

        if (cancelled) return;

        if (!projectData.project) {
          throw new Error("Project not found");
        }

        const allChats: ChatItem[] = chatData.chats || [];

        setProject(projectData.project);
        setProjects(projectList.projects || []);
        setChats(allChats);

        // A project chat was clicked in Recents -> open it directly
        const pendingId = localStorage.getItem(OPEN_CHAT_KEY);

        if (pendingId) {
          localStorage.removeItem(OPEN_CHAT_KEY);

          const belongsHere = allChats.some(
            (c) =>
              c._id === pendingId &&
              String(c.projectId || "") === projectId
          );

          if (belongsHere) {
            const opened = await api(`/api/chats/${pendingId}`);

            if (!cancelled && opened.chat) {
              setChatId(opened.chat._id);
              setMessages(opened.chat.messages || []);
            }
          }
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err.message || "Unable to load project");
        }
      }
    };

    initialize();

    return () => {
      cancelled = true;
    };
  }, [user, projectId]);

  // AUTO SCROLL
  useEffect(() => {
    bottom.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [messages, sending]);

  // NEW CHAT INSIDE THIS PROJECT (shows the empty project page with the composer)
  const newChat = useCallback(() => {
    setChatId(undefined);
    setMessages([]);
    setError("");
    setMenuOpen(false);
  }, []);

  // OPEN PROJECT CHAT
  const openChat = useCallback(
    async (id: string) => {
      try {
        setError("");

        const data = await api(`/api/chats/${id}`);
        const chat = data.chat;

        if (!chat) {
          throw new Error("Chat not found");
        }

        // Prevent opening chats from another project
        if (String(chat.projectId || "") !== projectId) {
          throw new Error(
            "This chat does not belong to this project"
          );
        }

        setChatId(chat._id);
        setMessages(chat.messages || []);
        setSidebarOpen(false);
      } catch (err: any) {
        console.error("Open project chat error:", err);
        setError(err.message || "Unable to open chat");
      }
    },
    [projectId]
  );

  // SEND MESSAGE / GENERATE IMAGE (always saved inside this project)
  const send = async (
    text: string,
    files: Attachment[],
    imageMode: boolean
  ) => {
    if ((!text.trim() && files.length === 0) || sending) {
      return;
    }

    setError("");
    setSending(true);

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
      const body = imageMode
        ? {
            chatId,
            projectId,
            prompt: text,
          }
        : {
            chatId,
            projectId,
            message: text,
            attachments: files,
          };

      const data = imageMode
        ? await api("/api/image", {
            method: "POST",
            body: JSON.stringify(body),
          })
        : await api("/api/chat", {
            method: "POST",
            body: JSON.stringify(body),
          });

      if (!data.chat) {
        throw new Error("The server did not return the saved chat");
      }

      // Ensure server returned a chat for this project
      if (String(data.chat.projectId || "") !== projectId) {
        throw new Error(
          "The saved conversation does not belong to this project"
        );
      }

      setChatId(data.chat._id);
      setMessages(data.chat.messages || []);

      // Refresh lists (project list + sidebar Recents)
      await loadChats();
    } catch (err: any) {
      console.error("Project chat error:", err);
      setError(err.message || "Unable to send message");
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
    } catch (err: any) {
      setError(err.message || "Unable to update chat");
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
    } catch (err: any) {
      setError(err.message || "Unable to delete chat");
    }
  };

  // CREATE PROJECT FROM SIDEBAR
  const createProject = async (name: string) => {
    try {
      setError("");

      const data = await api("/api/projects", {
        method: "POST",
        body: JSON.stringify({ name }),
      });

      if (data.project?._id) {
        await loadProjects();
        router.push(`/projects/${data.project._id}`);
      }
    } catch (err: any) {
      setError(err.message || "Unable to create project");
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

      if (id === projectId) {
        setProject((previous) =>
          previous
            ? {
                ...previous,
                name: data.project.name,
              }
            : previous
        );
      }

      await loadProjects();
    } catch (err: any) {
      setError(err.message || "Unable to rename project");
    }
  };

  // DELETE PROJECT
  const deleteProject = async (id: string) => {
    try {
      setError("");

      await api(`/api/projects/${id}`, {
        method: "DELETE",
      });

      if (id === projectId) {
        router.push("/");
        return;
      }

      await loadProjects();
      await loadChats();
    } catch (err: any) {
      setError(err.message || "Unable to delete project");
    }
  };

  // CHATS THAT BELONG TO THIS PROJECT (pinned first)
  const projectChats = chats
    .filter((c) => String(c.projectId || "") === projectId)
    .sort((a, b) => Number(b.isPinned) - Number(a.isPinned));

  // SIDEBAR: open any chat from here
  const handleSidebarOpen = (id: string) => {
    const chat = chats.find((c) => c._id === id);

    if (!chat) return;

    if (String(chat.projectId || "") === projectId) {
      openChat(id);
    } else if (chat.projectId) {
      // chat of another project -> open that project page with the chat
      localStorage.setItem(OPEN_CHAT_KEY, id);
      router.push(`/projects/${chat.projectId}`);
    } else {
      // normal chat -> home page
      localStorage.setItem(NORMAL_CHAT_KEY, id);
      router.push("/");
    }
  };

  // SIDEBAR "New chat" = a fresh NORMAL chat on the home page
  const goNewNormalChat = () => {
    localStorage.removeItem(NORMAL_CHAT_KEY);
    router.push("/");
  };

  // "Back to chat" = go back to the normal chat page
  const goBackToChat = () => {
    router.push("/");
  };

  // LOADING SCREEN
  if (loading || !user || !project) {
    return (
      <div className="grid h-screen place-items-center">
        {error ? (
          <p className="text-sm text-red-500">{error}</p>
        ) : (
          <Loader2 className="h-6 w-6 animate-spin" />
        )}
      </div>
    );
  }

  const handleRenameProject = () => {
    setMenuOpen(false);

    const name = prompt("Rename project", project.name);

    if (name?.trim()) {
      renameProject(projectId, name.trim());
    }
  };

  const handleDeleteProject = () => {
    setMenuOpen(false);

    if (
      confirm(`Delete "${project.name}"? Its chats will be kept.`)
    ) {
      deleteProject(projectId);
    }
  };

  // Chat view = a conversation is open; otherwise show the project home
  const inConversation = chatId !== undefined || messages.length > 0;

  // PROJECT HEADER: folder icon + name + New chat + "..." menu
  const renderHeader = (compact: boolean) => (
    <div className="flex items-center gap-3">
      <FolderOpen
        className={`shrink-0 text-gray-700 dark:text-zinc-200 ${
          compact ? "h-6 w-6" : "h-7 w-7 sm:h-8 sm:w-8"
        }`}
      />

      <h1
        className={`min-w-0 flex-1 truncate font-bold ${
          compact ? "text-lg sm:text-xl" : "text-2xl sm:text-3xl"
        }`}
      >
        {project.name}
      </h1>

      {/* New chat INSIDE this project */}
      <button
        onClick={newChat}
        title="New chat in this project"
        className="flex shrink-0 items-center gap-2 rounded-full bg-violet-600 px-3 py-2 text-sm font-medium text-white hover:bg-violet-700 sm:px-4"
      >
        <MessageSquarePlus className="h-4 w-4" />
        <span className="hidden sm:inline">New chat</span>
      </button>

      {/* "..." project menu */}
      <div className="relative shrink-0">
        <button
          onClick={() => setMenuOpen((open) => !open)}
          title="Project options"
          className="grid h-10 w-10 place-items-center rounded-full border border-gray-300 hover:bg-gray-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
        >
          <MoreHorizontal className="h-5 w-5" />
        </button>

        {menuOpen && (
          <>
            <div
              className="fixed inset-0 z-30"
              onClick={() => setMenuOpen(false)}
            />

            <div className="absolute right-0 top-full z-40 mt-2 w-48 rounded-xl border border-gray-200 bg-white p-1.5 shadow-xl dark:border-zinc-700 dark:bg-zinc-900">
              <button
                onClick={handleRenameProject}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-gray-100 dark:hover:bg-zinc-800"
              >
                <Pencil className="h-4 w-4" />
                Rename project
              </button>

              <button
                onClick={handleDeleteProject}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
              >
                <Trash2 className="h-4 w-4" />
                Delete project
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );

  // VIEW 1: PROJECT HOME (composer on top + "Chats" list)
  const projectHome = (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-3xl px-3 py-6 sm:py-10">
        {renderHeader(false)}

        {/* Composer under the header (extra border/padding of ChatInput removed here) */}
        <div className="mt-6 [&>div]:border-t-0 [&>div]:p-0">
          <ChatInput
            onSend={send}
            disabled={sending}
          />
        </div>

        {error && (
          <p className="mt-2 text-sm text-red-500">
            {error}
          </p>
        )}

        {/* Tabs */}
        <div className="mt-6 flex items-center gap-2">
          <span className="rounded-full bg-gray-100 px-4 py-2 text-sm font-medium dark:bg-zinc-800">
            Chats
          </span>
        </div>

        {/* Chats list */}
        <div className="mt-4">
          {projectChats.length === 0 ? (
            <div className="px-2 py-12 text-center">
              <p className="font-semibold">No chats yet</p>

              <p className="mt-1 text-sm text-gray-500">
                Chats in {project.name} will live here
              </p>
            </div>
          ) : (
            <div className="divide-y divide-gray-200 dark:divide-zinc-800">
              {projectChats.map((c) => (
                <button
                  key={c._id}
                  onClick={() => openChat(c._id)}
                  className="flex w-full items-center gap-3 rounded-lg px-2 py-3 text-left hover:bg-gray-50 dark:hover:bg-zinc-900"
                >
                  {c.isPinned && (
                    <Pin className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                  )}

                  <span className="min-w-0 flex-1 truncate text-sm sm:text-base">
                    {c.title}
                  </span>

                  <span className="shrink-0 text-xs text-gray-500">
                    {formatDate(c.updatedAt)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  // VIEW 2: CONVERSATION INSIDE THE PROJECT
  const conversation = (
    <>
      {/* CHANGED: header aligned with the same fixed margins */}
      <div className="shrink-0 border-b border-gray-200 px-3 dark:border-zinc-800">
        <div className="mx-auto w-full max-w-3xl py-3">
          {renderHeader(true)}
        </div>
      </div>

      {/* CHANGED: fixed side margins (px-3) + centered column (max-w-3xl) */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 py-6">
          {messages.map((message, index) => (
            <MessageBubble
              key={`${chatId || "new"}-${index}`}
              m={message}
            />
          ))}

          {/* CHANGED: 3-dot wave instead of "Quorix is thinking…" */}
          {sending && <TypingDots />}

          {error && (
            <p className="text-sm text-red-500">
              {error}
            </p>
          )}

          <div ref={bottom} />
        </div>
      </div>

      <ChatInput
        onSend={send}
        disabled={sending}
      />
    </>
  );

  return (
  <div className="flex h-[100dvh] overflow-hidden text-gray-900 dark:text-zinc-100">
      {/* SIDEBAR */}
      <Sidebar
        chats={chats}
        projects={projects}
        activeId={chatId}
        activeProjectId={projectId}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        userName={user.displayName || user.email}
        onNew={goNewNormalChat}
        onOpen={handleSidebarOpen}
        onRename={(id, title) =>
          patchChat(id, { title })
        }
        onPin={(id, isPinned) =>
          patchChat(id, { isPinned })
        }
        onDelete={deleteChat}
        onSelectProject={(id) => {
          if (id) {
            router.push(`/projects/${id}`);
          } else {
            router.push("/");
          }
        }}
        onCreateProject={createProject}
        onDeleteProject={deleteProject}
        onRenameProject={renameProject}
        onExplore={goNewNormalChat}
        onLogout={logout}
      />

      {/* MAIN PROJECT AREA */}
      <main className="flex min-w-0 flex-1 flex-col">
        {/* TOP BAR: mobile menu + Back to chat */}
        <div className="flex shrink-0 items-center gap-2 border-b border-gray-200 px-3 py-2 dark:border-zinc-800">
          <button
            onClick={() => setSidebarOpen(true)}
            className="rounded-lg p-2 hover:bg-gray-100 dark:hover:bg-zinc-900 md:hidden"
            title="Open sidebar"
          >
            <Menu className="h-5 w-5" />
          </button>

          <button
            onClick={goBackToChat}
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-gray-100 dark:hover:bg-zinc-900"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to chat
          </button>
        </div>

        {inConversation ? conversation : projectHome}
      </main>
    </div>
  );
}