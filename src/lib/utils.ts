import type { AppSnapshot, ChatRecord, ChatSettingsUpdatePayload, ModelRecord } from "../types";

export function errMsg(e: unknown, fb = "Something went wrong"): string {
  return e instanceof Error ? e.message : typeof e === "string" ? e : fb;
}

export function fmtBytes(b: number): string {
  if (!b) return "0 B";
  const u = ["B", "KB", "MB", "GB"];
  const i = Math.min(Math.floor(Math.log(b) / Math.log(1024)), 3);
  return `${(b / 1024 ** i).toFixed(i ? 1 : 0)} ${u[i]}`;
}

export async function toB64(f: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onerror = () => reject(new Error("Failed to read file"));
    r.onload = () => {
      const v = typeof r.result === "string" ? r.result : "";
      const b64 = v.split(",", 2)[1];
      if (!b64) reject(new Error("Could not encode file"));
      else resolve(b64);
    };
    r.readAsDataURL(f);
  });
}

export function initial(s?: string | null, fb = "?"): string {
  return s?.trim()[0]?.toUpperCase() ?? fb;
}

export function fmtShortDate(v: string): string {
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString([], { month: "short", day: "numeric" });
}

export function chatPreview(c: ChatRecord): string {
  const last = c.messages[c.messages.length - 1];
  if (!last) return "Empty chat";
  return last.text.replace(/<think>[\s\S]*?<\/think>/gi, "").replace(/\s+/g, " ").trim().slice(0, 72) || "Attachment";
}

export function estimateTokens(s: string): number {
  return Math.max(0, Math.ceil(s.trim().length / 4));
}

export function nextTitle(chats: AppSnapshot["chats"]): string {
  const nums = new Set(
    chats.map((c) => c.title.match(/^Chat\s+(\d+)$/i)?.[1]).filter(Boolean).map(Number),
  );
  let n = 1;
  while (nums.has(n)) n++;
  return `Chat ${n}`;
}

export function defaultNewForm(title: string, modelId = "") {
  return {
    title,
    modelId,
    userName: "You",
    aiName: "AI Companion",
    instructions:
      "Use clean Markdown, show derivations step by step with LaTeX, and use fenced code blocks with language labels.",
  };
}

export function settingsPayload(
  chat: ChatRecord,
  patch: Partial<ChatSettingsUpdatePayload> = {},
): ChatSettingsUpdatePayload {
  return {
    chatId: chat.id,
    modelId: patch.modelId !== undefined ? patch.modelId : (chat.settings.modelId ?? null),
    imageModelId: patch.imageModelId !== undefined ? patch.imageModelId : (chat.settings.imageModelId ?? null),
    videoModelId: patch.videoModelId !== undefined ? patch.videoModelId : (chat.settings.videoModelId ?? null),
    profileOverrideId: patch.profileOverrideId !== undefined ? patch.profileOverrideId : (chat.settings.profileOverrideId ?? null),
    userName: patch.userName !== undefined ? patch.userName : (chat.settings.userName ?? null),
    aiName: patch.aiName !== undefined ? patch.aiName : (chat.settings.aiName ?? null),
    aiInstructions: patch.aiInstructions !== undefined ? patch.aiInstructions : (chat.settings.aiInstructions ?? null),
    userAvatarBase64: patch.userAvatarBase64 ?? null,
    aiAvatarBase64: patch.aiAvatarBase64 ?? null,
    userAvatarPath: patch.userAvatarPath !== undefined ? patch.userAvatarPath : (chat.settings.userAvatar ?? null),
    aiAvatarPath: patch.aiAvatarPath !== undefined ? patch.aiAvatarPath : (chat.settings.aiAvatar ?? null),
  };
}

export function clampMenu(v: number, size: number, vp: number): number {
  return Math.max(10, Math.min(v, Math.max(10, vp - size - 10)));
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function pickPreferredChatModel(models: ModelRecord[]): ModelRecord | null {
  const local = [...models]
    .filter((m) => m.available && !m.missing && !m.id.startsWith("provider:"))
    .sort((left, right) => left.sizeBytes - right.sizeBytes || left.name.localeCompare(right.name))[0];
  if (local) return local;
  const providerFav = models.find((m) => m.id.startsWith("provider:") && m.available && !m.missing && m.favorite);
  if (providerFav) return providerFav;
  const provider = models.find((m) => m.id.startsWith("provider:") && m.available && !m.missing);
  if (provider) return provider;
  return models[0] ?? null;
}

export function resolveModelById(models: ModelRecord[], modelId: string): ModelRecord | null {
  if (!modelId) return null;
  const exact = models.find((m) => m.id === modelId);
  if (exact) return exact;
  if (modelId.startsWith("provider:") && modelId.split(":").length === 2) {
    const pid = modelId.slice("provider:".length);
    return (
      models.find((m) => m.providerId === pid && m.favorite) ??
      models.find((m) => m.providerId === pid) ??
      null
    );
  }
  return null;
}

export function shortModelLabel(model: ModelRecord): string {
  if (model.modelName) return model.modelName;
  return model.name.replace(/\.gguf$/i, "");
}

export function groupChatsByDate(chats: ChatRecord[]): Array<{ label: string; items: ChatRecord[] }> {
  const favorites = chats.filter((c) => c.favorite);
  const rest = chats.filter((c) => !c.favorite);

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dayMs = 86_400_000;

  const today: ChatRecord[] = [];
  const yesterday: ChatRecord[] = [];
  const week: ChatRecord[] = [];
  const older: ChatRecord[] = [];

  for (const chat of rest) {
    const ts = new Date(chat.updatedAt).getTime();
    if (Number.isNaN(ts) || ts < startOfToday - 6 * dayMs) {
      older.push(chat);
    } else if (ts >= startOfToday) {
      today.push(chat);
    } else if (ts >= startOfToday - dayMs) {
      yesterday.push(chat);
    } else {
      week.push(chat);
    }
  }

  const groups: Array<{ label: string; items: ChatRecord[] }> = [];
  if (favorites.length) groups.push({ label: "Pinned", items: favorites });
  if (today.length) groups.push({ label: "Today", items: today });
  if (yesterday.length) groups.push({ label: "Yesterday", items: yesterday });
  if (week.length) groups.push({ label: "Previous 7 days", items: week });
  if (older.length) groups.push({ label: "Older", items: older });
  return groups;
}
