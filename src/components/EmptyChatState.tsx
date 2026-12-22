import { ArrowUpRight, Cpu, KeyRound, ShieldOff, Sparkles } from "lucide-react";
import type { ModelRecord } from "../types";
import { STARTER_PROMPTS } from "../lib/constants";
import { shortModelLabel } from "../lib/utils";

interface EmptyChatStateProps {
  activeModel: ModelRecord | null;
  hasModels: boolean;
  activeProviderUnavailable: boolean;
  incognito: boolean;
  busy: boolean;
  onPickPrompt: (prompt: string) => void;
  onOpenProviders: () => void;
}

export function EmptyChatState({
  activeModel,
  hasModels,
  activeProviderUnavailable,
  incognito,
  busy,
  onPickPrompt,
  onOpenProviders,
}: EmptyChatStateProps) {
  return (
    <div className="empty-state modern">
      <div className="empty-hero-mark" aria-hidden="true">
        <Sparkles size={22} />
      </div>
      <h1>What can I help you build or explore?</h1>
      <p className="empty-subtitle">
        {!hasModels
          ? "Add a local .gguf model or connect an API provider (OpenAI, Claude, Gemini, OpenRouter, Ollama, LM Studio) to start chatting."
          : activeProviderUnavailable
            ? "The selected provider is currently disabled or missing its API key."
            : incognito
              ? "Incognito session active — replies won't be saved to disk."
              : "Switch models anytime from the top bar or composer. Markdown, LaTeX, code blocks, and reasoning traces render live."}
      </p>

      <div className="empty-status-row">
        {activeModel ? (
          <span className="empty-model-pill">
            {activeModel.providerId ? <Sparkles size={12} /> : <Cpu size={12} />}
            <span>{shortModelLabel(activeModel)}</span>
          </span>
        ) : (
          <button type="button" className="empty-cta-pill" onClick={onOpenProviders}>
            <KeyRound size={12} />
            <span>Configure API Providers</span>
          </button>
        )}
        {incognito && (
          <span className="empty-model-pill subtle">
            <ShieldOff size={12} />
            <span>Not persisted</span>
          </span>
        )}
      </div>

      <div className="prompt-suggestions modern">
        {STARTER_PROMPTS.map((item) => (
          <button
            key={item.title}
            type="button"
            className="starter-card"
            disabled={busy}
            onClick={() => onPickPrompt(item.prompt)}
          >
            <div className="starter-card-head">
              <strong>{item.title}</strong>
              <ArrowUpRight size={13} />
            </div>
            <span>{item.prompt}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
