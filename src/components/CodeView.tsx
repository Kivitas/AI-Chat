import {
  Check,
  CheckCircle2,
  FileCode2,
  FilePlus2,
  FolderGit2,
  FolderOpen,
  GitBranch,
  Play,
  RefreshCw,
  Save,
  Search,
  Send,
  Square,
  Terminal,
  Trash2,
  Wand2,
  X,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MessageRenderer } from "../MessageRenderer";
import { backend } from "../lib/backend";
import { CODE_SLASH_PRESETS } from "../lib/constants";
import {
  buildClientPatchDiff,
  parseToolCallsClient,
  parseUnifiedDiff,
  type ParsedToolCall,
} from "../lib/diff";
import type {
  AppSnapshot,
  ChatRecord,
  CommandOutput,
  FolderContext,
  ModelRecord,
  ProviderStatus,
  WorkspaceGitStatus,
  WorkspaceSearchHit,
} from "../types";
import { CodeEditorSurface } from "./CodeEditorSurface";
import { ModelPicker } from "./ModelPicker";

interface OpenTab {
  relPath: string;
  content: string;
  original: string;
  kind: "code" | "diff";
}

interface CodeViewProps {
  snap: AppSnapshot;
  activeChat: ChatRecord | null;
  chatModels: ModelRecord[];
  providers: ProviderStatus[];
  isGenerating: boolean;
  busy: boolean;
  onSelectModel: (modelId: string) => void;
  onManageProviders: () => void;
  onPickWorkspace: () => Promise<void>;
  onSendAgentPrompt: (prompt: string) => Promise<AppSnapshot | null>;
  onApplyMessageTools: (chatId: string, messageId: string) => Promise<AppSnapshot | null>;
  onContinueAgent: (chatId: string) => Promise<AppSnapshot | null>;
  onStopGeneration: () => void;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}

function fileExtLang(relPath: string): string {
  const lower = relPath.toLowerCase();
  if (lower.endsWith(".ts") || lower.endsWith(".tsx")) return "TypeScript";
  if (lower.endsWith(".js") || lower.endsWith(".jsx")) return "JavaScript";
  if (lower.endsWith(".rs")) return "Rust";
  if (lower.endsWith(".py")) return "Python";
  if (lower.endsWith(".css")) return "CSS";
  if (lower.endsWith(".html")) return "HTML";
  if (lower.endsWith(".json")) return "JSON";
  if (lower.endsWith(".md")) return "Markdown";
  if (lower.endsWith(".toml")) return "TOML";
  if (lower.endsWith(".yml") || lower.endsWith(".yaml")) return "YAML";
  return "Text";
}

