import {
  Check,
  CheckCircle,
  Copy,
  Download,
  FileUp,
  Film,
  Image,
  Maximize2,
  Pencil,
  Pin,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
} from "lucide-react";
import { useState } from "react";
import { MessageRenderer } from "../MessageRenderer";
import { backend } from "../lib/backend";
import { initial } from "../lib/utils";
import type { ChatMessage, ChatRecord, MediaAsset, ProfileRecord, CharacterRecord } from "../types";
import { CinemaVideoPlayer, WaveformAudioPlayer } from "./MediaPlayers";

export function MessageAttachmentPreview({
  asset,
  onPreview,
}: {
  asset: MediaAsset;
  onPreview?: (asset: MediaAsset) => void;
}) {
  const [copied, setCopied] = useState(false);
  const src = backend.toAssetUrl(asset.thumbnailPath ?? asset.path);
  const fullSrc = backend.toAssetUrl(asset.path);
  const status = asset.status ?? "ready";
  const isPending = asset.path.startsWith("pending://") || status === "pending";
  const isFailed = status === "failed";
  const label =
    asset.sourceLabel ??
    (asset.kind === "image"
      ? "Generated image"
      : asset.kind === "video"
        ? "Generated video"
        : asset.kind === "audio"
          ? "Generated audio"
          : "Attachment");
  const prompt = asset.prompt ?? asset.contentPreview ?? "";

  function handleCopyPrompt() {
    if (!prompt) return;
    navigator.clipboard.writeText(prompt).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  }

  // Dedicated editorial Image Card
  if (asset.kind === "image" && src && !isPending && !isFailed) {
    return (
      <figure className="media-showcase image">
        <div className="media-showcase-visual">
          <button
            type="button"
            className="media-showcase-img-btn"
            aria-label={`Expand ${label}`}
            onClick={() => onPreview?.(asset)}
          >
            <img src={src} alt={label} loading="lazy" />
          </button>
          <div className="media-showcase-overlay">
            <button
              type="button"
              className="media-overlay-btn"
              title="Open full preview"
              onClick={() => onPreview?.(asset)}
            >
              <Maximize2 size={13} />
            </button>
            {fullSrc && (
              <a className="media-overlay-btn" href={fullSrc} download={label} title="Download image">
                <Download size={13} />
              </a>
            )}
          </div>
          {asset.modelUsed && <span className="media-showcase-badge">{asset.modelUsed}</span>}
        </div>
        <figcaption className="media-showcase-footer">
          <div className="media-showcase-title-row">
            <strong>{label}</strong>
            <div className="media-showcase-actions">
              {prompt && (
                <button type="button" className="msg-action-btn" onClick={handleCopyPrompt}>
                  {copied ? <Check size={11} /> : <Copy size={11} />}
                  <span>{copied ? "Copied" : "Prompt"}</span>
                </button>
              )}
              {fullSrc && (
                <a className="msg-action-btn" href={fullSrc} download={label}>
                  <Download size={11} />
                  <span>Save</span>
                </a>
              )}
            </div>
          </div>
          {prompt && <p className="media-showcase-prompt">{prompt}</p>}
        </figcaption>
      </figure>
    );
  }

  // Dedicated Cinema Video Card
  if (asset.kind === "video" && fullSrc && !isPending && !isFailed) {
    return (
      <figure className="media-showcase video">
        <div className="media-showcase-visual">
          <CinemaVideoPlayer
            src={fullSrc}
            poster={asset.thumbnailPath ? backend.toAssetUrl(asset.thumbnailPath) : undefined}
            label={label}
            onExpand={() => onPreview?.(asset)}
          />
          {asset.modelUsed && <span className="media-showcase-badge">{asset.modelUsed}</span>}
        </div>
        <figcaption className="media-showcase-footer">
          <div className="media-showcase-title-row">
            <strong>{label}</strong>
            <div className="media-showcase-actions">
              {prompt && (
                <button type="button" className="msg-action-btn" onClick={handleCopyPrompt}>
                  {copied ? <Check size={11} /> : <Copy size={11} />}
                  <span>{copied ? "Copied" : "Prompt"}</span>
                </button>
              )}
              <a className="msg-action-btn" href={fullSrc} download={label}>
                <Download size={11} />
                <span>Save</span>
              </a>
            </div>
          </div>
          {prompt && <p className="media-showcase-prompt">{prompt}</p>}
        </figcaption>
      </figure>
    );
  }

  // Dedicated Waveform Audio Card
  if (asset.kind === "audio" && fullSrc && !isPending && !isFailed) {
    return (
      <div className="media-showcase audio">
        <div className="media-audio-head">
          <div className="media-audio-title">
            <span className="media-audio-pill"><Volume2 size={12} /> Audio</span>
            <strong>{label}</strong>
          </div>
          {asset.modelUsed && <span className="msg-model-badge">{asset.modelUsed}</span>}
        </div>
        <WaveformAudioPlayer src={fullSrc} seed={asset.id + label} label={label} />
        <div className="media-showcase-footer">
          {prompt && <p className="media-showcase-prompt">{prompt}</p>}
          <div className="media-showcase-actions">
            {prompt && (
              <button type="button" className="msg-action-btn" onClick={handleCopyPrompt}>
                {copied ? <Check size={11} /> : <Copy size={11} />}
                <span>{copied ? "Copied" : "Script"}</span>
              </button>
            )}
            <a className="msg-action-btn" href={fullSrc} download={label}>
              <Download size={11} />
              <span>Save</span>
            </a>
          </div>
        </div>
      </div>
    );
  }

  // Rich pending/failed/file attachment card
  if (isPending) {
    return (
      <div className={`media-showcase pending ${asset.kind}`}>
        <div className="media-pending-stage">
          <div className="media-pending-shimmer" aria-hidden="true" />
          <div className="media-pending-content">
            <span className="media-pending-icon">
              {asset.kind === "video" ? <Film size={18} /> : asset.kind === "audio" ? <Volume2 size={18} /> : <Sparkles size={18} />}
            </span>
            <strong>Generating {asset.kind}…</strong>
            {asset.modelUsed && <span className="msg-model-badge">{asset.modelUsed}</span>}
          </div>
          {asset.kind === "audio" && (
            <div className="media-pending-wave" aria-hidden="true">
              {Array.from({ length: 18 }, (_, i) => (
                <span key={i} style={{ animationDelay: `${i * 75}ms` }} />
              ))}
            </div>
          )}
        </div>
        {prompt && <p className="media-showcase-prompt media-pending-prompt">{prompt}</p>}
      </div>
    );
  }

  return (
    <div className={`message-attachment ${asset.kind}${isFailed ? " failed" : ""}`}>
      <div className="message-attachment-preview">
        {asset.kind === "file" && asset.contentPreview ? (
          <pre>{asset.contentPreview.replace(/^Extracted text from .*?:\n/, "").slice(0, 320)}</pre>
        ) : (
          <div className="generation-placeholder">
            {asset.kind === "video" ? <Film size={24} /> : asset.kind === "audio" ? <Volume2 size={24} /> : asset.kind === "image" ? <Image size={24} /> : <FileUp size={24} />}
          </div>
        )}
      </div>
      <div className="message-attachment-meta">
        <strong>{label}</strong>
        <span>
          {isFailed ? "Failed" : "Ready"}
          {asset.modelUsed ? ` · ${asset.modelUsed}` : ""}
        </span>
        {prompt && <small>{prompt}</small>}
      </div>
    </div>
  );
}

