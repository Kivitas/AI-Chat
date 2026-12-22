import {
  Archive,
  Cpu,
  FileUp,
  Image,
  KeyRound,
  Lock,
  MessageSquare,
  Moon,
  Palette,
  RefreshCw,
  ShieldOff,
  Sliders,
  Star,
  Sun,
  Trash2,
  UserPlus,
  Wrench,
  X,
} from "lucide-react";
import { listen } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, MouseEvent as ReactMouseEvent } from "react";
import "./App.css";
import "./styles/overhaul.css";
import "./styles/studio-and-code.css";
import "./styles/media-and-code-polish.css";
import { WorkspacePanel } from "./WorkspacePanel";
import { CodeView } from "./components/CodeView";
import { Collapsible } from "./components/Collapsible";
import { Composer } from "./components/Composer";
import { DiagnosticsView } from "./components/DiagnosticsView";
import type { GenerationStats } from "./components/DiagnosticsView";
import { EmptyChatState } from "./components/EmptyChatState";
import { MediaLightbox } from "./components/MediaLightbox";
import { MediaStudioView } from "./components/MediaStudioView";
import { MessageItem } from "./components/MessageItem";
import { ModelPicker } from "./components/ModelPicker";
import { ProvidersView } from "./components/ProvidersView";
import { Sidebar } from "./components/Sidebar";
import { backend } from "./lib/backend";
import {
  CLEAN_PROVIDER_TOUCHED,
  EMPTY_PROVIDER_DRAFT,
  HIDDEN_PROVIDER_KEYS,
  HISTORY_MAX,
  INSTRUCTION_PRESETS,
  MAX_ATTACHMENT_BYTES,
  PROVIDER_KEY_FIELDS,
  VIEW_LABELS,
} from "./lib/constants";
import type { ProviderKeyField } from "./lib/constants";
import {
  DEFAULT_APPEARANCE,
  THEME_VAR_NAMES,
  THEMES,
  themeSwatchStyle,
} from "./lib/themes";
import type { AppearanceSettings } from "./lib/themes";
import {
  clampMenu,
  defaultNewForm,
  errMsg,
  estimateTokens,
  fmtBytes,
  fmtShortDate,
  initial,
  nextTitle,
  pickPreferredChatModel,
  resolveModelById,
  settingsPayload,
  shortModelLabel,
  sleep,
  toB64,
} from "./lib/utils";
import type {
  AppSnapshot,
  BackupRecord,
  ChatMessage,
  DiagnosticsReport,
  MediaAsset,
  MediaGenerationOptions,
  PathConfig,
  ProviderConfig,
  ProviderId,
  ProviderStatus,
  ViewId,
} from "./types";

type GenerationPartialEvent = { chatId: string; text: string; elapsedMs: number };
type MediaGenerationProgressEvent = {
  chatId: string;
  kind: MediaAsset["kind"];
  provider: string;
  status: string;
  progress?: number | null;
  elapsedMs: number;
};

function buildProviderConfigsDraft(snap: AppSnapshot): Record<string, ProviderConfig> {
  const map: Record<string, ProviderConfig> = {};
  for (const status of snap.providers) {
    const saved = snap.config.providers?.[status.id];
    map[status.id] = {
      enabled: saved?.enabled ?? status.enabled,
      baseUrl: saved?.baseUrl ?? (status.baseUrl || status.defaultBaseUrl || null),
      defaultModel: saved?.defaultModel ?? status.configuredModelId ?? status.defaultModelId,
      enabledModels: saved?.enabledModels?.length ? [...saved.enabledModels] : [...status.enabledModels],
      cachedModels: saved?.cachedModels?.length ? [...saved.cachedModels] : [...status.cachedModels],
    };
  }
  return map;
}