export function CodeView({
  activeChat,
  chatModels,
  providers,
  isGenerating,
  busy,
  onSelectModel,
  onManageProviders,
  onPickWorkspace,
  onSendAgentPrompt,
  onApplyMessageTools,
  onContinueAgent,
  onStopGeneration,
  onError,
  onNotice,
}: CodeViewProps) {
  const workspaceRoot = activeChat?.settings.contextFolderPath ?? "";
  const [leftTab, setLeftTab] = useState<"files" | "search" | "git">("files");
  const [folder, setFolder] = useState<FolderContext | null>(null);
  const [loadingFolder, setLoadingFolder] = useState(false);

  const [openTabs, setOpenTabs] = useState<OpenTab[]>([]);
  const [activeTabPath, setActiveTabPath] = useState<string | null>(null);
  const [newFileName, setNewFileName] = useState("");
  const [showNewFile, setShowNewFile] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchHits, setSearchHits] = useState<WorkspaceSearchHit[]>([]);
  const [searching, setSearching] = useState(false);

  const [gitStatus, setGitStatus] = useState<WorkspaceGitStatus | null>(null);
  const [terminalOpen, setTerminalOpen] = useState(true);
  const [terminalCmd, setTerminalCmd] = useState("");
  const [terminalHistory, setTerminalHistory] = useState<CommandOutput[]>([]);
  const [runningCmd, setRunningCmd] = useState(false);

  const [agentInput, setAgentInput] = useState("");
  const [autoApply, setAutoApply] = useState(false);
  const [dismissedCalls, setDismissedCalls] = useState<Record<string, boolean>>({});
  const autoLoopRef = useRef(0);
  const agentEndRef = useRef<HTMLDivElement>(null);

  const activeTab = useMemo(
    () => openTabs.find((t) => t.relPath === activeTabPath) ?? null,
    [openTabs, activeTabPath],
  );

  const loadWorkspace = useCallback(async () => {
    if (!workspaceRoot) {
      setFolder(null);
      setGitStatus(null);
      return;
    }
    setLoadingFolder(true);
    try {
      const [ctx, git] = await Promise.all([
        backend.readChatFolder(workspaceRoot),
        backend.getWorkspaceGitStatus(workspaceRoot).catch(() => null),
      ]);
      setFolder(ctx);
      if (git) setGitStatus(git);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoadingFolder(false);
    }
  }, [workspaceRoot, onError]);

  useEffect(() => {
    if (!workspaceRoot) return;
    let cancelled = false;
    Promise.all([
      backend.readChatFolder(workspaceRoot),
      backend.getWorkspaceGitStatus(workspaceRoot).catch(() => null),
    ])
      .then(([ctx, git]) => {
        if (cancelled) return;
        setFolder(ctx);
        if (git) setGitStatus(git);
      })
      .catch((e) => {
        if (!cancelled) onError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceRoot, onError]);

  const openFile = useCallback(
    async (relPath: string) => {
      if (!workspaceRoot) return;
      const existing = openTabs.find((t) => t.relPath === relPath && t.kind === "code");
      if (existing) {
        setActiveTabPath(relPath);
        return;
      }
      try {
        const content = await backend.readWorkspaceFile(workspaceRoot, relPath);
        setOpenTabs((prev) => [
          ...prev.filter((t) => t.relPath !== relPath),
          { relPath, content, original: content, kind: "code" },
        ]);
        setActiveTabPath(relPath);
      } catch (e) {
        onError(e instanceof Error ? e.message : String(e));
      }
    },
    [workspaceRoot, openTabs, onError],
  );

  const openDiffTab = useCallback((label: string, diffText: string) => {
    const key = `diff:${label}`;
    setOpenTabs((prev) => [
      ...prev.filter((t) => t.relPath !== key),
      { relPath: key, content: diffText, original: diffText, kind: "diff" },
    ]);
    setActiveTabPath(key);
  }, []);

  const saveActiveFile = useCallback(async () => {
    if (!workspaceRoot || !activeTab || activeTab.kind !== "code") return;
    try {
      await backend.writeWorkspaceFile(workspaceRoot, activeTab.relPath, activeTab.content);
      setOpenTabs((prev) =>
        prev.map((t) =>
          t.relPath === activeTab.relPath ? { ...t, original: t.content } : t,
        ),
      );
      onNotice(`Saved ${activeTab.relPath}`);
      void loadWorkspace();
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    }
  }, [workspaceRoot, activeTab, onError, onNotice, loadWorkspace]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        if (activeTab && activeTab.kind === "code") {
          e.preventDefault();
          void saveActiveFile();
        }
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeTab, saveActiveFile]);

  async function handleCreateFile() {
    const rel = newFileName.trim();
    if (!workspaceRoot || !rel) return;
    try {
      await backend.createWorkspaceFile(workspaceRoot, rel, "");
      setNewFileName("");
      setShowNewFile(false);
      await loadWorkspace();
      await openFile(rel);
      onNotice(`Created ${rel}`);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    }
  }

  async function handleDeleteFile(relPath: string) {
    if (!workspaceRoot) return;
    try {
      await backend.deleteWorkspaceFile(workspaceRoot, relPath);
      setOpenTabs((prev) => prev.filter((t) => t.relPath !== relPath));
      if (activeTabPath === relPath) setActiveTabPath(null);
      await loadWorkspace();
      onNotice(`Deleted ${relPath}`);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    }
  }

  async function handleSearch() {
    if (!workspaceRoot || !searchQuery.trim()) return;
    setSearching(true);
    try {
      const hits = await backend.searchWorkspaceFiles(workspaceRoot, searchQuery.trim());
      setSearchHits(hits);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setSearching(false);
    }
  }

  async function handleRunCommand(cmdOverride?: string) {
    const cmd = (cmdOverride ?? terminalCmd).trim();
    if (!workspaceRoot || !cmd || runningCmd) return;
    setTerminalOpen(true);
    setRunningCmd(true);
    try {
      const result = await backend.runWorkspaceCommand(workspaceRoot, cmd);
      setTerminalHistory((prev) => [...prev.slice(-19), result]);
      if (!cmdOverride) setTerminalCmd("");
      const git = await backend.getWorkspaceGitStatus(workspaceRoot).catch(() => null);
      if (git) setGitStatus(git);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setRunningCmd(false);
    }
  }

  async function handleSendAgent(customPrompt?: string) {
    const raw = (customPrompt ?? agentInput).trim();
    if (!raw || !activeChat || isGenerating) return;
    const contextHeader =
      activeTab && activeTab.kind === "code"
        ? `[Active file: ${activeTab.relPath}]\n`
        : "";
    if (!customPrompt) setAgentInput("");
    autoLoopRef.current = 0;
    const updated = await onSendAgentPrompt(`${contextHeader}${raw}`);
    if (autoApply && updated) {
      await maybeAutoApply(updated);
    }
  }

  async function maybeAutoApply(snapAfter: AppSnapshot) {
    if (!autoApply || !activeChat) return;
    let curr = snapAfter;
    while (autoLoopRef.current < 4) {
      const chat = curr.chats.find((c) => c.id === activeChat.id);
      if (!chat) break;
      const last = [...chat.messages].reverse().find((m) => m.role === "assistant");
      if (!last || !last.text.includes("<tool_call>")) break;
      autoLoopRef.current += 1;
      const applied = await onApplyMessageTools(chat.id, last.id);
      if (!applied) break;
      await loadWorkspace();
      const continued = await onContinueAgent(chat.id);
      if (!continued) break;
      curr = continued;
    }
  }

  async function handleApplyMessage(messageId: string) {
    if (!activeChat) return;
    const updated = await onApplyMessageTools(activeChat.id, messageId);
    if (updated) {
      await loadWorkspace();
      onNotice("Applied tool calls to workspace");
    }
  }

  useEffect(() => {
    agentEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [activeChat?.messages.length]);

  const activeLineCount = activeTab ? activeTab.content.split("\n").length : 0;
  const recentMessages = useMemo(
    () => (activeChat?.messages ?? []).slice(-18),
    [activeChat?.messages],
  );
  const lastCmd = terminalHistory[terminalHistory.length - 1];

  return (
    <div className="code-workbench">
      {/* ── Top bar ── */}
      <header className="code-topbar">
        <div className="code-topbar-left">
          <FileCode2 size={16} />
          <strong>Code Mode</strong>
          <button type="button" className="secondary-button compact" onClick={() => void onPickWorkspace()}>
            <FolderOpen size={13} />
            <span>{workspaceRoot ? workspaceRoot.split(/[/\\]/).pop() || workspaceRoot : "Open folder"}</span>
          </button>
          {gitStatus?.isRepo && (
            <span className="code-branch-pill">
              <GitBranch size={12} />
              {gitStatus.branch || "HEAD"}
              {gitStatus.statusLines.length > 0 && <small>{gitStatus.statusLines.length}</small>}
            </span>
          )}
        </div>
        <div className="code-topbar-right">
          <label className="code-toggle" title="Automatically apply agent tool calls up to 4 steps">
            <input
              type="checkbox"
              checked={autoApply}
              onChange={(e) => setAutoApply(e.target.checked)}
            />
            <span>Auto-apply loop</span>
          </label>
          <button
            type="button"
            className={`secondary-button compact${terminalOpen ? " active-btn" : ""}`}
            onClick={() => setTerminalOpen((v) => !v)}
          >
            <Terminal size={13} />
            <span>Terminal</span>
          </button>
          <button
            type="button"
            className="icon-button compact"
            title="Refresh workspace"
            onClick={() => void loadWorkspace()}
          >
            <RefreshCw size={13} className={loadingFolder ? "spin" : ""} />
          </button>
        </div>
      </header>

      <div className="code-panes">
        {/* ── Left Pane: Files / Search / Git ── */}
        <aside className="code-left-pane">
          <div className="code-pane-tabs">
            <button
              type="button"
              className={leftTab === "files" ? "active" : ""}
              onClick={() => setLeftTab("files")}
            >
              Files
            </button>
            <button
              type="button"
              className={leftTab === "search" ? "active" : ""}
              onClick={() => setLeftTab("search")}
            >
              Search
            </button>
            <button
              type="button"
              className={leftTab === "git" ? "active" : ""}
              onClick={() => setLeftTab("git")}
            >
              Git{gitStatus?.statusLines.length ? ` (${gitStatus.statusLines.length})` : ""}
            </button>
          </div>

          {!workspaceRoot ? (
            <div className="code-empty-pane">
              <FolderGit2 size={28} />
              <strong>No workspace open</strong>
              <p>Attach a project folder to browse files, run commands, edit diffs, and code with any AI model.</p>
              <button type="button" className="primary-button compact" onClick={() => void onPickWorkspace()}>
                <FolderOpen size={13} /> Open workspace folder
              </button>
            </div>
          ) : leftTab === "files" ? (
            <div className="code-files-wrap">
              <div className="code-files-bar">
                <span className="tiny muted">{folder?.totalFiles ?? 0} files</span>
                <button
                  type="button"
                  className="icon-button compact"
                  title="New file"
                  onClick={() => setShowNewFile((v) => !v)}
                >
                  <FilePlus2 size={13} />
                </button>
              </div>
              {showNewFile && (
                <div className="code-new-file">
                  <input
                    autoFocus
                    placeholder="src/example.ts"
                    value={newFileName}
                    onChange={(e) => setNewFileName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void handleCreateFile();
                      if (e.key === "Escape") setShowNewFile(false);
                    }}
                  />
                  <button type="button" className="icon-button compact" onClick={() => void handleCreateFile()}>
                    <Check size={12} />
                  </button>
                </div>
              )}
              <div className="code-file-list">
                {(folder?.files ?? []).map((f) => (
                  <div
                    key={f.relPath}
                    className={`code-file-row${activeTabPath === f.relPath ? " active" : ""}`}
                  >
                    <button type="button" className="code-file-btn" onClick={() => void openFile(f.relPath)}>
                      <FileCode2 size={12} />
                      <span title={f.relPath}>{f.relPath}</span>
                    </button>
                    <button
                      type="button"
                      className="code-file-del"
                      title={`Delete ${f.relPath}`}
                      onClick={() => void handleDeleteFile(f.relPath)}
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : leftTab === "search" ? (
            <div className="code-search-wrap">
              <div className="code-search-bar">
                <Search size={12} />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search across files…"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void handleSearch();
                  }}
                />
                <button type="button" className="secondary-button compact" onClick={() => void handleSearch()}>
                  {searching ? "…" : "Go"}
                </button>
              </div>
              <div className="code-search-results">
                {searchHits.length === 0 ? (
                  <p className="tiny muted code-pad">Press Enter to search the workspace.</p>
                ) : (
                  searchHits.map((hit, idx) => (
                    <button
                      key={`${hit.relPath}:${hit.line}:${idx}`}
                      type="button"
                      className="code-search-hit"
                      onClick={() => void openFile(hit.relPath)}
                    >
                      <strong>{hit.relPath}:{hit.line}</strong>
                      <span>{hit.text}</span>
                    </button>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="code-git-wrap">
              {!gitStatus?.isRepo ? (
                <p className="tiny muted code-pad">This folder is not a Git repository.</p>
              ) : (
                <>
                  <div className="code-git-head">
                    <GitBranch size={13} />
                    <strong>{gitStatus.branch}</strong>
                  </div>
                  {gitStatus.statusLines.length === 0 ? (
                    <p className="tiny muted code-pad">Working tree clean.</p>
                  ) : (
                    <div className="code-git-list">
                      {gitStatus.statusLines.map((line, i) => (
                        <button
                          key={`${line}-${i}`}
                          type="button"
                          className="code-git-row"
                          onClick={() => {
                            if (gitStatus.diffSummary) {
                              openDiffTab("git diff", gitStatus.diffSummary);
                            }
                          }}
                        >
                          <code>{line}</code>
                        </button>
                      ))}
                    </div>
                  )}
                  {gitStatus.diffSummary && (
                    <button
                      type="button"
                      className="secondary-button compact code-git-diff-btn"
                      onClick={() => openDiffTab("git diff", gitStatus.diffSummary)}
                    >
                      Inspect git diff
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </aside>

        {/* ── Center Pane: Editor / Diff / Terminal ── */}
        <section className="code-center-pane">
          <div className="code-editor-tabs">
            {openTabs.map((t) => {
              const dirty = t.kind === "code" && t.content !== t.original;
              const name = t.kind === "diff" ? t.relPath.replace(/^diff:/, "Diff: ") : t.relPath.split("/").pop() || t.relPath;
              return (
                <div key={t.relPath} className={`code-editor-tab${activeTabPath === t.relPath ? " active" : ""}`}>
                  <button type="button" className="code-editor-tab-label" onClick={() => setActiveTabPath(t.relPath)}>
                    {dirty && <i className="dirty-dot" aria-label="Unsaved changes" />}
                    <span>{name}</span>
                  </button>
                  <button
                    type="button"
                    className="code-editor-tab-close"
                    aria-label={`Close ${name}`}
                    onClick={() => {
                      setOpenTabs((prev) => prev.filter((item) => item.relPath !== t.relPath));
                      if (activeTabPath === t.relPath) {
                        const rest = openTabs.filter((item) => item.relPath !== t.relPath);
                        setActiveTabPath(rest[rest.length - 1]?.relPath ?? null);
                      }
                    }}
                  >
                    <X size={11} />
                  </button>
                </div>
              );
            })}
            {activeTab?.kind === "code" && (
              <div className="code-editor-tab-actions">
                <button
                  type="button"
                  className="secondary-button compact"
                  disabled={activeTab.content === activeTab.original}
                  onClick={() => void saveActiveFile()}
                >
                  <Save size={12} /> Save
                </button>
              </div>
            )}
          </div>

          <div className="code-editor-body">
            {!activeTab ? (
              <div className="code-empty-pane">
                <FileCode2 size={28} />
                <strong>Select a file to inspect or edit</strong>
                <p>Click any file on the left, open a Git diff, or ask the coding agent on the right to make surgical edits.</p>
              </div>
            ) : activeTab.kind === "diff" ? (
              <div className="code-diff-view">
                {parseUnifiedDiff(activeTab.content).map((line, i) => (
                  <div key={i} className={`diff-line ${line.kind}`}>
                    <span className="diff-ln">{line.oldLine ?? ""}</span>
                    <span className="diff-ln">{line.newLine ?? ""}</span>
                    <span className="diff-prefix">
                      {line.kind === "add" ? "+" : line.kind === "del" ? "-" : " "}
                    </span>
                    <code>{line.text || " "}</code>
                  </div>
                ))}
              </div>
            ) : (
              <CodeEditorSurface
                relPath={activeTab.relPath}
                value={activeTab.content}
                onChange={(next) =>
                  setOpenTabs((prev) =>
                    prev.map((t) =>
                      t.relPath === activeTab.relPath ? { ...t, content: next } : t,
                    ),
                  )
                }
              />
            )}
          </div>

          {activeTab && (
            <div className="code-status-strip">
              <span>{activeTab.relPath}</span>
              <span>
                {activeTab.kind === "diff"
                  ? "Unified diff"
                  : `${fileExtLang(activeTab.relPath)} · ${activeLineCount} lines`}
              </span>
            </div>
          )}

          {terminalOpen && (
            <div className="code-terminal">
              <div className="code-terminal-head">
                <div>
                  <Terminal size={12} />
                  <strong>Terminal</strong>
                  {lastCmd && (
                    <span className={`term-exit${lastCmd.success ? " ok" : " err"}`}>
                      exit {lastCmd.exitCode ?? "?"} · {lastCmd.durationMs}ms
                    </span>
                  )}
                </div>
                <div className="code-terminal-actions">
                  {lastCmd && !lastCmd.success && (
                    <button
                      type="button"
                      className="secondary-button compact"
                      onClick={() =>
                        void handleSendAgent(
                          `The command \`${lastCmd.command}\` failed (exit ${lastCmd.exitCode ?? "?"}).\n\nstderr:\n\`\`\`\n${lastCmd.stderr.slice(0, 1200)}\n\`\`\`\nPlease diagnose and fix it with patch_file.`,
                        )
                      }
                    >
                      <Wand2 size={11} /> Ask AI to fix
                    </button>
                  )}
                  <button
                    type="button"
                    className="icon-button compact"
                    title="Clear terminal"
                    onClick={() => setTerminalHistory([])}
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              </div>

              <div className="code-terminal-output">
                {terminalHistory.length === 0 ? (
                  <div className="tiny muted">Run tests, linters, git commands, or builds inside your workspace.</div>
                ) : (
                  terminalHistory.map((item, idx) => (
                    <div key={`${item.command}-${idx}`} className="term-entry">
                      <div className="term-cmd">$ {item.command}</div>
                      {item.stdout && <pre className="term-stdout">{item.stdout}</pre>}
                      {item.stderr && <pre className="term-stderr">{item.stderr}</pre>}
                    </div>
                  ))
                )}
              </div>

              <div className="code-terminal-input">
                <span>$</span>
                <input
                  value={terminalCmd}
                  disabled={!workspaceRoot || runningCmd}
                  placeholder={workspaceRoot ? "npm test / cargo check / git status…" : "Open a workspace first"}
                  onChange={(e) => setTerminalCmd(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void handleRunCommand();
                  }}
                />
                <button
                  type="button"
                  className="secondary-button compact"
                  disabled={!workspaceRoot || !terminalCmd.trim() || runningCmd}
                  onClick={() => void handleRunCommand()}
                >
                  <Play size={11} /> Run
                </button>
              </div>
            </div>
          )}
        </section>

        {/* ── Right Pane: Coding Agent ── */}
        <aside className="code-agent-pane">
          <div className="code-agent-head">
            <div>
              <strong>Coding Agent</strong>
              <span className="tiny muted">
                {autoApply ? "Auto-apply ON" : "Ask before apply"}
              </span>
            </div>
            <ModelPicker
              models={chatModels}
              providers={providers}
              selectedModelId={activeChat?.settings.modelId ?? ""}
              placement="bottom"
              disabled={isGenerating}
              onSelect={onSelectModel}
              onManageProviders={onManageProviders}
            />
          </div>

          <div className="code-agent-feed">
            {recentMessages.length === 0 ? (
              <div className="code-empty-pane">
                <Wand2 size={24} />
                <strong>Ready to code</strong>
                <p>Ask for features, refactors, bug fixes, or test suites. Tool calls appear as reviewable diff cards.</p>
              </div>
            ) : (
              recentMessages.map((m) => {
                const parsed = m.role === "assistant" ? parseToolCallsClient(m.text) : null;
                const calls: ParsedToolCall[] = parsed?.calls ?? [];
                const isDismissed = Boolean(dismissedCalls[m.id]);

                return (
                  <article key={m.id} className={`code-msg ${m.role}`}>
                    <div className="code-msg-meta">
                      <strong>{m.role === "user" ? "You" : m.role === "tool" ? "Tool" : "Agent"}</strong>
                      {m.modelUsed && <span className="msg-model-badge">{m.modelUsed}</span>}
                    </div>
                    <MessageRenderer
                      text={parsed && calls.length > 0 ? parsed.cleaned : m.text}
                      role={m.role}
                    />
                    {calls.length > 0 && !isDismissed && (
                      <div className="code-tool-group">
                        {calls.map((call, idx) => {
                          const previewDiff =
                            call.action === "patch_file" && call.search && call.replace
                              ? buildClientPatchDiff(call.path, call.search, call.replace)
                              : null;
                          return (
                            <div key={`${m.id}-tc-${idx}`} className="code-tool-card">
                              <div className="code-tool-head">
                                <span className={`code-tool-badge ${call.action}`}>{call.action}</span>
                                <code>{call.path}</code>
                                {previewDiff && (
                                  <button
                                    type="button"
                                    className="inline-link-btn"
                                    onClick={() => openDiffTab(call.path, previewDiff)}
                                  >
                                    View diff
                                  </button>
                                )}
                              </div>
                              {previewDiff ? (
                                <div className="code-tool-diff">
                                  {parseUnifiedDiff(previewDiff).slice(0, 14).map((line, li) => (
                                    <div key={li} className={`tool-diff-row ${line.kind}`}>
                                      <span className="tool-diff-sign">
                                        {line.kind === "add" ? "+" : line.kind === "del" ? "−" : " "}
                                      </span>
                                      <code>{line.text || " "}</code>
                                    </div>
                                  ))}
                                </div>
                              ) : call.content ? (
                                <pre className="code-tool-preview">
                                  {call.content.slice(0, 260)}
                                </pre>
                              ) : null}
                            </div>
                          );
                        })}
                        <div className="code-tool-actions">
                          <button
                            type="button"
                            className="primary-button compact"
                            disabled={busy}
                            onClick={() => void handleApplyMessage(m.id)}
                          >
                            <CheckCircle2 size={12} /> Apply {calls.length === 1 ? "change" : `all (${calls.length})`}
                          </button>
                          <button
                            type="button"
                            className="secondary-button compact"
                            onClick={() => setDismissedCalls((prev) => ({ ...prev, [m.id]: true }))}
                          >
                            <XCircle size={12} /> Dismiss
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })
            )}
            <div ref={agentEndRef} />
          </div>

          <div className="code-agent-composer">
            <div className="code-slash-row">
              {CODE_SLASH_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className="code-slash-chip"
                  disabled={isGenerating}
                  onClick={() => setAgentInput(preset.prompt)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            {activeTab?.kind === "code" && (
              <div className="code-context-chip">
                <FileCode2 size={11} />
                <span>Context: {activeTab.relPath}</span>
              </div>
            )}
            <div className="code-agent-input-row">
              <textarea
                rows={2}
                value={agentInput}
                disabled={isGenerating}
                placeholder="Ask the agent to edit code, write tests, or fix errors…"
                onChange={(e) => setAgentInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void handleSendAgent();
                  }
                }}
              />
              {isGenerating ? (
                <button
                  type="button"
                  className="send-button stop"
                  title="Stop"
                  onClick={onStopGeneration}
                >
                  <Square size={13} fill="currentColor" />
                </button>
              ) : (
                <button
                  type="button"
                  className="send-button"
                  title="Send to coding agent"
                  disabled={!agentInput.trim() || !activeChat}
                  onClick={() => void handleSendAgent()}
                >
                  <Send size={14} />
                </button>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