interface MessageItemProps {
  message: ChatMessage;
  chat: ChatRecord;
  profile?: ProfileRecord | null;
  character?: CharacterRecord | null;
  incognito: boolean;
  isGenerating: boolean;
  onApplyTools: (chatId: string, messageId: string) => void;
  onTogglePin: (chatId: string, messageId: string) => void;
  onEdit: (chatId: string, messageId: string, text: string) => void;
  onRegenerate: (chatId: string, messageId: string) => void;
  onDelete: (chatId: string, messageId: string) => void;
  onPreviewMedia?: (asset: MediaAsset) => void;
}

export function MessageItem({
  message: m,
  chat,
  profile,
  character,
  incognito,
  isGenerating,
  onApplyTools,
  onTogglePin,
  onEdit,
  onRegenerate,
  onDelete,
  onPreviewMedia,
}: MessageItemProps) {
  const [copied, setCopied] = useState(false);
  const isPending = m.id.startsWith("pending-");
  const transient = incognito && (m.id.startsWith("incognito-") || isPending);

  const userAvatar = chat.settings.userAvatar ?? profile?.avatarPath;
  const aiAvatar = chat.settings.aiAvatar ?? character?.avatarPath;
  const userName = chat.settings.userName ?? profile?.displayName ?? "You";
  const aiName = chat.settings.aiName ?? character?.name ?? "Assistant";

  function handleCopy() {
    navigator.clipboard.writeText(m.text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  }

  return (
    <article
      className={`message ${m.role}${isPending ? " pending" : ""}`}
      data-chat-ctx={chat.id}
    >
      <div className="avatar">
        {m.role === "user" ? (
          userAvatar ? <img alt="" src={backend.toAssetUrl(userAvatar)} /> : initial(userName, "U")
        ) : (
          aiAvatar ? <img alt="" src={backend.toAssetUrl(aiAvatar)} /> : initial(aiName, "A")
        )}
      </div>

      <div className="msg-body">
        <div className="msg-meta">
          <strong>{m.role === "user" ? userName : m.role === "assistant" ? aiName : m.role === "tool" ? "Tool" : "Media"}</strong>
          {m.role === "assistant" && m.modelUsed && (
            <span className="msg-model-badge">{m.modelUsed}</span>
          )}
          <time>{new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>
          {m.pinned && <span className="msg-pinned-tag">Pinned</span>}
        </div>

        <MessageRenderer text={m.text} role={m.role} />

        {m.id.startsWith("pending-assistant") && (
          <span className="thinking-dots" aria-label="Generating response"><i /><i /><i /></span>
        )}

        {m.attachments.length > 0 && (
          <div className="attachment-row">
            {m.attachments.map((a) => (
              <MessageAttachmentPreview key={a.id} asset={a} onPreview={onPreviewMedia} />
            ))}
          </div>
        )}

        {!isPending && (
          <div className="msg-actions">
            <button
              className="msg-action-btn"
              type="button"
              title="Copy message"
              onClick={handleCopy}
            >
              {copied ? <Check size={11} /> : <Copy size={11} />}
              <span>{copied ? "Copied" : "Copy"}</span>
            </button>

            {!transient && m.role === "assistant" && (
              <button
                className="msg-action-btn"
                type="button"
                disabled={isGenerating}
                title="Regenerate response"
                onClick={() => onRegenerate(chat.id, m.id)}
              >
                <RotateCcw size={11} />
                <span>Regenerate</span>
              </button>
            )}

            {!transient && m.text.includes("<tool_call>") && (
              <button
                className="msg-action-btn accent"
                type="button"
                onClick={() => onApplyTools(chat.id, m.id)}
              >
                <CheckCircle size={11} />
                <span>Apply changes</span>
              </button>
            )}

            {!transient && (
              <>
                <button
                  className="msg-action-btn"
                  type="button"
                  onClick={() => onTogglePin(chat.id, m.id)}
                >
                  <Pin size={11} />
                  <span>{m.pinned ? "Unpin" : "Pin"}</span>
                </button>
                <button
                  className="msg-action-btn"
                  type="button"
                  onClick={() => onEdit(chat.id, m.id, m.text)}
                >
                  <Pencil size={11} />
                  <span>Edit</span>
                </button>
                <button
                  className="msg-action-btn danger"
                  type="button"
                  title="Delete message"
                  onClick={() => onDelete(chat.id, m.id)}
                >
                  <Trash2 size={11} />
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