export default function App() {
  const [snap, setSnap] = useState<AppSnapshot | null>(null);
  const [diag, setDiag] = useState<DiagnosticsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [view, setView] = useState<ViewId>("chat");
  const [generating, setGenerating] = useState<Record<string, boolean>>({});
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; chatId: string } | null>(null);
  const [dialog, setDialog] = useState<{
    type: "delete-chat" | "rename-chat" | "edit-msg";
    chatId: string;
    targetId?: string;
    title: string;
    value: string;
  } | null>(null);
  const [customizeForm, setCustomizeForm] = useState<{
    chatId: string;
    title: string;
    modelId: string;
    imageModelId: string;
    videoModelId: string;
    userName: string;
    aiName: string;
    aiInstructions: string;
    userAvatarBase64: string | null;
    aiAvatarBase64: string | null;
    userAvatarPath: string | null;
    aiAvatarPath: string | null;
  } | null>(null);

  // auth
  const [setupForm, setSetupForm] = useState({ username: "", password: "", confirm: "" });
  const [lockUser, setLockUser] = useState("");
  const [lockPass, setLockPass] = useState("");

  // chat
  const [text, setText] = useState("");
  const [chatSearch, setChatSearch] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [incognito, setIncognito] = useState(false);
  const [showGen, setShowGen] = useState(false);
  const [genPrompt, setGenPrompt] = useState("");
  const [showDrawer, setShowDrawer] = useState(false);
  const [showNewChat, setShowNewChat] = useState(false);
  const [newChatForm, setNewChatForm] = useState(defaultNewForm("New chat"));
  const [newChatTargetId, setNewChatTargetId] = useState<string | null>(null);
  const [chatDraft, setChatDraft] = useState({
    title: "",
    userName: "",
    aiName: "",
    modelId: "",
    imageModelId: "",
    videoModelId: "",
    aiInstructions: "",
  });
  const [lastStats, setLastStats] = useState<GenerationStats | null>(null);
  const [generationHistory, setGenerationHistory] = useState<GenerationStats[]>([]);
  const [incognitoMessages, setIncognitoMessages] = useState<Record<string, ChatMessage[]>>({});
  const [showWorkspacePanel, setShowWorkspacePanel] = useState(false);
  const [lightboxAsset, setLightboxAsset] = useState<MediaAsset | null>(null);

  // settings & providers
  const [pathsDraft, setPathsDraft] = useState<PathConfig | null>(null);
  const [autoLock, setAutoLock] = useState(15);
  const [threads, setThreads] = useState<number | "">("");
  const [gpuLayers, setGpuLayers] = useState<number | "">("");
  const [maxTokens, setMaxTokens] = useState<number | "">("");
  const [remoteProvidersEnabled, setRemoteProvidersEnabled] = useState(false);
  const [providerDraft, setProviderDraft] = useState<Record<ProviderKeyField, string>>(EMPTY_PROVIDER_DRAFT);
  const [providerTouched, setProviderTouched] = useState<Record<ProviderKeyField, boolean>>(CLEAN_PROVIDER_TOUCHED);
  const [providerVisibility, setProviderVisibility] = useState<Record<ProviderKeyField, boolean>>(HIDDEN_PROVIDER_KEYS);
  const [providerConfigsDraft, setProviderConfigsDraft] = useState<Record<string, ProviderConfig>>({});

  // appearance
  const [themeId, setThemeId] = useState(DEFAULT_APPEARANCE.themeId);
  const [smooth, setSmooth] = useState(DEFAULT_APPEARANCE.smooth);
  const [compact, setCompact] = useState(DEFAULT_APPEARANCE.compact);
  const [autoScroll, setAutoScroll] = useState(DEFAULT_APPEARANCE.autoScroll);
  const [typewriter, setTypewriter] = useState(DEFAULT_APPEARANCE.typewriter);
  const [showPerformance, setShowPerformance] = useState(DEFAULT_APPEARANCE.showPerformance);
  const [wideMessages, setWideMessages] = useState(DEFAULT_APPEARANCE.wideMessages);
  const [technicalMode, setTechnicalMode] = useState(DEFAULT_APPEARANCE.technicalMode);
  const [scale, setScale] = useState(DEFAULT_APPEARANCE.scale);
  const [msgStyle, setMsgStyle] = useState<AppearanceSettings["messageStyle"]>(DEFAULT_APPEARANCE.messageStyle);
  const [collapsed, setCollapsed] = useState(DEFAULT_APPEARANCE.sidebarCollapsed);
  const [themeGroup, setThemeGroup] = useState<"all" | "light" | "dark" | "night">(DEFAULT_APPEARANCE.themeGroup);

  const [profileDraft, setProfileDraft] = useState({ displayName: "", avatarBase64: null as string | null });
  const [characterDraft, setCharacterDraft] = useState({ name: "", description: "", styleNotes: "", avatarBase64: null as string | null });
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [backupsLoading, setBackupsLoading] = useState(false);

  const lockRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const messageListRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const modelPickerTriggerRef = useRef<HTMLButtonElement>(null);
  const autoSelRef = useRef<Record<string, string>>({});
  const pendingTextRef = useRef<Record<string, string>>({});
  const streamedFlagRef = useRef<Record<string, boolean>>({});
  const pendingMediaRef = useRef<Record<string, string>>({});

  const theme = THEMES.find((t) => t.id === themeId) ?? THEMES[0];
  const appearanceThemes = themeGroup === "all" ? THEMES : THEMES.filter((t) => t.mode === themeGroup);
  const sysMeta = useMemo(
    () => ({
      cores: (navigator as Navigator & { hardwareConcurrency?: number }).hardwareConcurrency ?? 0,
      ramGb: (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 0,
    }),
    [],
  );

  function syncDraftsFromSnapshot(s: AppSnapshot) {
    setPathsDraft(s.config.paths);
    setAutoLock(s.config.security.autoLockMinutes);
    setThreads(s.config.generation?.threads ?? "");
    setGpuLayers(s.config.generation?.gpuLayers ?? "");
    setMaxTokens(s.config.generation?.maxTokens ?? "");
    setThemeId(s.config.appearance.themeId);
    setThemeGroup(s.config.appearance.themeGroup);
    setSmooth(s.config.appearance.smooth);
    setCompact(s.config.appearance.compact);
    setAutoScroll(s.config.appearance.autoScroll);
    setTypewriter(s.config.appearance.typewriter);
    setShowPerformance(s.config.appearance.showPerformance);
    setWideMessages(s.config.appearance.wideMessages);
    setTechnicalMode(s.config.appearance.technicalMode);
    setScale(s.config.appearance.scale);
    setMsgStyle(s.config.appearance.messageStyle);
    setCollapsed(s.config.appearance.sidebarCollapsed);
    setRemoteProvidersEnabled(s.config.privacy.remoteProviders);
    setProviderConfigsDraft(buildProviderConfigsDraft(s));
    setProfileDraft({ displayName: s.profile?.displayName ?? "", avatarBase64: null });
    setCharacterDraft({
      name: s.character?.name ?? "",
      description: s.character?.description ?? "",
      styleNotes: s.character?.styleNotes ?? "",
      avatarBase64: null,
    });
  }

  // ── Theme application ────────────────────────────────────────────────────────
  useEffect(() => {
    const r = document.documentElement;
    r.dataset.mode = theme.mode;
    r.dataset.theme = theme.id;
    r.dataset.msgstyle = msgStyle;
    r.dataset.smooth = smooth ? "1" : "0";
    r.dataset.compact = compact ? "1" : "0";
    r.dataset.wide = wideMessages ? "1" : "0";
    THEME_VAR_NAMES.forEach((name) => r.style.removeProperty(name));
    r.style.setProperty("--accent", theme.accent);
    Object.entries(theme.vars ?? {}).forEach(([name, value]) => r.style.setProperty(name, value));
    r.style.setProperty("--font-scale", `${scale}%`);
  }, [theme.id, theme.mode, theme.accent, theme.vars, smooth, compact, wideMessages, scale, msgStyle]);

  const activeChat = useMemo(() => {
    if (!snap) return null;
    return snap.chats.find((c) => c.id === snap.activeChatId) ?? snap.chats[0] ?? null;
  }, [snap]);

  const activeMessages = useMemo(() => {
    if (!activeChat) return [];
    return incognito ? [...activeChat.messages, ...(incognitoMessages[activeChat.id] ?? [])] : activeChat.messages;
  }, [activeChat, incognito, incognitoMessages]);

  const scrollToBottom = useCallback(
    (behavior: ScrollBehavior = smooth ? "smooth" : "auto") => {
      if (!autoScroll) return;
      requestAnimationFrame(() => {
        endRef.current?.scrollIntoView({ behavior, block: "end" });
      });
    },
    [autoScroll, smooth],
  );

  useEffect(() => {
    scrollToBottom("auto");
  }, [activeChat?.id, scrollToBottom]);
  useEffect(() => {
    scrollToBottom();
  }, [activeMessages.length, scrollToBottom]);

  // ── Auto-resize composer textarea ────────────────────────────────────────────
  useEffect(() => {
    const el = taRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [text]);

  // ── Toast auto-dismiss ───────────────────────────────────────────────────────
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  // ── Global keyboard shortcuts ────────────────────────────────────────────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (e.key === "Escape") {
        setContextMenu(null);
        setShowDrawer(false);
        setShowNewChat(false);
        setDialog(null);
        setCustomizeForm(null);
        return;
      }
      if (!snap || snap.locked) return;
      if (mod && e.key.toLowerCase() === "n") {
        e.preventDefault();
        setNewChatTargetId(null);
        setNewChatForm(defaultNewForm(nextTitle(snap.chats), pickPreferredChatModel(snap.chatModels.filter((m) => !m.missing))?.id ?? ""));
        setShowNewChat(true);
      } else if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (view === "chat" && modelPickerTriggerRef.current) {
          modelPickerTriggerRef.current.click();
        } else {
          setView("chat");
          requestAnimationFrame(() => searchInputRef.current?.focus());
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [snap, view]);

  // ── Context menu ─────────────────────────────────────────────────────────────
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest(".custom-context-menu")) return;
      setContextMenu(null);
    };
    const onCtx = (e: MouseEvent) => {
      if (!(e.target instanceof HTMLElement)) {
        setContextMenu(null);
        return;
      }
      if (e.target.closest(".custom-context-menu")) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      const target = e.target.closest<HTMLElement>("[data-chat-ctx]");
      if (!target?.dataset.chatCtx) {
        setContextMenu(null);
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      setContextMenu({ x: e.clientX, y: e.clientY, chatId: target.dataset.chatCtx });
    };
    window.addEventListener("click", close);
    window.addEventListener("contextmenu", onCtx, true);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("contextmenu", onCtx, true);
    };
  }, []);

  // ── Boot ─────────────────────────────────────────────────────────────────────
  useEffect(() => {
    backend
      .getAppState()
      .then((s) => {
        setSnap(s);
        syncDraftsFromSnapshot(s);
      })
      .catch((e) => setToast(errMsg(e, "Failed to load")))
      .finally(() => setLoading(false));
  }, []);

  // ── Tauri streaming partial events ───────────────────────────────────────────
  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | null = null;
    void listen<GenerationPartialEvent>("chat-generation-partial", (ev) => {
      const { chatId, text: partial } = ev.payload;
      if (!chatId || !partial.trim()) return;
      streamedFlagRef.current[chatId] = true;
      pendingTextRef.current[`chat-${chatId}`] = partial;
      setSnap((prev) =>
        prev
          ? {
              ...prev,
              chats: prev.chats.map((c) => {
                if (c.id !== chatId) return c;
                return {
                  ...c,
                  messages: c.messages.map((m) => {
                    if (!m.id.startsWith("pending-assistant")) return m;
                    pendingTextRef.current[m.id] = partial;
                    return { ...m, text: partial };
                  }),
                };
              }),
            }
          : prev,
      );
      setIncognitoMessages((prev) => ({
        ...prev,
        [chatId]: (prev[chatId] ?? []).map((m) => {
          if (!m.id.startsWith("pending-assistant")) return m;
          pendingTextRef.current[m.id] = partial;
          return { ...m, text: partial };
        }),
      }));
      scrollToBottom("auto");
    })
      .then((fn) => {
        if (disposed) fn();
        else unlisten = fn;
      })
      .catch(() => {});
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [scrollToBottom]);

  // ── Media progress events ────────────────────────────────────────────────────
  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | null = null;
    void listen<MediaGenerationProgressEvent>("media-generation-progress", (ev) => {
      const { chatId, kind, provider, status, progress } = ev.payload;
      const pendingId = pendingMediaRef.current[`${chatId}:${kind}`];
      if (!pendingId) return;
      const percent = typeof progress === "number" ? ` ${Math.round(progress)}%` : "";
      const nextText = `${provider} is generating ${kind}${percent}.\n\nStatus: ${status}`;
      setSnap((prev) =>
        prev
          ? {
              ...prev,
              chats: prev.chats.map((c) =>
                c.id === chatId
                  ? {
                      ...c,
                      messages: c.messages.map((m) =>
                        m.id === pendingId
                          ? {
                              ...m,
                              text: nextText,
                              attachments: m.attachments.map((a) => ({
                                ...a,
                                sourceLabel: `${kind === "video" ? "Video" : "Image"} generating${percent}`,
                              })),
                            }
                          : m,
                      ),
                    }
                  : c,
              ),
            }
          : prev,
      );
      scrollToBottom("auto");
    })
      .then((fn) => {
        if (disposed) fn();
        else unlisten = fn;
      })
      .catch(() => {});
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [scrollToBottom]);

  // ── Auto-lock ────────────────────────────────────────────────────────────────
  const unlocked = Boolean(snap && !snap.locked);
  useEffect(() => {
    if (!unlocked) return;
    const arm = () => {
      if (lockRef.current) clearTimeout(lockRef.current);
      lockRef.current = setTimeout(
        () => backend.lock().then(setSnap).catch(() => {}),
        Math.max(autoLock, 1) * 60_000,
      );
    };
    const evts = ["mousemove", "keydown", "pointerdown", "touchstart"];
    evts.forEach((e) => window.addEventListener(e, arm, { passive: true }));
    arm();
    return () => {
      evts.forEach((e) => window.removeEventListener(e, arm));
      if (lockRef.current) clearTimeout(lockRef.current);
    };
  }, [unlocked, autoLock]);

  // ── Derived state ────────────────────────────────────────────────────────────
  const ctxChat = useMemo(() => {
    if (!contextMenu || !snap) return null;
    return snap.chats.find((c) => c.id === contextMenu.chatId) ?? null;
  }, [contextMenu, snap]);

  const chatModels = useMemo(() => snap?.chatModels.filter((m) => !m.missing) ?? [], [snap]);
  const imageModels = useMemo(() => snap?.imageModels.filter((m) => !m.missing) ?? [], [snap]);
  const videoModels = useMemo(() => snap?.videoModels.filter((m) => !m.missing) ?? [], [snap]);

  const providerStatusById = useMemo(
    () => new Map<ProviderStatus["id"], ProviderStatus>((snap?.providers ?? []).map((p) => [p.id, p])),
    [snap],
  );
  const readyProviderCount = snap?.providers.filter((p) => p.available).length ?? 0;

  const deferredSearch = useDeferredValue(chatSearch);
  const visibleChats = useMemo(() => {
    if (!snap) return [];
    const q = deferredSearch.trim().toLowerCase();
    return snap.chats.filter(
      (c) =>
        (showArchived ? c.archived : !c.archived) &&
        (!q || c.title.toLowerCase().includes(q) || c.messages.some((m) => m.text.toLowerCase().includes(q))),
    );
  }, [snap, deferredSearch, showArchived]);

  const modelId = activeChat?.settings.modelId ?? "";
  const hasModels = chatModels.length > 0;
  const preferredChatModel = useMemo(() => pickPreferredChatModel(chatModels), [chatModels]);
  const activeModel = useMemo(() => resolveModelById(chatModels, modelId), [chatModels, modelId]);
  const activeProviderUnavailable = Boolean(modelId && !activeModel && modelId.startsWith("provider:"));

  const activeModelLabel = activeModel
    ? activeModel.providerId
      ? `${providerStatusById.get(activeModel.providerId as ProviderId)?.label ?? activeModel.providerId} · ${shortModelLabel(activeModel)}`
      : `${activeModel.name} · ${fmtBytes(activeModel.sizeBytes)}`
    : modelId
      ? activeProviderUnavailable
        ? "Provider unavailable"
        : "Selected model unavailable"
      : hasModels
        ? "Select a model"
        : "No model";

  const imageRuntime = snap?.runtimes.find((r) => r.kind === "image") ?? null;
  const videoRuntime = snap?.runtimes.find((r) => r.kind === "video") ?? null;
  const audioRuntime = snap?.runtimes.find((r) => r.kind === "audio") ?? null;
  const audioModels = snap?.audioModels ?? [];
  const canGenerateLocalImage = Boolean(imageRuntime?.available && imageModels.length);
  const canGenerateProviderImage = Boolean(snap?.providers.some((p) => p.supportsImageGen && p.available));
  const canGenerateLocalVideo = Boolean(videoRuntime?.available && videoModels.length);
  const canGenerateProviderVideo = Boolean(snap?.providers.some((p) => p.supportsVideoGen && p.available));
  const canGenerateLocalAudio = Boolean(audioRuntime?.available && audioModels.length);
  const canGenerateProviderAudio = Boolean(snap?.providers.some((p) => p.supportsAudioGen && p.available));
  const canGenerateImage = canGenerateLocalImage || canGenerateProviderImage;
  const canGenerateVideo = canGenerateLocalVideo || canGenerateProviderVideo;
  const canGenerateAudio = canGenerateLocalAudio || canGenerateProviderAudio;
  const inputTok = estimateTokens(text);

  const menuW = 190;
  const menuH = 240;
  const menuX = contextMenu ? clampMenu(contextMenu.x, menuW, window.innerWidth) : 0;
  const menuY = contextMenu ? clampMenu(contextMenu.y, menuH, window.innerHeight) : 0;

  // ── Auto-select model for active chat ────────────────────────────────────────
  useEffect(() => {
    if (!snap || snap.locked || !activeChat || !chatModels.length || busy || generating[activeChat.id]) return;
    const preferred = preferredChatModel;
    if (!preferred) return;
    const current = activeChat.settings.modelId ?? "";
    const lastAuto = autoSelRef.current[activeChat.id];
    const shouldAdoptPreferred = !current || current === lastAuto;
    if (!shouldAdoptPreferred || current === preferred.id) return;
    autoSelRef.current[activeChat.id] = preferred.id;
    void backend
      .setChatSettings(settingsPayload(activeChat, { modelId: preferred.id }))
      .then(setSnap)
      .catch((e) => setToast(errMsg(e)));
  }, [activeChat, busy, chatModels, generating, preferredChatModel, snap]);

  // ── Actions ──────────────────────────────────────────────────────────────────
  function toggleIncognito() {
    if (incognito) setIncognitoMessages({});
    setIncognito((v) => !v);
  }

  async function selectChat(chatId: string) {
    if (incognito && activeChat?.id !== chatId) setIncognitoMessages({});
    await run(() => backend.selectChat(chatId));
  }

  async function refreshBackups() {
    setBackupsLoading(true);
    try {
      setBackups(await backend.listBackups());
    } catch (e) {
      setToast(errMsg(e));
    } finally {
      setBackupsLoading(false);
    }
  }

  async function createBackup() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await backend.createBackup();
      setSnap(result.snapshot);
      syncDraftsFromSnapshot(result.snapshot);
      setBackups((prev) => [result.backup, ...prev.filter((item) => item.id !== result.backup.id)]);
      setToast(`Backup created: ${result.backup.path}`);
    } catch (e) {
      setToast(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function run(fn: () => Promise<AppSnapshot>) {
    if (busy) return;
    setBusy(true);
    try {
      const s = await fn();
      setSnap(s);
      syncDraftsFromSnapshot(s);
    } catch (e) {
      setToast(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function saveIdentitySettings() {
    if (!snap || busy) return;
    const displayName = profileDraft.displayName.trim();
    const characterName = characterDraft.name.trim();
    if (!displayName || !characterName) {
      setToast("Profile and assistant names are required");
      return;
    }

    setBusy(true);
    try {
      let next = snap;
      if (displayName !== (snap.profile?.displayName ?? "") || profileDraft.avatarBase64) {
        next = await backend.saveProfile({ displayName, avatarBase64: profileDraft.avatarBase64 });
      }
      if (
        characterName !== (next.character?.name ?? "") ||
        characterDraft.description !== (next.character?.description ?? "") ||
        characterDraft.styleNotes !== (next.character?.styleNotes ?? "") ||
        characterDraft.avatarBase64
      ) {
        next = await backend.saveCharacter({
          name: characterName,
          description: characterDraft.description,
          styleNotes: characterDraft.styleNotes,
          avatarBase64: characterDraft.avatarBase64,
        });
      }
      setSnap(next);
      syncDraftsFromSnapshot(next);
      setToast("Identity saved");
    } catch (e) {
      setToast(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  function openDrawer() {
    if (!activeChat) return;
    setChatDraft({
      title: activeChat.title,
      userName: activeChat.settings.userName ?? "",
      aiName: activeChat.settings.aiName ?? "",
      modelId: activeChat.settings.modelId ?? "",
      imageModelId: activeChat.settings.imageModelId ?? "",
      videoModelId: activeChat.settings.videoModelId ?? "",
      aiInstructions: activeChat.settings.aiInstructions ?? "",
    });
    setShowDrawer(true);
  }

  function openCustomize(c: AppSnapshot["chats"][number]) {
    setCustomizeForm({
      chatId: c.id,
      title: c.title,
      modelId: c.settings.modelId ?? "",
      imageModelId: c.settings.imageModelId ?? "",
      videoModelId: c.settings.videoModelId ?? "",
      userName: c.settings.userName ?? snap?.profile?.displayName ?? "",
      aiName: c.settings.aiName ?? snap?.character?.name ?? "",
      aiInstructions: c.settings.aiInstructions ?? "",
      userAvatarBase64: null,
      aiAvatarBase64: null,
      userAvatarPath: c.settings.userAvatar ?? snap?.profile?.avatarPath ?? null,
      aiAvatarPath: c.settings.aiAvatar ?? snap?.character?.avatarPath ?? null,
    });
  }

  function openCtxMenu(e: ReactMouseEvent<HTMLElement>, chatId: string) {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ x: e.clientX, y: e.clientY, chatId });
  }

  function patchPendingAssistant(chatId: string, pendingId: string, nextText: string, incognitoMode: boolean) {
    pendingTextRef.current[pendingId] = nextText;
    if (incognitoMode) {
      setIncognitoMessages((prev) => ({
        ...prev,
        [chatId]: (prev[chatId] ?? []).map((m) => (m.id === pendingId ? { ...m, text: nextText } : m)),
      }));
      return;
    }
    setSnap((prev) =>
      prev
        ? {
            ...prev,
            chats: prev.chats.map((c) =>
              c.id === chatId ? { ...c, messages: c.messages.map((m) => (m.id === pendingId ? { ...m, text: nextText } : m)) } : c,
            ),
          }
        : prev,
    );
  }

  async function revealAssistantText(chatId: string, pendingId: string, finalText: string, incognitoMode: boolean) {
    // If real SSE streaming already delivered chunks, snap straight to final text with zero lag.
    if (!typewriter || !finalText.trim() || streamedFlagRef.current[chatId]) {
      patchPendingAssistant(chatId, pendingId, finalText, incognitoMode);
      scrollToBottom();
      return;
    }

    let index = 0;
    const step = Math.max(8, Math.ceil(finalText.length / 80));
    while (index < finalText.length) {
      index = Math.min(finalText.length, index + step);
      patchPendingAssistant(chatId, pendingId, finalText.slice(0, index), incognitoMode);
      scrollToBottom("auto");
      await sleep(smooth ? 12 : 0);
    }
  }

  async function handleStopGeneration() {
    if (!activeChat) return;
    try {
      await backend.cancelGeneration(activeChat.id);
      setToast("Stopping generation…");
    } catch (e) {
      setToast(errMsg(e, "Could not stop generation"));
    }
  }

  async function handleRegenerate(chatId: string, messageId: string) {
    if (generating[chatId]) return;
    streamedFlagRef.current[chatId] = false;
    setGenerating((g) => ({ ...g, [chatId]: true }));
    const t0 = performance.now();
    try {
      const next = await backend.regenerateMessage(chatId, messageId);
      setSnap(next);
      const updated = next.chats.find((c) => c.id === chatId)?.messages.find((m) => m.id === messageId);
      const tok = estimateTokens(updated?.text ?? "");
      const ms = Math.max(1, Math.round(performance.now() - t0));
      const stats = { chatId, elapsedMs: ms, outputTokens: tok, tps: tok / (ms / 1000) };
      setLastStats(stats);
      setGenerationHistory((h) => [...h.slice(-HISTORY_MAX + 1), stats]);
    } catch (e) {
      setToast(`Regenerate failed: ${errMsg(e)}`);
    } finally {
      delete streamedFlagRef.current[chatId];
      setGenerating((g) => {
        const n = { ...g };
        delete n[chatId];
        return n;
      });
    }
  }

  async function handleApplyTools(chatId: string, messageId: string) {
    setBusy(true);
    try {
      setSnap(await backend.applyChatTools(chatId, messageId));
      setToast("Tools applied successfully");

      setTimeout(() => {
        setGenerating((g) => ({ ...g, [chatId]: true }));
        const pa: ChatMessage = {
          id: `pending-assistant-${Date.now()}`,
          role: "assistant",
          text: "Thinking…",
          createdAt: new Date().toISOString(),
          pinned: false,
          attachments: [],
        };
        pendingTextRef.current[pa.id] = pa.text;
        if (incognito) {
          setIncognitoMessages((prev) => ({ ...prev, [chatId]: [...(prev[chatId] ?? []), pa] }));
        } else {
          setSnap((prev) =>
            prev
              ? { ...prev, chats: prev.chats.map((c) => (c.id === chatId ? { ...c, messages: [...c.messages, pa] } : c)) }
              : prev,
          );
        }

        backend
          .continueChat(chatId)
          .then((newSnap) => {
            if (!incognito) setSnap(newSnap);
            setGenerating((g) => ({ ...g, [chatId]: false }));
            scrollToBottom("auto");
          })
          .catch((e) => {
            setToast("Failed to continue chat: " + String(e));
            setGenerating((g) => ({ ...g, [chatId]: false }));
          });
      }, 200);
    } catch (e) {
      setToast(errMsg(e, "Failed to apply tools"));
    } finally {
      setBusy(false);
    }
  }

  async function attachFolder() {
    if (!activeChat) return;
    try {
      const selected = await open({ directory: true, multiple: false, title: "Select Workspace Folder" });
      if (selected && typeof selected === "string") {
        setBusy(true);
        try {
          const nextSnap = await backend.setChatFolder(activeChat.id, selected);
          setSnap(nextSnap);
          setShowWorkspacePanel(true);
          setToast("Workspace attached");
        } catch (e) {
          setToast(errMsg(e, "Failed to attach folder"));
        } finally {
          setBusy(false);
        }
      }
    } catch (e) {
      setToast(errMsg(e, "Failed to open dialog"));
    }
  }

  async function send() {
    if (!snap || !text.trim()) return;

    let resolvedChat = activeChat;
    if (!resolvedChat) {
      try {
        const next = await backend.createChat("New chat");
        setSnap(next);
        resolvedChat = next.chats.find((c) => c.id === next.activeChatId) ?? next.chats[0] ?? null;
      } catch (e) {
        setToast("Could not create chat: " + errMsg(e));
        return;
      }
    }
    if (!resolvedChat || generating[resolvedChat.id]) return;

    const msg = text.trim();
    const chatId = resolvedChat.id;
    const now = new Date().toISOString();
    const pu: ChatMessage = {
      id: `${incognito ? "incognito-user" : "pending-user"}-${Date.now()}`,
      role: "user",
      text: msg,
      createdAt: now,
      pinned: false,
      attachments: [],
    };
    const pa: ChatMessage = {
      id: `pending-assistant-${Date.now()}`,
      role: "assistant",
      text: "Thinking…",
      createdAt: now,
      pinned: false,
      attachments: [],
    };
    pendingTextRef.current[pa.id] = pa.text;
    streamedFlagRef.current[chatId] = false;
    setText("");
    setGenerating((g) => ({ ...g, [chatId]: true }));
    const t0 = performance.now();

    if (incognito) {
      setIncognitoMessages((prev) => ({ ...prev, [chatId]: [...(prev[chatId] ?? []), pu, pa] }));
    } else {
      setSnap((prev) =>
        prev
          ? {
              ...prev,
              chats: prev.chats.map((c) =>
                c.id === chatId ? { ...c, messages: [...c.messages, pu, pa], updatedAt: now } : c,
              ),
            }
          : prev,
      );
    }
    scrollToBottom("auto");

    try {
      let asstMsg: ChatMessage | undefined;
      if (incognito) {
        const assistant = await backend.sendIncognitoChatMessage(chatId, msg);
        asstMsg = assistant;
        await revealAssistantText(chatId, pa.id, assistant.text, true);
        setIncognitoMessages((prev) => ({
          ...prev,
          [chatId]: (prev[chatId] ?? []).map((m) => (m.id === pa.id ? assistant : m)),
        }));
      } else {
        const next = await backend.sendChatMessage(chatId, msg);
        const updated = next.chats.find((c) => c.id === chatId);
        asstMsg = [...(updated?.messages ?? [])].reverse().find((m) => m.role === "assistant");
        await revealAssistantText(chatId, pa.id, asstMsg?.text ?? "", false);
        setSnap(next);
      }
      const t1 = performance.now();
      const tok = estimateTokens(asstMsg?.text ?? "");
      const ms = Math.max(1, Math.round(t1 - t0));
      const stats = { chatId, elapsedMs: ms, outputTokens: tok, tps: tok / (ms / 1000) };
      setLastStats(stats);
      setGenerationHistory((history) => [...history.slice(-HISTORY_MAX + 1), stats]);
    } catch (e) {
      const msg2 = `Send failed: ${errMsg(e)}`;
      setToast(msg2);
      if (incognito) {
        setIncognitoMessages((prev) => ({
          ...prev,
          [chatId]: (prev[chatId] ?? []).map((m) => (m.id === pa.id ? { ...m, text: msg2 } : m)),
        }));
      } else {
        try {
          setSnap(await backend.getAppState());
        } catch (e2) {
          setToast("Failed to resync state: " + errMsg(e2));
        }
      }
    } finally {
      delete pendingTextRef.current[pa.id];
      delete streamedFlagRef.current[chatId];
      setGenerating((g) => {
        const n = { ...g };
        delete n[chatId];
        return n;
      });
    }
  }

  function onKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void send();
    }
  }

  async function attach(e: ChangeEvent<HTMLInputElement>, kind: MediaAsset["kind"]) {
    if (!activeChat) return;
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    if (incognito) {
      setToast("Attachments are disabled in incognito because imported files are saved locally.");
      input.value = "";
      return;
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      setToast(`Too large: ${fmtBytes(file.size)}`);
      input.value = "";
      return;
    }
    try {
      const b64 = await toB64(file);
      await run(() => backend.importMediaAttachment(activeChat.id, file.name, b64, kind));
    } catch (error) {
      setToast(errMsg(error, "Attach failed"));
    } finally {
      input.value = "";
    }
  }

  async function generate(kind: "image" | "video" | "audio", options?: MediaGenerationOptions, promptOverride?: string) {
    if (!activeChat && !promptOverride) return;
    const request = (promptOverride ?? genPrompt).trim();
    if (!request || busy) return;
    if (incognito && !promptOverride) {
      setToast("Media generation is disabled in incognito because outputs are saved locally.");
      return;
    }
    const ready = kind === "image" ? canGenerateImage : kind === "video" ? canGenerateVideo : canGenerateAudio;
    if (!ready) {
      const openaiStatus = providerStatusById.get("openai");
      const providerHint = openaiStatus?.hasKey ? "enable remote providers" : "add a compatible API key";
      setToast(`Add a local ${kind} runtime/model, or ${providerHint} in Providers, before generating ${kind}.`);
      return;
    }
    const labelCap = kind === "image" ? "Image" : kind === "video" ? "Video" : "Audio";
    const pendingId = `pending-media-${kind}-${Date.now()}`;
    if (activeChat && !promptOverride) {
      const pendingMessage: ChatMessage = {
        id: pendingId,
        role: "media",
        text: `Generating ${kind}.\n\nPrompt:\n${request}`,
        createdAt: new Date().toISOString(),
        pinned: false,
        attachments: [
          {
            id: `${pendingId}-asset`,
            kind,
            path: `pending://${kind}/${pendingId}`,
            thumbnailPath: null,
            contentPreview: request,
            prompt: request,
            status: "pending",
            modelUsed:
              (canGenerateLocalImage && kind === "image") ||
              (canGenerateLocalVideo && kind === "video") ||
              (canGenerateLocalAudio && kind === "audio")
                ? "Local runtime"
                : options?.providerId || "API provider",
            seed: null,
            sourceLabel: `${labelCap} generating`,
          },
        ],
      };
      pendingMediaRef.current[`${activeChat.id}:${kind}`] = pendingId;
      setSnap((prev) =>
        prev
          ? {
              ...prev,
              chats: prev.chats.map((c) =>
                c.id === activeChat.id ? { ...c, messages: [...c.messages, pendingMessage], updatedAt: pendingMessage.createdAt } : c,
              ),
            }
          : prev,
      );
      scrollToBottom("auto");
    }
    setBusy(true);
    try {
      let nextSnap: AppSnapshot;
      if (promptOverride) {
        nextSnap = await backend.generateMediaStudio(kind, request, activeChat?.id ?? null, options ?? null);
        setToast(`${labelCap} generated and saved to gallery`);
      } else {
        const fn =
          kind === "image"
            ? backend.generateImageFromChat
            : kind === "video"
              ? backend.generateVideoFromChat
              : backend.generateAudioFromChat;
        nextSnap = await fn(activeChat!.id, request, options ?? null);
        setGenPrompt("");
        setShowGen(false);
      }
      setSnap(nextSnap);
    } catch (e) {
      const message = `${labelCap} generation failed: ${errMsg(e)}`;
      setToast(message);
      if (activeChat && !promptOverride) {
        setSnap((prev) =>
          prev
            ? {
                ...prev,
                chats: prev.chats.map((c) =>
                  c.id === activeChat.id
                    ? {
                        ...c,
                        messages: c.messages.map((m) =>
                          m.id === pendingId
                            ? {
                                ...m,
                                text: message,
                                attachments: m.attachments.map((a) => ({ ...a, status: "failed", sourceLabel: "Generation failed" })),
                              }
                            : m,
                        ),
                      }
                    : c,
                ),
              }
            : prev,
        );
      }
    } finally {
      if (activeChat && !promptOverride) {
        delete pendingMediaRef.current[`${activeChat.id}:${kind}`];
      }
      setBusy(false);
    }
  }

  async function handleStudioGenerate(
    kind: "image" | "video" | "audio",
    prompt: string,
    options: MediaGenerationOptions,
  ) {
    await generate(kind, options, prompt);
  }

  async function handleDeleteMediaAsset(chatId: string, messageId: string, assetId: string) {
    try {
      setSnap(await backend.deleteMediaAsset(chatId, messageId, assetId));
      setToast("Media asset removed");
    } catch (e) {
      setToast(errMsg(e));
    }
  }

  async function handleCodeSendPrompt(prompt: string): Promise<AppSnapshot | null> {
    if (!activeChat) return null;
    const chatId = activeChat.id;
    setGenerating((g) => ({ ...g, [chatId]: true }));
    try {
      const next = await backend.sendChatMessage(chatId, prompt);
      setSnap(next);
      return next;
    } catch (e) {
      setToast(errMsg(e));
      return null;
    } finally {
      setGenerating((g) => {
        const n = { ...g };
        delete n[chatId];
        return n;
      });
    }
  }

  async function handleCodeApplyTools(chatId: string, messageId: string): Promise<AppSnapshot | null> {
    setBusy(true);
    try {
      const next = await backend.applyChatTools(chatId, messageId);
      setSnap(next);
      return next;
    } catch (e) {
      setToast(errMsg(e));
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function handleCodeContinue(chatId: string): Promise<AppSnapshot | null> {
    setGenerating((g) => ({ ...g, [chatId]: true }));
    try {
      const next = await backend.continueChat(chatId);
      setSnap(next);
      return next;
    } catch (e) {
      setToast(errMsg(e));
      return null;
    } finally {
      setGenerating((g) => {
        const n = { ...g };
        delete n[chatId];
        return n;
      });
    }
  }

  async function saveChatDraft() {
    if (!activeChat || busy) return;
    const title = chatDraft.title.trim();
    if (!title) {
      setToast("Title required");
      return;
    }
    const settingsSame =
      chatDraft.userName === (activeChat.settings.userName ?? "") &&
      chatDraft.aiName === (activeChat.settings.aiName ?? "") &&
      chatDraft.modelId === (activeChat.settings.modelId ?? "") &&
      chatDraft.imageModelId === (activeChat.settings.imageModelId ?? "") &&
      chatDraft.videoModelId === (activeChat.settings.videoModelId ?? "") &&
      chatDraft.aiInstructions === (activeChat.settings.aiInstructions ?? "");
    const titleSame = title === activeChat.title;
    if (settingsSame && titleSame) {
      setToast("No changes");
      return;
    }
    setBusy(true);
    try {
      let next: AppSnapshot | null = null;
      if (!settingsSame) {
        next = await backend.setChatSettings(
          settingsPayload(activeChat, {
            modelId: chatDraft.modelId || null,
            imageModelId: chatDraft.imageModelId || null,
            videoModelId: chatDraft.videoModelId || null,
            userName: chatDraft.userName || null,
            aiName: chatDraft.aiName || null,
            aiInstructions: chatDraft.aiInstructions || null,
          }),
        );
      }
      if (!titleSame) next = await backend.renameChat(activeChat.id, title);
      if (next) setSnap(next);
      setToast("Saved");
    } catch (e) {
      setToast(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function saveAppSettings() {
    if (!pathsDraft || busy) return;
    setBusy(true);
    try {
      const providerKeysPayload: Record<string, string | null> = {};
      for (const field of Object.values(PROVIDER_KEY_FIELDS)) {
        providerKeysPayload[field] = providerTouched[field] ? providerDraft[field] : null;
      }

      const next = await backend.saveSettings({
        paths: pathsDraft,
        autoLockMinutes: autoLock,
        appearance: {
          themeId,
          themeGroup,
          smooth,
          compact,
          autoScroll,
          typewriter,
          showPerformance,
          wideMessages,
          technicalMode,
          scale,
          messageStyle: msgStyle,
          sidebarCollapsed: collapsed,
        },
        generation: {
          threads: threads === "" ? null : Math.max(1, Number(threads)),
          gpuLayers: gpuLayers === "" ? null : Math.max(0, Number(gpuLayers)),
          maxTokens: maxTokens === "" ? null : Math.max(512, Number(maxTokens)),
        },
        remoteProviders: remoteProvidersEnabled,
        providerKeys: providerKeysPayload,
        providerConfigs: providerConfigsDraft,
      });
      setSnap(next);
      syncDraftsFromSnapshot(next);
      setProviderDraft(EMPTY_PROVIDER_DRAFT);
      setProviderTouched(CLEAN_PROVIDER_TOUCHED);
      setProviderVisibility(HIDDEN_PROVIDER_KEYS);
      setToast("Settings & providers saved");
    } catch (e) {
      setToast(`Not saved: ${errMsg(e)}`);
    } finally {
      setBusy(false);
    }
  }

  async function rescan() {
    setBusy(true);
    try {
      const next = await backend.rescanModels();
      setSnap(next);
      if (activeChat && !activeChat.settings.modelId) {
        const first = pickPreferredChatModel(next.chatModels);
        if (first) setSnap(await backend.setChatSettings(settingsPayload(activeChat, { modelId: first.id })));
      }
      setToast("Models rescanned");
    } catch (e) {
      setToast(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  function updateProviderConfigDraft(providerId: ProviderId, patch: Partial<ProviderConfig>) {
    setProviderConfigsDraft((prev) => {
      const existing: ProviderConfig = prev[providerId] ?? {
        enabled: true,
        baseUrl: null,
        defaultModel: null,
        enabledModels: [],
        cachedModels: [],
      };
      return {
        ...prev,
        [providerId]: {
          ...existing,
          ...patch,
        },
      };
    });
  }

  // ── Screens ──────────────────────────────────────────────────────────────────
  if (loading) return <div className="screen-center"><div className="loading-spinner" /></div>;

  if (!snap?.setupComplete) {
    const pwOk = setupForm.password.length >= 8 && setupForm.password === setupForm.confirm;
    return (
      <div className="auth-screen">
        <form
          className="auth-box"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!setupForm.username.trim()) {
              setToast("Username required");
              return;
            }
            if (!pwOk) {
              setToast("Password must be 8+ chars and match");
              return;
            }
            await run(() =>
              backend.initializeSetup({
                username: setupForm.username.trim(),
                password: setupForm.password,
                displayName: setupForm.username.trim(),
                profileAvatarBase64: null,
                characterName: "Assistant",
                characterDescription: "Local AI",
                characterStyleNotes: "Helpful, concise, honest.",
                characterAvatarBase64: null,
              }),
            );
          }}
        >
          <div className="auth-logo">AI</div>
          <div className="auth-head">
            <h1>Set up AI Chat</h1>
            <p>Create an encrypted local account. Your chats and API keys stay encrypted on this device.</p>
          </div>
          {toast && <div className="auth-error">{toast}</div>}
          <label className="field"><span>Username</span><input required autoFocus autoComplete="username" placeholder="Username" value={setupForm.username} onChange={(e) => setSetupForm((p) => ({ ...p, username: e.target.value }))} /></label>
          <label className="field"><span>Password</span><input required type="password" autoComplete="new-password" placeholder="8+ characters" value={setupForm.password} onChange={(e) => setSetupForm((p) => ({ ...p, password: e.target.value }))} /></label>
          <label className="field"><span>Confirm password</span><input required type="password" autoComplete="new-password" placeholder="Repeat" value={setupForm.confirm} onChange={(e) => setSetupForm((p) => ({ ...p, confirm: e.target.value }))} /></label>
          <div className="password-meter" data-ok={pwOk}><div className="pm-bar" /><span>{setupForm.password.length < 8 ? "Use 8+ characters" : setupForm.password !== setupForm.confirm ? "Passwords don't match" : "Ready"}</span></div>
          <button className="primary-button full" disabled={busy || !pwOk || !setupForm.username.trim()} type="submit"><UserPlus size={15} /> Create account</button>
          <div className="auth-badges"><span>Local-first</span><span>AES-256</span><span>USB portable</span></div>
        </form>
      </div>
    );
  }

  if (snap.locked) {
    return (
      <div className="lock-shell">
        <div className="lock-hero">
          <div className="lock-eyebrow"><Lock size={13} /> Encrypted · Local-first</div>
          <h1>AI Chat</h1>
          <p>A modern workspace for local GGUF models, Ollama, LM Studio, and cloud AI providers — encrypted on disk.</p>
          <div className="lock-features"><span>GGUF / llama.cpp</span><span>11 Providers</span><span>AES-256</span><span>USB portable</span></div>
        </div>
        <div className="lock-card">
          <div className="lock-card-head">
            <div className="lock-icon"><Lock size={20} /></div>
            <div><strong>Unlock</strong><span>Sign in to your local account</span></div>
          </div>
          {toast && <div className="auth-error">{toast}</div>}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!lockUser.trim() || !lockPass) {
                setToast("Username and password required");
                return;
              }
              await run(() => backend.unlockWithPassword(lockUser.trim(), lockPass));
              setLockPass("");
              setLockUser("");
            }}
          >
            <label className="field"><span>Username</span><input required autoFocus autoComplete="username" placeholder="Username" value={lockUser} onChange={(e) => setLockUser(e.target.value)} /></label>
            <label className="field" style={{ marginTop: 8 }}><span>Password</span><input required type="password" autoComplete="current-password" placeholder="Password" value={lockPass} onChange={(e) => setLockPass(e.target.value)} /></label>
            <button className="primary-button full" style={{ marginTop: 14, borderRadius: 9, minHeight: 42 }} disabled={busy || !lockUser.trim() || !lockPass} type="submit"><Lock size={14} /> Unlock</button>
          </form>
          <p className="lock-footnote">Data is encrypted locally. No recovery if you forget your password.</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`app-shell${collapsed ? " collapsed" : ""}`}>
      <Sidebar
        collapsed={collapsed}
        view={view}
        activeChatId={activeChat?.id ?? null}
        chats={visibleChats}
        chatSearch={chatSearch}
        showArchived={showArchived}
        readyProviderCount={readyProviderCount}
        remoteProvidersEnabled={remoteProvidersEnabled}
        searchInputRef={searchInputRef}
        onToggleCollapse={() => setCollapsed((v) => !v)}
        onSelectView={(v) => {
          setView(v);
          if (v === "backups") void refreshBackups();
        }}
        onSearchChange={setChatSearch}
        onToggleArchived={() => setShowArchived((v) => !v)}
        onNewChat={() => {
          setNewChatTargetId(null);
          setNewChatForm(defaultNewForm(nextTitle(snap.chats), preferredChatModel?.id ?? ""));
          setShowNewChat(true);
        }}
        onSelectChat={(chatId) => void selectChat(chatId)}
        onContextMenu={openCtxMenu}
        onToggleFavorite={(chatId) => void run(() => backend.toggleChatFlag(chatId, "favorite"))}
        snap={snap}
      />

      <main className="workspace">
        <header className="topbar">
          <div
            className="topbar-left"
            data-chat-ctx={view === "chat" && activeChat ? activeChat.id : undefined}
            onContextMenu={view === "chat" && activeChat ? (e) => openCtxMenu(e, activeChat.id) : undefined}
          >
            <div className="topbar-title-block">
              <strong className="topbar-title">
                {view === "chat" && activeChat ? activeChat.title : VIEW_LABELS[view]}
              </strong>
              {view === "chat" && <span className="topbar-subtitle">{activeModelLabel}</span>}
            </div>
            {view === "chat" && incognito && (
              <span className="incognito-badge"><ShieldOff size={11} /> Incognito</span>
            )}
          </div>

          <div className="topbar-right">
            {view === "chat" && activeChat && (
              <>
                <ModelPicker
                  triggerRef={modelPickerTriggerRef}
                  models={chatModels}
                  providers={snap.providers}
                  selectedModelId={modelId}
                  onSelect={(nextModelId) =>
                    void run(() => backend.setChatSettings(settingsPayload(activeChat, { modelId: nextModelId || null })))
                  }
                  onManageProviders={() => setView("providers")}
                />
                <button
                  className="icon-button subtle"
                  title="Rescan local models"
                  type="button"
                  disabled={busy}
                  onClick={() => void rescan()}
                >
                  <RefreshCw size={14} className={busy ? "spin" : ""} />
                </button>
                <button
                  className={`icon-button subtle${incognito ? " active-icon" : ""}`}
                  title="Toggle incognito mode"
                  type="button"
                  onClick={toggleIncognito}
                >
                  <ShieldOff size={14} />
                </button>
                <button
                  className={`icon-button subtle${showDrawer ? " active-icon" : ""}`}
                  title="Chat settings"
                  type="button"
                  onClick={() => (showDrawer ? setShowDrawer(false) : openDrawer())}
                >
                  <Sliders size={14} />
                </button>
              </>
            )}
            <button
              className="icon-button subtle"
              title="Lock app"
              type="button"
              onClick={() => {
                setIncognito(false);
                setIncognitoMessages({});
                void run(() => backend.lock());
              }}
            >
              <Lock size={14} />
            </button>
          </div>
        </header>

        <section className="workspace-body">
          {/* ── Chat view ── */}
          {view === "chat" && (
            <div className="chat-layout">
              {!activeChat ? (
                <div className="empty-state">
                  <MessageSquare size={26} className="empty-icon" />
                  <p>No chat open</p>
                  <span>Click New chat to begin</span>
                </div>
              ) : (
                <>
                  <div
                    className={`chat-layout-inner ${showWorkspacePanel && (activeChat.settings.contextFolderPath || snap.config.paths.workspacePath) ? "has-workspace" : ""}`}
                    style={{ display: "flex", flex: 1, minHeight: 0, overflow: "hidden" }}
                  >
                    <div
                      ref={messageListRef}
                      className="message-list"
                      data-chat-ctx={activeChat.id}
                      style={{ flex: 1, minWidth: 0 }}
                      onContextMenu={(e) => {
                        if (e.target instanceof HTMLElement && e.target.closest("button,input,textarea,select,a")) return;
                        openCtxMenu(e, activeChat.id);
                      }}
                    >
                      {activeMessages.length === 0 ? (
                        <EmptyChatState
                          activeModel={activeModel}
                          hasModels={hasModels}
                          activeProviderUnavailable={activeProviderUnavailable}
                          incognito={incognito}
                          busy={busy}
                          onPickPrompt={(prompt) => {
                            setText(prompt);
                            requestAnimationFrame(() => taRef.current?.focus());
                          }}
                          onOpenProviders={() => setView("providers")}
                        />
                      ) : (
                        activeMessages.map((m) => (
                          <MessageItem
                            key={m.id}
                            message={m}
                            chat={activeChat}
                            profile={snap.profile}
                            character={snap.character}
                            incognito={incognito}
                            isGenerating={Boolean(generating[activeChat.id])}
                            onApplyTools={(cId, mId) => void handleApplyTools(cId, mId)}
                            onTogglePin={(cId, mId) => void run(() => backend.togglePinnedMessage(cId, mId))}
                            onEdit={(cId, mId, currentText) =>
                              setDialog({ type: "edit-msg", chatId: cId, targetId: mId, title: "Edit message", value: currentText })
                            }
                            onRegenerate={(cId, mId) => void handleRegenerate(cId, mId)}
                            onDelete={(cId, mId) => void run(() => backend.deleteMessage(cId, mId))}
                            onPreviewMedia={(asset) => setLightboxAsset(asset)}
                          />
                        ))
                      )}
                      <div ref={endRef} />
                    </div>

                    {showWorkspacePanel && (activeChat.settings.contextFolderPath || snap.config.paths.workspacePath) && (
                      <WorkspacePanel
                        folderPath={activeChat.settings.contextFolderPath || snap.config.paths.workspacePath!}
                        onClose={() => setShowWorkspacePanel(false)}
                      />
                    )}
                  </div>

                  <Composer
                    text={text}
                    textareaRef={taRef}
                    chatId={activeChat.id}
                    isGenerating={Boolean(generating[activeChat.id])}
                    incognito={incognito}
                    busy={busy}
                    hasModels={hasModels}
                    modelId={modelId}
                    models={chatModels}
                    providers={snap.providers}
                    modelsDir={snap.directories.modelsDir}
                    activeProviderUnavailable={activeProviderUnavailable}
                    hasWorkspace={Boolean(activeChat.settings.contextFolderPath || snap.config.paths.workspacePath)}
                    showWorkspacePanel={showWorkspacePanel}
                    showGen={showGen}
                    genPrompt={genPrompt}
                    canGenerateImage={canGenerateImage}
                    canGenerateVideo={canGenerateVideo}
                    canGenerateAudio={canGenerateAudio}
                    inputTokens={inputTok}
                    showPerformance={showPerformance}
                    lastStats={lastStats}
                    onTextChange={setText}
                    onKeyDown={onKey}
                    onSend={() => void send()}
                    onStop={() => void handleStopGeneration()}
                    onSelectModel={(nextModelId) =>
                      void run(() => backend.setChatSettings(settingsPayload(activeChat, { modelId: nextModelId || null })))
                    }
                    onManageProviders={() => setView("providers")}
                    onAttach={(e, kind) => void attach(e, kind)}
                    onAttachFolder={() => void attachFolder()}
                    onToggleWorkspacePanel={() => setShowWorkspacePanel((v) => !v)}
                    onToggleGen={() => setShowGen((v) => !v)}
                    onGenPromptChange={setGenPrompt}
                    onGenerateMedia={(kind) => void generate(kind)}
                  />
                </>
              )}
            </div>
          )}

          {/* ── Code Mode view ── */}
          {view === "code" && (
            <CodeView
              snap={snap}
              activeChat={activeChat}
              chatModels={chatModels}
              providers={snap.providers}
              isGenerating={Boolean(activeChat && generating[activeChat.id])}
              busy={busy}
              onSelectModel={(nextModelId) => {
                if (activeChat) {
                  void run(() => backend.setChatSettings(settingsPayload(activeChat, { modelId: nextModelId || null })));
                }
              }}
              onManageProviders={() => setView("providers")}
              onPickWorkspace={async () => {
                if (!activeChat) {
                  setToast("Create or select a chat first to attach a workspace folder.");
                  return;
                }
                await attachFolder();
              }}
              onSendAgentPrompt={handleCodeSendPrompt}
              onApplyMessageTools={handleCodeApplyTools}
              onContinueAgent={handleCodeContinue}
              onStopGeneration={() => void handleStopGeneration()}
              onError={(msg) => setToast(msg)}
              onNotice={(msg) => setToast(msg)}
            />
          )}

          {/* ── Providers view ── */}
          {view === "providers" && (
            <ProvidersView
              providers={snap.providers}
              remoteProvidersEnabled={remoteProvidersEnabled}
              onToggleRemoteProviders={setRemoteProvidersEnabled}
              providerDraft={providerDraft}
              providerTouched={providerTouched}
              providerVisibility={providerVisibility}
              providerConfigsDraft={providerConfigsDraft}
              onChangeKey={(field, value) => {
                setProviderDraft((prev) => ({ ...prev, [field]: value }));
                setProviderTouched((prev) => ({ ...prev, [field]: true }));
              }}
              onClearKey={(field) => {
                setProviderDraft((prev) => ({ ...prev, [field]: "" }));
                setProviderTouched((prev) => ({ ...prev, [field]: true }));
              }}
              onToggleKeyVisibility={(field) =>
                setProviderVisibility((prev) => ({ ...prev, [field]: !prev[field] }))
              }
              onUpdateProviderConfig={updateProviderConfigDraft}
              onSave={() => void saveAppSettings()}
              saving={busy}
              technicalMode={technicalMode}
              setToast={setToast}
            />
          )}

          {/* ── Models view ── */}
          {view === "models" && (
            <section className="view-stack">
              <Collapsible title="Available Models" icon={<Wrench size={14} />}>
                <p className="compact-note">
                  Local models directory: <code style={{ fontSize: "0.68rem", wordBreak: "break-all" }}>{snap.directories.modelsDir}</code>
                </p>
                {![...snap.chatModels, ...snap.imageModels, ...snap.videoModels, ...audioModels].length ? (
                  <p className="compact-note">No models available. Add .gguf files or configure an API provider, then rescan.</p>
                ) : (
                  <div className="table-wrap">
                    <table className="list-table">
                      <thead><tr><th>Name</th><th>Source</th><th>Type</th><th>Size</th><th>Status</th></tr></thead>
                      <tbody>
                        {[...snap.chatModels, ...snap.imageModels, ...snap.videoModels, ...audioModels].map((m) => (
                          <tr key={m.id}>
                            <td>{m.name}{technicalMode && <small className="row-tech">{m.id} · {m.path}</small>}</td>
                            <td>{m.providerId ? (providerStatusById.get(m.providerId as ProviderId)?.label ?? m.providerId) : "Local"}</td>
                            <td>{m.kind}</td>
                            <td>{m.providerId ? "API" : fmtBytes(m.sizeBytes)}</td>
                            <td><span className={`status-dot ${m.missing ? "missing" : m.available ? "ready" : "detected"}`}>{m.missing ? "Missing" : m.available ? "Ready" : "Detected"}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <div className="inline-actions" style={{ marginTop: 10 }}>
                  <button className="secondary-button" type="button" disabled={busy} onClick={() => void rescan()}>
                    <RefreshCw size={13} /> Rescan local
                  </button>
                  <button className="secondary-button" type="button" onClick={() => setView("providers")}>
                    <KeyRound size={13} /> Manage API providers
                  </button>
                </div>
              </Collapsible>
              <Collapsible title="Local Runtimes" icon={<Cpu size={14} />} open={false}>
                <div className="runtime-grid">
                  {snap.runtimes.map((r) => (
                    <div key={r.id} className="runtime-row">
                      <span>{r.kind}</span>
                      <strong>{r.available ? "Ready" : "Missing"}</strong>
                      <small>{r.note}</small>
                      {technicalMode && <code className="runtime-path">{r.path}</code>}
                    </div>
                  ))}
                </div>
              </Collapsible>
            </section>
          )}

          {/* ── Media Studio & Gallery view ── */}
          {(view === "studio" || view === "gallery") && (
            <MediaStudioView
              snap={snap}
              initialTab={view === "gallery" ? "gallery" : "image"}
              busy={busy}
              canGenerateImage={canGenerateImage}
              canGenerateVideo={canGenerateVideo}
              canGenerateAudio={canGenerateAudio}
              onGenerate={handleStudioGenerate}
              onDeleteAsset={handleDeleteMediaAsset}
              onOpenLightbox={setLightboxAsset}
              onOpenProviders={() => setView("providers")}
            />
          )}

          {/* ── Settings view ── */}
          {view === "settings" && pathsDraft && (
            <section className="view-stack settings-stack">
              <div className="settings-hero">
                <div>
                  <strong>Settings</strong>
                  <span>{snap.offlineNotice}</span>
                </div>
                <span className={`mode-badge${technicalMode ? " active" : ""}`}>
                  {technicalMode ? "Geek mode on" : "Standard mode"}
                </span>
              </div>

              <div className="settings-quick-grid">
                <div className="settings-quick-card">
                  <span>Models</span>
                  <strong>{chatModels.length + imageModels.length + videoModels.length}</strong>
                  <small>{chatModels.filter((m) => m.providerId).length} via API · {chatModels.filter((m) => !m.providerId).length} local</small>
                </div>
                <div className="settings-quick-card">
                  <span>Providers</span>
                  <strong>{readyProviderCount}/{snap.providers.length}</strong>
                  <small>
                    <button type="button" className="inline-link-btn" onClick={() => setView("providers")}>
                      Open Providers
                    </button>
                  </small>
                </div>
                <div className="settings-quick-card">
                  <span>Privacy</span>
                  <strong>{remoteProvidersEnabled ? "Hybrid" : "Local"}</strong>
                  <small>Telemetry off</small>
                </div>
                <div className="settings-quick-card">
                  <span>Interface</span>
                  <strong>{scale}%</strong>
                  <small>{theme.name} · {msgStyle}</small>
                </div>
              </div>

              <Collapsible title="Identity" icon={<UserPlus size={14} />}>
                <div className="two-col">
                  <div className="customize-section">
                    <span className="customize-section-label">Profile</span>
                    <div className="customize-row">
                      <label className="customize-avatar-upload">
                        <div className="customize-avatar">
                          {profileDraft.avatarBase64 ? <img src={`data:image/png;base64,${profileDraft.avatarBase64}`} alt="" />
                            : snap.profile?.avatarPath ? <img src={backend.toAssetUrl(snap.profile.avatarPath)} alt="" />
                            : <span>{initial(profileDraft.displayName, "U")}</span>}
                          <div className="customize-avatar-overlay"><Image size={13} /></div>
                        </div>
                        <input hidden type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; if (f.size > 4 * 1024 * 1024) { setToast("Under 4 MB please"); return; } const b64 = await toB64(f); setProfileDraft((p) => ({ ...p, avatarBase64: b64 })); }} />
                      </label>
                      <label className="field" style={{ flex: 1 }}><span>Display name</span><input value={profileDraft.displayName} onChange={(e) => setProfileDraft((p) => ({ ...p, displayName: e.target.value }))} /></label>
                    </div>
                  </div>
                  <div className="customize-section">
                    <span className="customize-section-label">Assistant</span>
                    <div className="customize-row">
                      <label className="customize-avatar-upload">
                        <div className="customize-avatar ai">
                          {characterDraft.avatarBase64 ? <img src={`data:image/png;base64,${characterDraft.avatarBase64}`} alt="" />
                            : snap.character?.avatarPath ? <img src={backend.toAssetUrl(snap.character.avatarPath)} alt="" />
                            : <span>{initial(characterDraft.name, "A")}</span>}
                          <div className="customize-avatar-overlay"><Image size={13} /></div>
                        </div>
                        <input hidden type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; if (f.size > 4 * 1024 * 1024) { setToast("Under 4 MB please"); return; } const b64 = await toB64(f); setCharacterDraft((p) => ({ ...p, avatarBase64: b64 })); }} />
                      </label>
                      <label className="field" style={{ flex: 1 }}><span>Assistant name</span><input value={characterDraft.name} onChange={(e) => setCharacterDraft((p) => ({ ...p, name: e.target.value }))} /></label>
                    </div>
                    <label className="field"><span>Description</span><input value={characterDraft.description} onChange={(e) => setCharacterDraft((p) => ({ ...p, description: e.target.value }))} /></label>
                    <label className="field"><span>Default style notes</span><textarea rows={3} value={characterDraft.styleNotes} onChange={(e) => setCharacterDraft((p) => ({ ...p, styleNotes: e.target.value }))} /></label>
                  </div>
                </div>
                <button className="secondary-button" type="button" disabled={busy || !profileDraft.displayName.trim() || !characterDraft.name.trim()} onClick={() => void saveIdentitySettings()}>Save identity</button>
              </Collapsible>

              <Collapsible title="Appearance" icon={<Palette size={14} />}>
                <div className="theme-mode-tabs" role="tablist" aria-label="Theme groups">
                  {([
                    { id: "all", label: "All", icon: <Palette size={11} /> },
                    { id: "light", label: "Light", icon: <Sun size={11} /> },
                    { id: "dark", label: "Dark", icon: <Moon size={11} /> },
                    { id: "night", label: "Night", icon: <Star size={11} /> },
                  ] as const).map((group) => (
                    <button
                      key={group.id}
                      className={`theme-mode-button${themeGroup === group.id ? " active" : ""}`}
                      type="button"
                      role="tab"
                      aria-selected={themeGroup === group.id}
                      onClick={() => setThemeGroup(group.id)}
                    >
                      {group.icon}
                      <span>{group.label}</span>
                    </button>
                  ))}
                </div>
                <div className="theme-grid">
                  {appearanceThemes.map((t) => (
                    <button
                      key={t.id}
                      className={`theme-tile${themeId === t.id ? " active" : ""}`}
                      type="button"
                      onClick={() => {
                        setThemeGroup(t.mode);
                        setThemeId(t.id);
                      }}
                    >
                      <span className="theme-swatch" style={themeSwatchStyle(t)} />
                      <strong>{t.name}</strong>
                      <span>{t.mode === "light" ? <Sun size={10} /> : t.mode === "night" ? <Moon size={10} /> : <Palette size={10} />} {t.mode}</span>
                    </button>
                  ))}
                </div>
                <label className="toggle-row"><span>Smooth animations</span><input type="checkbox" checked={smooth} onChange={(e) => setSmooth(e.target.checked)} /></label>
                <label className="toggle-row"><span>Compact density</span><input type="checkbox" checked={compact} onChange={(e) => setCompact(e.target.checked)} /></label>
                <label className="toggle-row"><span>Auto-scroll during replies</span><input type="checkbox" checked={autoScroll} onChange={(e) => setAutoScroll(e.target.checked)} /></label>
                <label className="toggle-row"><span>Animated reveal (non-streaming)</span><input type="checkbox" checked={typewriter} onChange={(e) => setTypewriter(e.target.checked)} /></label>
                <label className="toggle-row"><span>Show performance badges</span><input type="checkbox" checked={showPerformance} onChange={(e) => setShowPerformance(e.target.checked)} /></label>
                <label className="toggle-row"><span>Wide message column</span><input type="checkbox" checked={wideMessages} onChange={(e) => setWideMessages(e.target.checked)} /></label>
                <label className="toggle-row"><span>Start with sidebar collapsed</span><input type="checkbox" checked={collapsed} onChange={(e) => setCollapsed(e.target.checked)} /></label>
                <label className="field"><span>Message style</span><select value={msgStyle} onChange={(e) => setMsgStyle(e.target.value as AppearanceSettings["messageStyle"])}><option value="minimal">Minimal</option><option value="cards">Cards</option><option value="bubbles">Bubbles</option></select></label>
                <label className="field"><span>Scale — {scale}%</span><input type="range" min={85} max={115} step={5} value={scale} onChange={(e) => setScale(Number(e.target.value))} /></label>
              </Collapsible>

              <Collapsible title="Generation & Performance" icon={<Cpu size={14} />} open={false}>
                <div className="two-col">
                  <label className="field"><span>CPU threads</span><input type="number" min={1} max={128} value={threads} onChange={(e) => setThreads(e.target.value === "" ? "" : Number(e.target.value))} placeholder="Auto" /></label>
                  <label className="field"><span>GPU/NPU layers</span><input type="number" min={0} max={999} value={gpuLayers} onChange={(e) => setGpuLayers(e.target.value === "" ? "" : Number(e.target.value))} placeholder="Auto" /></label>
                  <label className="field"><span>Max output tokens</span><input type="number" min={512} max={8192} value={maxTokens} onChange={(e) => setMaxTokens(e.target.value === "" ? "" : Number(e.target.value))} placeholder="2048" /></label>
                </div>
                <p className="compact-note">Applies to both local GGUF and cloud API providers (when supported). Leave threads/GPU blank for auto detection.</p>
              </Collapsible>

              <Collapsible title="Geek Mode" icon={<Wrench size={14} />} open={technicalMode}>
                <label className="toggle-row">
                  <span>Show technical details</span>
                  <input type="checkbox" checked={technicalMode} onChange={(e) => setTechnicalMode(e.target.checked)} />
                </label>
                <p className="compact-note">Reveals model IDs, provider IDs, exact endpoints, runtime paths, and raw diagnostic JSON.</p>
                {technicalMode && (
                  <div className="tech-callout">
                    <code>appRoot: {snap.directories.appRoot}</code>
                    <code>dataDir: {snap.directories.dataDir}</code>
                    <code>runtimesDir: {snap.directories.runtimesDir}</code>
                  </div>
                )}
              </Collapsible>

              <Collapsible title="Paths" icon={<FileUp size={14} />} open={false}>
                <div className="field" style={{ marginBottom: "1rem" }}>
                  <span>Global Workspace</span>
                  <div className="flex-row">
                    <input type="text" readOnly placeholder="No workspace selected" value={pathsDraft.workspacePath ?? ""} style={{ flex: 1 }} />
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={async () => {
                        try {
                          const selected = await open({ directory: true, multiple: false, title: "Select Global Workspace" });
                          if (selected && typeof selected === "string") {
                            setPathsDraft((p) => (p ? { ...p, workspacePath: selected } : p));
                          }
                        } catch (e) {
                          setToast(errMsg(e));
                        }
                      }}
                    >
                      Browse...
                    </button>
                    {pathsDraft.workspacePath && (
                      <button type="button" className="secondary-button" onClick={() => setPathsDraft((p) => (p ? { ...p, workspacePath: null } : p))}>Clear</button>
                    )}
                  </div>
                </div>
                <div className="two-col">
                  {Object.entries(pathsDraft)
                    .filter(([k]) => k !== "workspacePath" && (technicalMode || ["appRoot", "dataDir", "modelsDir", "imageModelsDir", "videoModelsDir", "runtimesDir", "backupsDir"].includes(k)))
                    .map(([k, v]) => (
                      <label key={k} className="field">
                        <span>{k}</span>
                        <input value={typeof v === "string" ? v : ""} onChange={(e) => setPathsDraft((p) => (p ? { ...p, [k]: e.target.value } : p))} />
                      </label>
                    ))}
                </div>
              </Collapsible>

              <Collapsible title="Security & Privacy" icon={<Lock size={14} />} open={false}>
                <label className="field"><span>Auto-lock (minutes)</span><input type="number" min={1} max={120} value={autoLock} style={{ maxWidth: 96 }} onChange={(e) => setAutoLock(Number(e.target.value))} /></label>
                <label className="toggle-row"><span>Enable API providers</span><input type="checkbox" checked={remoteProvidersEnabled} onChange={(e) => setRemoteProvidersEnabled(e.target.checked)} /></label>
                <label className="toggle-row"><span>Telemetry disabled</span><input type="checkbox" checked disabled /></label>
              </Collapsible>

              <button className="primary-button" type="button" disabled={busy} onClick={() => void saveAppSettings()}>Save settings</button>
            </section>
          )}

          {/* ── Diagnostics view ── */}
          {view === "diagnostics" && (
            <DiagnosticsView
              snap={snap}
              diag={diag}
              setDiag={setDiag}
              lastStats={lastStats}
              generationHistory={generationHistory}
              sysMeta={sysMeta}
              technicalMode={technicalMode}
              setToast={setToast}
            />
          )}

          {/* ── Backups view ── */}
          {view === "backups" && (
            <section className="view-stack">
              <Collapsible title="Backups" icon={<Archive size={14} />}>
                <p className="compact-note">Backups: <code style={{ fontSize: "0.68rem" }}>{snap.directories.backupsDir}</code></p>
                <div className="inline-actions">
                  <button className="secondary-button" type="button" disabled={busy || backupsLoading} onClick={() => void createBackup()}><Archive size={13} /> Create backup</button>
                  <button className="secondary-button" type="button" disabled={backupsLoading} onClick={() => void refreshBackups()}><RefreshCw size={13} className={backupsLoading ? "spin" : ""} /> Refresh</button>
                </div>
                {backupsLoading ? <p className="compact-note">Loading backups…</p> : !backups.length ? <p className="compact-note">No backups yet.</p> : (
                  <div className="table-wrap">
                    <table className="list-table">
                      <thead><tr><th>Created</th><th>Files</th><th>Size</th><th>Path</th></tr></thead>
                      <tbody>
                        {backups.map((b) => (
                          <tr key={b.id}>
                            <td>{fmtShortDate(b.createdAt)}</td>
                            <td>{b.filesCopied}</td>
                            <td>{fmtBytes(b.sizeBytes)}</td>
                            <td style={{ wordBreak: "break-all" }}>{b.path}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Collapsible>
            </section>
          )}
        </section>
      </main>

      {/* Chat settings drawer */}
      {showDrawer && activeChat && (
        <>
          <div className="drawer-backdrop" onClick={() => setShowDrawer(false)} />
          <aside className="drawer">
            <div className="drawer-head"><strong>Chat settings</strong><button className="icon-button" type="button" onClick={() => setShowDrawer(false)}><X size={15} /></button></div>
            <div className="drawer-body">
              <label className="field"><span>Title</span><input value={chatDraft.title} onChange={(e) => setChatDraft((p) => ({ ...p, title: e.target.value }))} /></label>
              <label className="field"><span>User name</span><input value={chatDraft.userName} placeholder="User" onChange={(e) => setChatDraft((p) => ({ ...p, userName: e.target.value }))} /></label>
              <label className="field"><span>AI name</span><input value={chatDraft.aiName} placeholder="Assistant" onChange={(e) => setChatDraft((p) => ({ ...p, aiName: e.target.value }))} /></label>
              <label className="field">
                <span>Chat model</span>
                <select value={chatDraft.modelId} onChange={(e) => setChatDraft((p) => ({ ...p, modelId: e.target.value }))}>
                  <option value="">{chatModels.length ? "— auto —" : "No models"}</option>
                  {chatModels.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </label>
              <div className="two-col">
                <label className="field">
                  <span>Image model</span>
                  <select value={chatDraft.imageModelId} onChange={(e) => setChatDraft((p) => ({ ...p, imageModelId: e.target.value }))}>
                    <option value="">{imageModels.length ? "None" : "No image models"}</option>
                    {imageModels.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span>Video model</span>
                  <select value={chatDraft.videoModelId} onChange={(e) => setChatDraft((p) => ({ ...p, videoModelId: e.target.value }))}>
                    <option value="">{videoModels.length ? "None" : "No video models"}</option>
                    {videoModels.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                  </select>
                </label>
              </div>
              <label className="field"><span>System instructions</span><textarea rows={5} placeholder="How should the AI behave?" value={chatDraft.aiInstructions} onChange={(e) => setChatDraft((p) => ({ ...p, aiInstructions: e.target.value }))} /></label>
              <div className="preset-row">{INSTRUCTION_PRESETS.map((p) => <button key={p.label} className="mini-button" type="button" onClick={() => setChatDraft((d) => ({ ...d, aiInstructions: p.value }))}>{p.label}</button>)}</div>
            </div>
            <div className="drawer-footer">
              <button className="primary-button" type="button" disabled={busy || !chatDraft.title.trim()} onClick={() => void saveChatDraft()}>Save</button>
              <button className={`secondary-button${incognito ? " active-soft" : ""}`} type="button" onClick={toggleIncognito}><ShieldOff size={13} /> {incognito ? "End incognito" : "Incognito"}</button>
              <button className="icon-button" title="Pin" type="button" onClick={() => void run(() => backend.toggleChatFlag(activeChat.id, "favorite"))}><Star size={14} fill={activeChat.favorite ? "currentColor" : "none"} /></button>
              <button className="icon-button" title="Archive" type="button" onClick={() => void run(() => backend.toggleChatFlag(activeChat.id, "archived"))}><Archive size={14} /></button>
              <button className="icon-button danger" title="Clear messages" type="button" onClick={() => { if (confirm("Clear all messages?")) void run(() => backend.clearChatMessages(activeChat.id)); setShowDrawer(false); }}><Trash2 size={14} /></button>
            </div>
          </aside>
        </>
      )}

      {/* New chat dialog */}
      {showNewChat && (
        <div className="dialog-backdrop" onClick={() => { setShowNewChat(false); setNewChatTargetId(null); }}>
          <form
            className="dialog-card"
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newChatForm.title.trim()) {
                setToast("Title required");
                return;
              }
              setBusy(true);
              try {
                let next: AppSnapshot;
                if (newChatTargetId) {
                  const chat = snap.chats.find((c) => c.id === newChatTargetId);
                  if (!chat) throw new Error("Chat not found");
                  next = await backend.renameChat(chat.id, newChatForm.title.trim());
                  const renamed = next.chats.find((c) => c.id === chat.id) ?? chat;
                  next = await backend.setChatSettings(settingsPayload(renamed, { modelId: newChatForm.modelId || null, userName: newChatForm.userName || null, aiName: newChatForm.aiName || null, aiInstructions: newChatForm.instructions || null }));
                } else {
                  const created = await backend.createChat(newChatForm.title.trim());
                  const chat = created.chats.find((c) => c.id === created.activeChatId) ?? created.chats[0];
                  next = chat ? await backend.setChatSettings(settingsPayload(chat, { modelId: newChatForm.modelId || null, userName: newChatForm.userName || null, aiName: newChatForm.aiName || null, aiInstructions: newChatForm.instructions || null })) : created;
                }
                setSnap(next);
                setShowNewChat(false);
                setNewChatTargetId(null);
                setView("chat");
              } catch (e2) {
                setToast(errMsg(e2));
              } finally {
                setBusy(false);
              }
            }}
          >
            <div className="dialog-head"><strong>{newChatTargetId ? "Edit chat" : "New chat"}</strong><button className="icon-button" type="button" onClick={() => { setShowNewChat(false); setNewChatTargetId(null); }}><X size={14} /></button></div>
            <label className="field"><span>Title</span><input autoFocus value={newChatForm.title} onChange={(e) => setNewChatForm((p) => ({ ...p, title: e.target.value }))} /></label>
            <label className="field">
              <span>Model</span>
              <select value={newChatForm.modelId} onChange={(e) => setNewChatForm((p) => ({ ...p, modelId: e.target.value }))}>
                <option value="">{chatModels.length ? "Auto-select first available" : "No models"}</option>
                {chatModels.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </label>
            <div className="two-col">
              <label className="field"><span>User name</span><input value={newChatForm.userName} placeholder="User" onChange={(e) => setNewChatForm((p) => ({ ...p, userName: e.target.value }))} /></label>
              <label className="field"><span>AI name</span><input value={newChatForm.aiName} placeholder="Assistant" onChange={(e) => setNewChatForm((p) => ({ ...p, aiName: e.target.value }))} /></label>
            </div>
            <label className="field"><span>System instructions</span><textarea rows={3} placeholder="How should the AI behave?" value={newChatForm.instructions} onChange={(e) => setNewChatForm((p) => ({ ...p, instructions: e.target.value }))} /></label>
            <div className="preset-row">{INSTRUCTION_PRESETS.map((p) => <button key={p.label} className="mini-button" type="button" onClick={() => setNewChatForm((d) => ({ ...d, instructions: p.value }))}>{p.label}</button>)}</div>
            <div className="dialog-actions">
              <button className="secondary-button" type="button" onClick={() => { setShowNewChat(false); setNewChatTargetId(null); }}>Cancel</button>
              <button className="primary-button" disabled={busy || !newChatForm.title.trim()} type="submit">{newChatTargetId ? "Save" : "Create"}</button>
            </div>
          </form>
        </div>
      )}

      {/* Context menu */}
      {contextMenu && ctxChat && (
        <div className="custom-context-menu" style={{ top: menuY, left: menuX }} onClick={(e) => e.stopPropagation()}>
          <button className="custom-context-menu-item" type="button" onClick={() => { openCustomize(ctxChat); setContextMenu(null); }}><Sliders size={13} /> Customize</button>
          <button className="custom-context-menu-item" type="button" onClick={() => { setContextMenu(null); setDialog({ type: "rename-chat", chatId: ctxChat.id, title: "Rename chat", value: ctxChat.title }); }}><MessageSquare size={13} /> Rename</button>
          <button className="custom-context-menu-item" type="button" onClick={() => { setContextMenu(null); void run(() => backend.toggleChatFlag(ctxChat.id, "favorite")); }}><Star size={13} fill={ctxChat.favorite ? "currentColor" : "none"} /> {ctxChat.favorite ? "Unpin" : "Pin"}</button>
          <button className="custom-context-menu-item" type="button" onClick={() => { setContextMenu(null); void run(() => backend.toggleChatFlag(ctxChat.id, "archived")); }}><Archive size={13} /> {ctxChat.archived ? "Unarchive" : "Archive"}</button>
          <div className="custom-context-menu-divider" />
          <button className="custom-context-menu-item danger" type="button" onClick={() => { setContextMenu(null); setDialog({ type: "delete-chat", chatId: ctxChat.id, title: "Delete chat", value: ctxChat.title }); }}><Trash2 size={13} /> Delete</button>
        </div>
      )}

      {/* Dialogs */}
      {dialog && (
        <div className="dialog-backdrop" onClick={() => setDialog(null)}>
          <form
            className="dialog-card"
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                let next: AppSnapshot | null = null;
                if (dialog.type === "delete-chat") next = await backend.deleteChat(dialog.chatId);
                else if (dialog.type === "rename-chat" && dialog.value.trim()) next = await backend.renameChat(dialog.chatId, dialog.value.trim());
                else if (dialog.type === "edit-msg" && dialog.targetId && dialog.value.trim()) next = await backend.updateMessage(dialog.chatId, dialog.targetId, dialog.value.trim());
                if (next) setSnap(next);
                setDialog(null);
              } catch (e2) {
                setToast(errMsg(e2));
              } finally {
                setBusy(false);
              }
            }}
          >
            <div className="dialog-head"><strong>{dialog.title}</strong><button className="icon-button" type="button" onClick={() => setDialog(null)}><X size={13} /></button></div>
            {dialog.type === "delete-chat" ? (
              <p style={{ fontSize: "0.85rem", lineHeight: "1.4" }}>Delete <strong>"{dialog.value}"</strong>? This cannot be undone.</p>
            ) : dialog.type === "rename-chat" ? (
              <label className="field"><span>Name</span><input required autoFocus value={dialog.value} onChange={(e) => setDialog({ ...dialog, value: e.target.value })} /></label>
            ) : (
              <label className="field"><span>Message</span><textarea required autoFocus rows={5} value={dialog.value} onChange={(e) => setDialog({ ...dialog, value: e.target.value })} /></label>
            )}
            <div className="dialog-actions">
              <button className="secondary-button" type="button" onClick={() => setDialog(null)}>Cancel</button>
              <button className="primary-button" style={dialog.type === "delete-chat" ? { background: "var(--danger)", borderColor: "var(--danger)" } : {}} disabled={busy || (dialog.type !== "delete-chat" && !dialog.value.trim())} type="submit">{dialog.type === "delete-chat" ? "Delete" : "Save"}</button>
            </div>
          </form>
        </div>
      )}

      {/* Customize modal */}
      {customizeForm && (
        <div className="dialog-backdrop" onClick={() => setCustomizeForm(null)}>
          <form
            className="dialog-card"
            style={{ width: "min(520px, 100%)" }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                const chat = snap.chats.find((c) => c.id === customizeForm.chatId);
                if (!chat) throw new Error("Chat not found");
                let src = chat;
                let next: AppSnapshot | null = null;
                const title = customizeForm.title.trim();
                if (title && title !== chat.title) {
                  next = await backend.renameChat(chat.id, title);
                  src = next.chats.find((c) => c.id === chat.id) ?? chat;
                }
                next = await backend.setChatSettings(
                  settingsPayload(src, {
                    modelId: customizeForm.modelId || null,
                    imageModelId: customizeForm.imageModelId || null,
                    videoModelId: customizeForm.videoModelId || null,
                    userName: customizeForm.userName || null,
                    aiName: customizeForm.aiName || null,
                    aiInstructions: customizeForm.aiInstructions || null,
                    userAvatarBase64: customizeForm.userAvatarBase64,
                    aiAvatarBase64: customizeForm.aiAvatarBase64,
                    userAvatarPath: customizeForm.userAvatarPath,
                    aiAvatarPath: customizeForm.aiAvatarPath,
                  }),
                );
                setSnap(next);
                setCustomizeForm(null);
              } catch (e2) {
                setToast(errMsg(e2));
              } finally {
                setBusy(false);
              }
            }}
          >
            <div className="dialog-head"><strong>Customize Chat</strong><button className="icon-button" type="button" onClick={() => setCustomizeForm(null)}><X size={13} /></button></div>
            <div className="customize-section">
              <span className="customize-section-label">Chat</span>
              <label className="field"><span>Title</span><input value={customizeForm.title} onChange={(e) => setCustomizeForm((p) => (p ? { ...p, title: e.target.value } : p))} /></label>
              <div className="two-col">
                <label className="field"><span>Chat model</span><select value={customizeForm.modelId} onChange={(e) => setCustomizeForm((p) => (p ? { ...p, modelId: e.target.value } : p))}><option value="">{chatModels.length ? "Auto" : "No models"}</option>{chatModels.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
                <label className="field"><span>Image model</span><select value={customizeForm.imageModelId} onChange={(e) => setCustomizeForm((p) => (p ? { ...p, imageModelId: e.target.value } : p))}><option value="">None</option>{imageModels.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
              </div>
              <label className="field"><span>Video model</span><select value={customizeForm.videoModelId} onChange={(e) => setCustomizeForm((p) => (p ? { ...p, videoModelId: e.target.value } : p))}><option value="">{videoModels.length ? "None" : "No video models"}</option>{videoModels.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
            </div>
            <div className="customize-section">
              <span className="customize-section-label">You</span>
              <div className="customize-row">
                <label className="customize-avatar-upload">
                  <div className="customize-avatar">
                    {customizeForm.userAvatarBase64 ? <img src={`data:image/png;base64,${customizeForm.userAvatarBase64}`} alt="" />
                      : customizeForm.userAvatarPath ? <img src={backend.toAssetUrl(customizeForm.userAvatarPath)} alt="" />
                      : <span>{customizeForm.userName[0]?.toUpperCase() || "U"}</span>}
                    <div className="customize-avatar-overlay"><Image size={13} /></div>
                  </div>
                  <input hidden type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; if (f.size > 4 * 1024 * 1024) { setToast("Under 4 MB please"); return; } const b64 = await toB64(f); setCustomizeForm((p) => (p ? { ...p, userAvatarBase64: b64, userAvatarPath: null } : p)); }} />
                </label>
                <label className="field" style={{ flex: 1 }}><span>Display name</span><input value={customizeForm.userName} placeholder="Your name" onChange={(e) => setCustomizeForm((p) => (p ? { ...p, userName: e.target.value } : p))} /></label>
              </div>
            </div>
            <div className="customize-section">
              <span className="customize-section-label">AI</span>
              <div className="customize-row">
                <label className="customize-avatar-upload">
                  <div className="customize-avatar ai">
                    {customizeForm.aiAvatarBase64 ? <img src={`data:image/png;base64,${customizeForm.aiAvatarBase64}`} alt="" />
                      : customizeForm.aiAvatarPath ? <img src={backend.toAssetUrl(customizeForm.aiAvatarPath)} alt="" />
                      : <span>{customizeForm.aiName[0]?.toUpperCase() || "A"}</span>}
                    <div className="customize-avatar-overlay"><Image size={13} /></div>
                  </div>
                  <input hidden type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; if (f.size > 4 * 1024 * 1024) { setToast("Under 4 MB please"); return; } const b64 = await toB64(f); setCustomizeForm((p) => (p ? { ...p, aiAvatarBase64: b64, aiAvatarPath: null } : p)); }} />
                </label>
                <label className="field" style={{ flex: 1 }}><span>AI name</span><input value={customizeForm.aiName} placeholder="Assistant" onChange={(e) => setCustomizeForm((p) => (p ? { ...p, aiName: e.target.value } : p))} /></label>
              </div>
            </div>
            <label className="field"><span>AI instructions</span><textarea rows={4} placeholder="e.g. You are a physics tutor. Always show step-by-step derivations with LaTeX." value={customizeForm.aiInstructions} onChange={(e) => setCustomizeForm((p) => (p ? { ...p, aiInstructions: e.target.value } : p))} /></label>
            <div className="preset-row">{INSTRUCTION_PRESETS.map((p) => <button key={p.label} className="mini-button" type="button" onClick={() => setCustomizeForm((f) => (f ? { ...f, aiInstructions: p.value } : f))}>{p.label}</button>)}</div>
            <div className="dialog-actions">
              <button className="secondary-button" type="button" onClick={() => setCustomizeForm(null)}>Cancel</button>
              <button className="primary-button" type="submit" disabled={busy || !customizeForm.title.trim()}>Save</button>
            </div>
          </form>
        </div>
      )}

      <MediaLightbox asset={lightboxAsset} onClose={() => setLightboxAsset(null)} />

      {toast && (
        <div
          className="toast"
          role="alert"
          style={toast.startsWith("Send failed") || toast.startsWith("Not saved") || toast.startsWith("Regenerate failed") ? { borderColor: "var(--danger)", color: "var(--danger)" } : {}}
        >
          <span>{toast}</span>
          <button className="icon-button" type="button" onClick={() => setToast(null)}><X size={13} /></button>
        </div>
      )}
    </div>
  );
}
