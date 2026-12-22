import {
  Film,
  FolderInput,
  FolderOpen,
  Image,
  Paperclip,
  Send,
  Sparkles,
  Square,
  Volume2,
  X,
} from "lucide-react";
import type { ChangeEvent, KeyboardEvent } from "react";
import type { MediaAsset, ModelRecord, ProviderStatus } from "../types";
import { ModelPicker } from "./ModelPicker";

interface GenerationStats {
  chatId: string;
  elapsedMs: number;
  outputTokens: number;
  tps: number;
}

interface ComposerProps {
  text: string;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  chatId: string;
  isGenerating: boolean;
  incognito: boolean;
  busy: boolean;
  hasModels: boolean;
  modelId: string;
  models: ModelRecord[];
  providers: ProviderStatus[];
  modelsDir: string;
  activeProviderUnavailable: boolean;
  hasWorkspace: boolean;
  showWorkspacePanel: boolean;
  showGen: boolean;
  genPrompt: string;
  canGenerateImage: boolean;
  canGenerateVideo: boolean;
  canGenerateAudio: boolean;
  inputTokens: number;
  showPerformance: boolean;
  lastStats: GenerationStats | null;
  onTextChange: (value: string) => void;
  onKeyDown: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  onSend: () => void;
  onStop: () => void;
  onSelectModel: (modelId: string) => void;
  onManageProviders: () => void;
  onAttach: (e: ChangeEvent<HTMLInputElement>, kind: MediaAsset["kind"]) => void;
  onAttachFolder: () => void;
  onToggleWorkspacePanel: () => void;
  onToggleGen: () => void;
  onGenPromptChange: (value: string) => void;
  onGenerateMedia: (kind: "image" | "video" | "audio") => void;
}

