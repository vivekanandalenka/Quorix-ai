"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import type { MouseEvent as ReactMouseEvent } from "react";
import {
  Bot,
  ChevronDown, // ADDED
  ChevronLeft,
  ChevronUp, // ADDED
  FolderPlus,
  Folder,
  Image as ImageIcon,
  LogOut,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
  MoreHorizontal,
} from "lucide-react";

import ThemeToggle from "./ThemeToggle";

// ADDED: how many chats are visible before "View all"
const VISIBLE_CHATS = 6;

export type ChatItem = {
  _id: string;
  title: string;
  isPinned: boolean;
  projectId?: string | null;
  updatedAt?: string;
};

export type ProjectItem = {
  _id: string;
  name: string;
};

type MenuPosition = {
  top: number;
  left: number;
};

type Props = {
  chats: ChatItem[];
  projects: ProjectItem[];
  activeId?: string;
  activeProjectId: string | null;
  open: boolean;
  onClose: () => void;
  userName?: string | null;

  onNew: () => void;
  onOpen: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onPin: (id: string, pinned: boolean) => void;
  onDelete: (id: string) => void;

  onSelectProject: (id: string | null) => void;
  onCreateProject: (name: string) => void;
  onDeleteProject: (id: string) => void;
  onRenameProject?: (id: string, name: string) => void;

  onExplore: () => void;
  onLogout: () => void;
};

