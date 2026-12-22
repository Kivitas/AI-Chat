import {
  Archive,
  ChevronRight,
  Clapperboard,
  Code2,
  KeyRound,
  MessageSquare,
  PanelLeftClose,
  Plus,
  Search,
  Settings,
  Sparkles,
  Star,
  Wrench,
} from "lucide-react";
import type { ReactNode } from "react";
import type { AppSnapshot, ChatRecord, ViewId } from "../types";
import { chatPreview, fmtShortDate, groupChatsByDate } from "../lib/utils";

const NAV_VIEWS: Array<{ id: ViewId; label: string; icon: ReactNode }> = [
  { id: "chat", label: "Chat", icon: <MessageSquare size={15} /> },
  { id: "code", label: "Code", icon: <Code2 size={15} /> },
  { id: "studio", label: "Studio", icon: <Clapperboard size={15} /> },
  { id: "providers", label: "Providers", icon: <KeyRound size={15} /> },
  { id: "models", label: "Models", icon: <Wrench size={15} /> },
  { id: "settings", label: "Settings", icon: <Settings size={15} /> },
  { id: "backups", label: "Backups", icon: <Archive size={15} /> },
  { id: "diagnostics", label: "Diagnostics", icon: <Sparkles size={15} /> },
];

interface SidebarProps {
  collapsed: boolean;
  view: ViewId;
  activeChatId: string | null;
  chats: ChatRecord[];
  chatSearch: string;
  showArchived: boolean;
  readyProviderCount: number;
  remoteProvidersEnabled: boolean;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onToggleCollapse: () => void;
  onSelectView: (view: ViewId) => void;
  onSearchChange: (q: string) => void;
  onToggleArchived: () => void;
  onNewChat: () => void;
  onSelectChat: (chatId: string) => void;
  onContextMenu: (e: React.MouseEvent<HTMLElement>, chatId: string) => void;
  onToggleFavorite: (chatId: string) => void;
  snap: AppSnapshot;
}

export function Sidebar({
  collapsed,
  view,
  activeChatId,
  chats,
  chatSearch,
  showArchived,
  readyProviderCount,
  remoteProvidersEnabled,
  searchInputRef,
  onToggleCollapse,
  onSelectView,
  onSearchChange,
  onToggleArchived,
  onNewChat,
  onSelectChat,
  onContextMenu,
  onToggleFavorite,
}: SidebarProps) {
  const groups = groupChatsByDate(chats);

  return (
    <aside className="sidebar" aria-label="Sidebar navigation">
      <header className="brand">
        <div className="brand-badge" aria-hidden="true">AI</div>
        {!collapsed && (
          <div className="brand-text">
            <strong>AI Chat</strong>
            <span className="tiny">
              {remoteProvidersEnabled && readyProviderCount > 0
                ? `Local + ${readyProviderCount} API`
                : "Local · Offline"}
            </span>
          </div>
        )}
        <button
          className="icon-button subtle"
          type="button"
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          onClick={onToggleCollapse}
        >
          {collapsed ? <ChevronRight size={15} /> : <PanelLeftClose size={15} />}
        </button>
      </header>

      {!collapsed && (
        <div className="sidebar-cta-wrap">
          <button
            id="sidebar-new-chat-btn"
            className="sidebar-new-chat-btn"
            type="button"
            onClick={onNewChat}
          >
            <Plus size={15} />
            <span>New chat</span>
            <kbd>⌘N</kbd>
          </button>
        </div>
      )}

      <nav className="nav-list">
        {NAV_VIEWS.map((v) => (
          <button
            key={v.id}
            id={`nav-${v.id}`}
            className={`nav-button${view === v.id ? " active" : ""}`}
            type="button"
            title={v.label}
            aria-current={view === v.id ? "page" : undefined}
            onClick={() => onSelectView(v.id)}
          >
            {v.icon}
            {!collapsed && <span>{v.label}</span>}
            {!collapsed && v.id === "providers" && readyProviderCount > 0 && (
              <span className="nav-badge">{readyProviderCount}</span>
            )}
          </button>
        ))}
      </nav>

      {!collapsed && view === "chat" && (
        <div className="sidebar-chat-section">
          <div className="sidebar-section-head">
            <label className="search-box">
              <Search size={13} />
              <input
                ref={searchInputRef}
                value={chatSearch}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search chats…"
                aria-label="Search chats"
              />
            </label>
            <button
              className={`icon-button compact${showArchived ? " active-icon" : ""}`}
              title={showArchived ? "Showing archived chats" : "Show archived chats"}
              aria-label={showArchived ? "Hide archived chats" : "Show archived chats"}
              type="button"
              onClick={onToggleArchived}
            >
              <Archive size={13} />
            </button>
          </div>

          <div className="chat-items">
            {groups.length === 0 ? (
              <p className="sidebar-empty">
                {chatSearch.trim()
                  ? "No matching chats"
                  : showArchived
                    ? "No archived chats"
                    : "No chats yet"}
              </p>
            ) : (
              groups.map((group) => (
                <div key={group.label} className="chat-group">
                  <div className="chat-group-label">{group.label}</div>
                  {group.items.map((c) => (
                    <div
                      key={c.id}
                      className={`chat-item-wrap${c.id === activeChatId ? " active" : ""}`}
                      data-chat-ctx={c.id}
                      onContextMenu={(e) => onContextMenu(e, c.id)}
                    >
                      <button
                        className={`chat-item${c.id === activeChatId ? " active" : ""}`}
                        type="button"
                        onClick={() => onSelectChat(c.id)}
                      >
                        <div className="chat-item-top">
                          <span className="chat-item-title">
                            {c.favorite && <Star size={10} className="chat-pin-icon" fill="currentColor" />}
                            <span className="chat-item-title-text">{c.title}</span>
                          </span>
                          <span className="chat-item-date">{fmtShortDate(c.updatedAt)}</span>
                        </div>
                        <span className="chat-item-preview">{chatPreview(c)}</span>
                      </button>
                      <button
                        type="button"
                        className="chat-item-quick-star"
                        title={c.favorite ? "Unpin chat" : "Pin chat"}
                        aria-label={c.favorite ? "Unpin chat" : "Pin chat"}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(c.id);
                        }}
                      >
                        <Star size={11} fill={c.favorite ? "currentColor" : "none"} />
                      </button>
                    </div>
                  ))}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