export function Composer({
  text,
  textareaRef,
  chatId,
  isGenerating,
  incognito,
  busy,
  hasModels,
  modelId,
  models,
  providers,
  modelsDir,
  activeProviderUnavailable,
  hasWorkspace,
  showWorkspacePanel,
  showGen,
  genPrompt,
  canGenerateImage,
  canGenerateVideo,
  canGenerateAudio,
  inputTokens,
  showPerformance,
  lastStats,
  onTextChange,
  onKeyDown,
  onSend,
  onStop,
  onSelectModel,
  onManageProviders,
  onAttach,
  onAttachFolder,
  onToggleWorkspacePanel,
  onToggleGen,
  onGenPromptChange,
  onGenerateMedia,
}: ComposerProps) {
  return (
    <div className="composer">
      {!hasModels && (
        <div className="composer-notice">
          No model active — place a <code>.gguf</code> in <code>{modelsDir}</code> or{" "}
          <button type="button" className="inline-link-btn" onClick={onManageProviders}>
            configure an API provider
          </button>.
        </div>
      )}
      {hasModels && !modelId && (
        <div className="composer-notice">Select a model below to start generating responses.</div>
      )}
      {activeProviderUnavailable && (
        <div className="composer-notice">
          The selected provider model is unavailable.{" "}
          <button type="button" className="inline-link-btn" onClick={onManageProviders}>
            Open Providers
          </button>{" "}
          to re-enable it or pick another model.
        </div>
      )}

      {showGen && (
        <div className="gen-row">
          <input
            autoFocus
            placeholder="Describe an image, video, or speech text to generate…"
            value={genPrompt}
            onChange={(e) => onGenPromptChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && genPrompt.trim() && canGenerateImage && !busy) {
                e.preventDefault();
                onGenerateMedia("image");
              }
            }}
          />
          <button
            className="secondary-button compact"
            type="button"
            title={canGenerateImage ? "Generate image" : "Add an image runtime/model or enable OpenAI/Gemini key"}
            disabled={!genPrompt.trim() || busy || !canGenerateImage}
            onClick={() => onGenerateMedia("image")}
          >
            <Image size={13} /> Image
          </button>
          <button
            className="secondary-button compact"
            type="button"
            title={canGenerateVideo ? "Generate video" : "Add a video runtime/model or enable OpenAI key"}
            disabled={!genPrompt.trim() || busy || !canGenerateVideo}
            onClick={() => onGenerateMedia("video")}
          >
            <Film size={13} /> Video
          </button>
          <button
            className="secondary-button compact"
            type="button"
            title={canGenerateAudio ? "Generate speech audio (TTS)" : "Add an audio runtime/model or enable OpenAI key"}
            disabled={!genPrompt.trim() || busy || !canGenerateAudio}
            onClick={() => onGenerateMedia("audio")}
          >
            <Volume2 size={13} /> Audio
          </button>
          <button className="icon-button compact" type="button" aria-label="Close media bar" onClick={onToggleGen}>
            <X size={13} />
          </button>
        </div>
      )}

      <div className={`composer-shell${isGenerating ? " generating" : ""}`}>
        <div className="composer-input-row">
          <textarea
            ref={textareaRef}
            id="chat-composer-input"
            rows={1}
            placeholder={
              isGenerating
                ? "Generating response… press Stop to cancel"
                : "Ask anything… (Enter to send, Shift+Enter for newline)"
            }
            value={text}
            disabled={isGenerating}
            onChange={(e) => onTextChange(e.target.value)}
            onKeyDown={onKeyDown}
          />
          {isGenerating ? (
            <button
              id="stop-generation-btn"
              className="send-button stop"
              type="button"
              title="Stop generation"
              aria-label="Stop generation"
              onClick={onStop}
            >
              <Square size={14} fill="currentColor" />
            </button>
          ) : (
            <button
              id="send-message-btn"
              className="send-button"
              type="button"
              title="Send message"
              aria-label="Send message"
              disabled={!text.trim()}
              onClick={onSend}
            >
              <Send size={15} />
            </button>
          )}
        </div>

        <div className="composer-toolbar">
          <div className="composer-toolbar-left">
            <div className={`composer-attach-group${isGenerating || incognito ? " disabled" : ""}`}>
              <label className="toolbar-btn" title="Attach image">
                <Image size={14} />
                <input hidden type="file" accept="image/*" onChange={(e) => onAttach(e, "image")} />
              </label>
              <label className="toolbar-btn" title="Attach video">
                <Film size={14} />
                <input hidden type="file" accept="video/*" onChange={(e) => onAttach(e, "video")} />
              </label>
              <label className="toolbar-btn" title="Attach file or PDF">
                <Paperclip size={14} />
                <input hidden type="file" onChange={(e) => onAttach(e, "file")} />
              </label>
              <button className="toolbar-btn" type="button" title="Attach workspace folder" onClick={onAttachFolder}>
                <FolderInput size={14} />
              </button>
              {hasWorkspace && (
                <button
                  className={`toolbar-btn${showWorkspacePanel ? " active" : ""}`}
                  type="button"
                  title="Toggle workspace files"
                  onClick={onToggleWorkspacePanel}
                >
                  <FolderOpen size={14} />
                </button>
              )}
              <button
                className={`toolbar-btn${showGen ? " active" : ""}`}
                type="button"
                title="Generate image or video"
                disabled={incognito}
                onClick={onToggleGen}
              >
                <Sparkles size={14} />
              </button>
            </div>

            <span className="composer-divider" aria-hidden="true" />

            <ModelPicker
              models={models}
              providers={providers}
              selectedModelId={modelId}
              placement="top"
              disabled={isGenerating}
              onSelect={onSelectModel}
              onManageProviders={onManageProviders}
            />
          </div>

          <div className="composer-toolbar-right">
            <span className="toolbar-meta">~{inputTokens} tok</span>
            {showPerformance && lastStats?.chatId === chatId && !isGenerating && (
              <span className="toolbar-badge">
                {lastStats.outputTokens} tok · {lastStats.tps.toFixed(1)} tok/s · {(lastStats.elapsedMs / 1000).toFixed(1)}s
              </span>
            )}
            {incognito && <span className="toolbar-badge subtle">Incognito</span>}
          </div>
        </div>
      </div>
    </div>
  );
}