export default function Sidebar(p: Props) {
  const [collapsed, setCollapsed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [q, setQ] = useState("");

  // ADDED: "View all" toggles
  const [showAllRecent, setShowAllRecent] = useState(false);
  const [showAllPinned, setShowAllPinned] = useState(false);

  const [menuChatId, setMenuChatId] = useState<string | null>(null);
  const [menuProjectId, setMenuProjectId] = useState<string | null>(null);
  const [menuPosition, setMenuPosition] =
    useState<MenuPosition | null>(null);
  const [mounted, setMounted] = useState(false);

  const closeMenus = () => {
    setMenuChatId(null);
    setMenuProjectId(null);
    setMenuPosition(null);
  };

  useEffect(() => {
    setMounted(true);
  }, []);

  // Close menus on outside click, Escape or scroll
  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement;

      if (!target.closest("[data-menu-area]")) {
        closeMenus();
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMenus();
    };

    const handleScroll = () => {
      closeMenus();
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("resize", handleScroll);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", handleScroll);
    };
  }, []);

  // Calculate popup position relative to viewport.
  // Portal rendering prevents overflow clipping.
  const getMenuPosition = (
    event: ReactMouseEvent<HTMLButtonElement>,
    height: number
  ): MenuPosition => {
    const rect = event.currentTarget.getBoundingClientRect();

    const menuWidth = 176;
    const gap = 6;

    const left = Math.max(
      8,
      Math.min(
        rect.right - menuWidth,
        window.innerWidth - menuWidth - 8
      )
    );

    const below = rect.bottom + gap;

    const top =
      below + height <= window.innerHeight - 8
        ? below
        : Math.max(8, rect.top - height - gap);

    return { top, left };
  };

  const toggleChatMenu = (
    event: React.MouseEvent<HTMLButtonElement>,
    id: string
  ) => {
    event.stopPropagation();

    if (menuChatId === id) {
      closeMenus();
      return;
    }

    setMenuProjectId(null);
    setMenuChatId(id);
    setMenuPosition(getMenuPosition(event, 132));
  };

  const toggleProjectMenu = (
    event: React.MouseEvent<HTMLButtonElement>,
    id: string
  ) => {
    event.stopPropagation();

    if (menuProjectId === id) {
      closeMenus();
      return;
    }

    setMenuChatId(null);
    setMenuProjectId(id);
    setMenuPosition(getMenuPosition(event, 88));
  };

  const matchesSearch = (chat: ChatItem) =>
    chat.title.toLowerCase().includes(q.toLowerCase());

  // Pinned + Recents contain ALL chats (normal + project chats)
  const visibleChats = p.chats.filter(matchesSearch);
  const pinned = visibleChats.filter((chat) => chat.isPinned);
  const recent = visibleChats.filter((chat) => !chat.isPinned);

  // ADDED: while searching, always show every match (no "View all" needed)
  const searching = q.trim().length > 0;

  const pinnedShown =
    searching || showAllPinned ? pinned : pinned.slice(0, VISIBLE_CHATS);

  const recentShown =
    searching || showAllRecent ? recent : recent.slice(0, VISIBLE_CHATS);

  // Chats that belong to one project (shown nested under the open project)
  const chatsOfProject = (projectId: string) =>
    p.chats
      .filter(
        (chat) =>
          String(chat.projectId || "") === projectId &&
          matchesSearch(chat)
      )
      .sort((a, b) => Number(b.isPinned) - Number(a.isPinned));

  const createProject = () => {
    const name = prompt("Enter project name");

    if (name?.trim()) {
      p.onCreateProject(name.trim());
    }
  };

  const renameChat = (chat: ChatItem) => {
    const title = prompt("Rename chat", chat.title);

    if (title?.trim()) {
      p.onRename(chat._id, title.trim());
    }

    closeMenus();
  };

  const renameProject = (project: ProjectItem) => {
    const name = prompt("Rename project", project.name);

    if (name?.trim()) {
      p.onRenameProject?.(project._id, name.trim());
    }

    closeMenus();
  };

  const deleteChat = (chat: ChatItem) => {
    if (confirm(`Delete "${chat.title}"? This cannot be undone.`)) {
      p.onDelete(chat._id);
    }

    closeMenus();
  };

  const deleteProject = (project: ProjectItem) => {
    const confirmed = confirm(
      `Delete "${project.name}"? Its chats will be kept.`
    );

    if (confirmed) {
      p.onDeleteProject(project._id);
    }

    closeMenus();
  };

  const NavItem = ({
    icon: Icon,
    label,
    onClick,
    href,
  }: {
    icon: any;
    label: string;
    onClick?: () => void;
    href?: string;
  }) => {
    const classes =
      "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition hover:bg-gray-200 dark:hover:bg-zinc-900";

    const content = (
      <>
        <Icon className="h-[19px] w-[19px] shrink-0" />
        {!collapsed && <span>{label}</span>}
      </>
    );

    if (href) {
      return (
        <Link
          href={href}
          title={collapsed ? label : undefined}
          className={classes}
        >
          {content}
        </Link>
      );
    }

    return (
      <button
        onClick={onClick}
        title={collapsed ? label : undefined}
        className={classes}
      >
        {content}
      </button>
    );
  };

  const ChatRow = ({
    c,
    nested = false,
  }: {
    c: ChatItem;
    nested?: boolean;
  }) => {
    const projectName = c.projectId
      ? p.projects.find((pr) => pr._id === String(c.projectId))?.name
      : undefined;

    return (
      <div
        className={`group relative flex items-center gap-2 rounded-lg px-2.5 py-2 cursor-pointer transition ${
          c._id === p.activeId
            ? "bg-gray-200 dark:bg-zinc-800"
            : "hover:bg-gray-100 dark:hover:bg-zinc-900"
        }`}
        onClick={() => {
          closeMenus();
          p.onOpen(c._id);
          p.onClose();
        }}
      >
        {c.isPinned && (
          <Pin className="h-3 w-3 shrink-0 text-indigo-500" />
        )}

        {!nested && c.projectId && (
          <span
            title={projectName ? `Project: ${projectName}` : "Project chat"}
            className="shrink-0"
          >
            <Folder className="h-3 w-3 text-gray-400" />
          </span>
        )}

        <span className="min-w-0 flex-1 truncate text-sm">{c.title}</span>

        <button
          data-menu-area
          type="button"
          title="Chat options"
          onClick={(e) => toggleChatMenu(e, c._id)}
          className={`shrink-0 rounded-md p-1 hover:bg-gray-200 dark:hover:bg-zinc-700 ${
            menuChatId === c._id
              ? "opacity-100"
              : "opacity-100 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100"
          }`}
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>
      </div>
    );
  };

  // ADDED: "View all (N)" / "Show less" button
  const ViewAllButton = ({
    total,
    expanded,
    onToggle,
  }: {
    total: number;
    expanded: boolean;
    onToggle: () => void;
  }) => {
    if (searching || total <= VISIBLE_CHATS) return null;

    return (
      <button
        type="button"
        onClick={onToggle}
        className="mt-1 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium text-indigo-600 hover:bg-gray-100 dark:text-indigo-300 dark:hover:bg-zinc-900"
      >
        {expanded ? (
          <ChevronUp className="h-4 w-4" />
        ) : (
          <ChevronDown className="h-4 w-4" />
        )}

        {expanded ? "Show less" : `View all (${total})`}
      </button>
    );
  };

  // PORTAL CHAT MENU
  const activeChat = p.chats.find((c) => c._id === menuChatId);

  const chatMenu =
    mounted && activeChat && menuPosition
      ? createPortal(
          <div
            data-menu-area
            onClick={(e) => e.stopPropagation()}
            style={{
              position: "fixed",
              top: menuPosition.top,
              left: menuPosition.left,
              zIndex: 99999,
            }}
            className="w-44 rounded-xl border border-gray-200 bg-white p-1.5 shadow-2xl dark:border-zinc-700 dark:bg-zinc-900"
          >
            <button
              onClick={() => renameChat(activeChat)}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-gray-100 dark:hover:bg-zinc-800"
            >
              <Pencil className="h-4 w-4" />
              Rename
            </button>

            <button
              onClick={() => {
                p.onPin(activeChat._id, !activeChat.isPinned);
                closeMenus();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-gray-100 dark:hover:bg-zinc-800"
            >
              {activeChat.isPinned ? (
                <PinOff className="h-4 w-4" />
              ) : (
                <Pin className="h-4 w-4" />
              )}

              {activeChat.isPinned ? "Unpin" : "Pin"}
            </button>

            <button
              onClick={() => deleteChat(activeChat)}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </button>
          </div>,
          document.body
        )
      : null;

  // PORTAL PROJECT MENU
  const activeProject = p.projects.find(
    (pr) => pr._id === menuProjectId
  );

  const projectMenu =
    mounted && activeProject && menuPosition
      ? createPortal(
          <div
            data-menu-area
            onClick={(e) => e.stopPropagation()}
            style={{
              position: "fixed",
              top: menuPosition.top,
              left: menuPosition.left,
              zIndex: 99999,
            }}
            className="w-44 rounded-xl border border-gray-200 bg-white p-1.5 shadow-2xl dark:border-zinc-700 dark:bg-zinc-900"
          >
            <button
              onClick={() => renameProject(activeProject)}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-gray-100 dark:hover:bg-zinc-800"
            >
              <Pencil className="h-4 w-4" />
              Rename
            </button>

            <button
              onClick={() => deleteProject(activeProject)}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </button>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      {chatMenu}
      {projectMenu}

      {p.open && (
        <div
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          onClick={p.onClose}
        />
      )}

      <aside
        className={`fixed md:static z-40 inset-y-0 left-0 flex flex-col
         bg-gray-50 dark:bg-[#0a0c18] border-r border-gray-200 dark:border-zinc-800
          transition-all duration-300 ease-in-out
          ${collapsed ? "w-[68px]" : "w-72 max-w-[85vw]"}
          ${
            p.open
              ? "translate-x-0"
              : "-translate-x-full md:translate-x-0"
          }`}
      >
        {/* HEADER */}
        <div
          className={`flex h-[60px] shrink-0 items-center ${
            collapsed ? "justify-center px-2" : "justify-between px-4"
          }`}
        >
          {collapsed ? (
            <button
              onClick={() => setCollapsed(false)}
              title="Expand sidebar"
              className="rounded-lg p-2 hover:bg-gray-200 dark:hover:bg-zinc-900"
            >
              <Bot className="h-6 w-6" />
            </button>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <Bot className="h-6 w-6" />
                <span className="text-lg font-bold tracking-tight">
                  Quorix AI
                </span>
              </div>

              <div className="flex items-center gap-1">
                <button
                  onClick={() => {
                    setSearchOpen(!searchOpen);
                    setQ("");
                  }}
                  title="Search"
                  className="rounded-lg p-2 hover:bg-gray-200 dark:hover:bg-zinc-900"
                >
                  <Search className="h-4 w-4" />
                </button>

                <ThemeToggle />

                <button
                  onClick={() => setCollapsed(true)}
                  title="Collapse sidebar"
                  className="hidden rounded-lg p-2 hover:bg-gray-200 dark:hover:bg-zinc-900 md:block"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>

                <button
                  onClick={p.onClose}
                  className="rounded-lg p-2 hover:bg-gray-200 dark:hover:bg-zinc-900 md:hidden"
                  title="Close sidebar"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </>
          )}
        </div>

        {/* COLLAPSED THEME CONTROL */}
        {collapsed && (
          <div className="flex justify-center pb-2">
            <ThemeToggle />
          </div>
        )}

        {/* SEARCH */}
        {!collapsed && searchOpen && (
          <div className="px-3 pb-2">
            <div className="flex items-center gap-2 rounded-lg border border-gray-300 px-2 dark:border-zinc-700">
              <Search className="h-4 w-4 opacity-50" />

              <input
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search conversations..."
                className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none"
              />

              <button
                onClick={() => {
                  setQ("");
                  setSearchOpen(false);
                }}
              >
                <X className="h-4 w-4 opacity-60" />
              </button>
            </div>
          </div>
        )}

        {/* NAVIGATION */}
        <div
          className={`shrink-0 space-y-1 ${
            collapsed ? "px-2" : "px-3"
          }`}
        >
          <NavItem
            icon={Plus}
            label="New chat"
            onClick={() => {
              closeMenus();
              p.onNew();
              p.onClose();
            }}
          />

          <NavItem icon={ImageIcon} label="Library" href="/library" />

                    {/* CHANGED: Explore now opens the /explore page (nearby places) */}
          <NavItem icon={Sparkles} label="Explore" href="/explore" />
        </div>

        {/* COLLAPSED QUICK ICONS */}
        {collapsed && (
          <div className="mt-4 flex flex-col items-center gap-3 border-t border-gray-200 pt-4 dark:border-zinc-800">
            <button
              title="Search"
              onClick={() => {
                setCollapsed(false);
                setSearchOpen(true);
              }}
              className="rounded-lg p-2.5 hover:bg-gray-200 dark:hover:bg-zinc-900"
            >
              <Search className="h-5 w-5" />
            </button>

            <button
              title="Projects"
              onClick={() => setCollapsed(false)}
              className="rounded-lg p-2.5 hover:bg-gray-200 dark:hover:bg-zinc-900"
            >
              <Folder className="h-5 w-5" />
            </button>

            <button
              title="Pinned"
              onClick={() => setCollapsed(false)}
              className="rounded-lg p-2.5 hover:bg-gray-200 dark:hover:bg-zinc-900"
            >
              <Pin className="h-5 w-5" />
            </button>
          </div>
        )}

        {/* PROJECTS AND CHATS (CHANGED: thin scrollbar when the list is long) */}
        {!collapsed && (
          <div className="mt-5 flex-1 space-y-5 overflow-y-auto overflow-x-hidden px-3 pb-3 no-scrollbar">
            {/* PROJECTS */}
            <section>
              <div className="mb-2 flex items-center justify-between px-2">
                <span className="text-xs font-semibold text-gray-500">
                  Projects
                </span>

                <button
                  title="Create project"
                  onClick={createProject}
                  className="rounded-md p-1.5 hover:bg-gray-200 dark:hover:bg-zinc-800"
                >
                  <FolderPlus className="h-4 w-4" />
                </button>
              </div>

              {p.projects.map((pr) => (
                <div key={pr._id}>
                  <div
                    className={`group relative flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm ${
                      p.activeProjectId === pr._id
                        ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
                        : "hover:bg-gray-100 dark:hover:bg-zinc-900"
                    }`}
                    onClick={() => {
                      closeMenus();
                      p.onSelectProject(pr._id);
                      p.onClose();
                      setQ("");
                    }}
                  >
                    <Folder className="h-4 w-4 shrink-0" />

                    <span className="min-w-0 flex-1 truncate">{pr.name}</span>

                    <button
                      data-menu-area
                      type="button"
                      title="Project options"
                      onClick={(e) => toggleProjectMenu(e, pr._id)}
                      className={`shrink-0 rounded-md p-1 hover:bg-gray-200 dark:hover:bg-zinc-700 ${
                        menuProjectId === pr._id
                          ? "opacity-100"
                          : "opacity-100 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100"
                      }`}
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Chats of the open project, nested under it */}
                  {p.activeProjectId === pr._id && (
                    <div className="ml-5 mb-1 mt-0.5 border-l border-gray-200 pl-2 dark:border-zinc-800">
                      {chatsOfProject(pr._id).map((c) => (
                        <ChatRow key={c._id} c={c} nested />
                      ))}

                      {chatsOfProject(pr._id).length === 0 && (
                        <p className="px-2 py-2 text-xs text-gray-500">No chats</p>
                      )}
                    </div>
                  )}
                </div>
              ))}

              {p.projects.length === 0 && (
                <p className="px-2 py-2 text-xs text-gray-500">
                  No projects
                </p>
              )}
            </section>

            {/* PINNED (CHANGED: limited + View all) */}
            <section>
              <div className="mb-2 flex items-center gap-2 px-2">
                <Pin className="h-3.5 w-3.5 text-indigo-500" />

                <span className="text-xs font-semibold text-gray-500">
                  Pinned
                </span>
              </div>

              {pinnedShown.map((c) => (
                <ChatRow key={c._id} c={c} />
              ))}

              {pinned.length === 0 && (
                <p className="px-2 py-2 text-xs text-gray-500">
                  No pinned chats
                </p>
              )}

              <ViewAllButton
                total={pinned.length}
                expanded={showAllPinned}
                onToggle={() => setShowAllPinned((value) => !value)}
              />
            </section>

            {/* RECENTS (CHANGED: limited + View all) */}
            <section>
              <div className="mb-2 px-2">
                <span className="text-xs font-semibold text-gray-500">
                  Recents
                </span>
              </div>

              {recentShown.map((c) => (
                <ChatRow key={c._id} c={c} />
              ))}

              {recent.length === 0 && (
                <p className="px-2 py-2 text-xs text-gray-500">
                  No recent chats
                </p>
              )}

              <ViewAllButton
                total={recent.length}
                expanded={showAllRecent}
                onToggle={() => setShowAllRecent((value) => !value)}
              />
            </section>
          </div>
        )}

        {/* USER FOOTER */}
        <div
          className={`mt-auto flex shrink-0 items-center border-t border-gray-200 p-3 dark:border-zinc-800 ${
            collapsed ? "justify-center" : "gap-2"
          }`}
        >
          <div
            title={p.userName || "User"}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-sm font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300"
          >
            {p.userName?.charAt(0)?.toUpperCase() || "U"}
          </div>

          {!collapsed && (
            <>
              <span className="min-w-0 flex-1 truncate text-sm font-medium">
                {p.userName || "User"}
              </span>

              <button
                title="Log out"
                onClick={p.onLogout}
                className="shrink-0 rounded-lg p-2 hover:bg-gray-200 dark:hover:bg-zinc-800"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      </aside>
    </>
  );
}