import type { ProviderId, ViewId } from "../types";

export const VIEW_LABELS: Record<ViewId, string> = {
  chat: "Chat",
  providers: "Providers",
  models: "Models",
  gallery: "Gallery",
  settings: "Settings",
  backups: "Backups",
  diagnostics: "Diagnostics",
};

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
