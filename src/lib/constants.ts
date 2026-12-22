import type { ProviderId, ViewId } from "../types";

export const VIEW_LABELS: Record<ViewId, string> = {
  chat: "Chat",
  code: "Code",
  studio: "Studio",
  providers: "Providers",
  models: "Models",
  gallery: "Gallery",
  settings: "Settings",
  backups: "Backups",
  diagnostics: "Diagnostics",
};

export const TTS_VOICES = [
  { id: "alloy", label: "Alloy", desc: "Balanced & versatile" },
  { id: "ash", label: "Ash", desc: "Warm & grounded" },
  { id: "ballad", label: "Ballad", desc: "Expressive & smooth" },
  { id: "coral", label: "Coral", desc: "Bright & clear" },
  { id: "echo", label: "Echo", desc: "Calm & resonant" },
  { id: "fable", label: "Fable", desc: "Narrative & lively" },
  { id: "nova", label: "Nova", desc: "Crisp & energetic" },
  { id: "onyx", label: "Onyx", desc: "Deep & steady" },
  { id: "sage", label: "Sage", desc: "Measured & thoughtful" },
  { id: "shimmer", label: "Shimmer", desc: "Soft & friendly" },
] as const;

export const IMAGE_SIZES = ["1024x1024", "1536x1024", "1024x1536", "1792x1024", "1024x1792"] as const;
export const IMAGE_QUALITIES = ["low", "medium", "high", "auto"] as const;
export const IMAGE_FORMATS = ["png", "jpeg", "webp"] as const;

export const VIDEO_SIZES = ["1280x720", "720x1280", "1920x1080"] as const;
export const VIDEO_DURATIONS = [4, 6, 8, 12] as const;
export const AUDIO_FORMATS = ["mp3", "wav", "opus", "flac", "aac"] as const;
export const AUDIO_MODELS = ["gpt-4o-mini-tts", "tts-1", "tts-1-hd"] as const;

export const CODE_SLASH_PRESETS = [
  { id: "fix", label: "/fix", prompt: "Inspect the active file and terminal error output, then apply the minimal surgical patch_file fix." },
  { id: "explain", label: "/explain", prompt: "Explain how this file works, its key invariants, and any subtle edge cases." },
  { id: "test", label: "/test", prompt: "Write thorough unit tests covering the core logic and edge cases for this file." },
  { id: "refactor", label: "/refactor", prompt: "Refactor this file for clarity and maintainability without changing behavior. Use patch_file." },
  { id: "review", label: "/review", prompt: "Review this file for bugs, security risks, race conditions, and performance issues." },
] as const;

export const MAX_ATTACHMENT_BYTES = 128 * 1024 * 1024;
export const HISTORY_MAX = 30;

export const STARTER_PROMPTS = [
  {
    title: "Debug & refactor code",
    prompt: "Explain and improve this code with edge cases and a runnable example.",
  },
  {
    title: "Derive with LaTeX",
    prompt: "Derive the kinematic equations step by step using LaTeX and box the final results.",
  },
  {
    title: "Design architecture",
    prompt: "Compare two architectural approaches with clear tradeoffs, failure modes, and a recommendation.",
  },
  {
    title: "Solve a problem",
    prompt: "Solve a physics problem with assumptions, units, dimensional checks, and a concise summary.",
  },
];

export const INSTRUCTION_PRESETS = [
  {
    label: "Math tutor",
    value:
      "Act as a careful math tutor. Define every symbol, show derivations step by step, use LaTeX for equations ($$...$$ for display, $...$ for inline), and end with a \\boxed{} final result.",
  },
  {
    label: "Physics tutor",
    value:
      "Act as a physics tutor. State assumptions, track units, derive equations step by step with LaTeX, check dimensions, and box the final answer.",
  },
  {
    label: "Code reviewer",
    value:
      "Act as a senior software engineer. Use fenced code blocks with language tags, explain edge cases, include runnable examples, and call out tradeoffs.",
  },
  {
    label: "Concise",
    value:
      "Answer directly, keep sections short, use Markdown only where it improves readability.",
  },
];

export type ProviderKeyField =
  | "openaiKey"
  | "openrouterKey"
  | "geminiKey"
  | "claudeKey"
  | "mistralKey"
  | "groqKey"
  | "deepseekKey"
  | "xaiKey"
  | "ollamaKey"
  | "lmstudioKey"
  | "customKey";

export const PROVIDER_KEY_FIELDS: Record<ProviderId, ProviderKeyField> = {
  openai: "openaiKey",
  openrouter: "openrouterKey",
  gemini: "geminiKey",
  claude: "claudeKey",
  mistral: "mistralKey",
  groq: "groqKey",
  deepseek: "deepseekKey",
  xai: "xaiKey",
  ollama: "ollamaKey",
  lmstudio: "lmstudioKey",
  custom: "customKey",
};

export const PROVIDER_SHORT_LABELS: Record<ProviderId, string> = {
  openai: "OpenAI",
  openrouter: "OpenRouter",
  gemini: "Gemini",
  claude: "Claude",
  mistral: "Mistral",
  groq: "Groq",
  deepseek: "DeepSeek",
  xai: "xAI",
  ollama: "Ollama",
  lmstudio: "LM Studio",
  custom: "Custom API",
};

export const EMPTY_PROVIDER_DRAFT: Record<ProviderKeyField, string> = {
  openaiKey: "",
  openrouterKey: "",
  geminiKey: "",
  claudeKey: "",
  mistralKey: "",
  groqKey: "",
  deepseekKey: "",
  xaiKey: "",
  ollamaKey: "",
  lmstudioKey: "",
  customKey: "",
};

export const CLEAN_PROVIDER_TOUCHED: Record<ProviderKeyField, boolean> = {
  openaiKey: false,
  openrouterKey: false,
  geminiKey: false,
  claudeKey: false,
  mistralKey: false,
  groqKey: false,
  deepseekKey: false,
  xaiKey: false,
  ollamaKey: false,
  lmstudioKey: false,
  customKey: false,
};

export const HIDDEN_PROVIDER_KEYS: Record<ProviderKeyField, boolean> = {
  openaiKey: false,
  openrouterKey: false,
  geminiKey: false,
  claudeKey: false,
  mistralKey: false,
  groqKey: false,
  deepseekKey: false,
  xaiKey: false,
  ollamaKey: false,
  lmstudioKey: false,
  customKey: false,
};
