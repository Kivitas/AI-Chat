import {
  Check,
  CheckCircle,
  Copy,
  Download,
  FileUp,
  Film,
  Image,
  Pencil,
  Pin,
  RotateCcw,
  Trash2,
  Volume2,
} from "lucide-react";
import { useState } from "react";
import { MessageRenderer } from "../MessageRenderer";
import { backend } from "../lib/backend";
import { initial } from "../lib/utils";
import type { ChatMessage, ChatRecord, MediaAsset, ProfileRecord, CharacterRecord } from "../types";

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
      ? "Image"
      : asset.kind === "video"
        ? "Video"
        : asset.kind === "audio"
          ? "Audio"
          : "File");
  const prompt = asset.prompt ?? asset.contentPreview ?? "";

  function handleCopyPrompt() {
    if (!prompt) return;
    navigator.clipboard.writeText(prompt).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  }

  return (
    <div className={`message-attachment ${asset.kind} ${isPending ? "pending" : ""}${isFailed ? " failed" : ""}`}>
      <div className="message-attachment-preview">
        {asset.kind === "image" && src && !isPending && !isFailed ? (
          <button
            type="button"
            className="attachment-image-btn"
            title="Expand preview"
            onClick={() => onPreview?.(asset)}
          >
            <img src={src} alt={label} />
          </button>
        ) : asset.kind === "video" && fullSrc && !isPending && !isFailed ? (
          <video src={fullSrc} controls preload="metadata" />
        ) : asset.kind === "audio" && fullSrc && !isPending && !isFailed ? (
          <div className="attachment-audio-wrap">
            <Volume2 size={18} />
            <audio src={fullSrc} controls preload="metadata" />
          </div>
        ) : asset.kind === "file" && asset.contentPreview ? (
          <pre>{asset.contentPreview.replace(/^Extracted text from .*?:\n/, "").slice(0, 320)}</pre>
        ) : (
          <div className="generation-placeholder">
            {asset.kind === "video" ? (
              <Film size={24} />
            ) : asset.kind === "audio" ? (
              <Volume2 size={24} />
            ) : asset.kind === "image" ? (
              <Image size={24} />
            ) : (
              <FileUp size={24} />
            )}
            {isPending && <span className="generation-spinner" aria-hidden="true" />}
          </div>
        )}
      </div>
      <div className="message-attachment-meta">
        <strong>{label}</strong>
        <span>
          {isPending ? "Generating" : isFailed ? "Failed" : "Ready"}
          {asset.modelUsed ? ` · ${asset.modelUsed}` : ""}
        </span>
        {prompt && <small>{prompt}</small>}
        {!isPending && !isFailed && (prompt || fullSrc) && (
          <div className="attachment-actions">
            {prompt && (
              <button type="button" className="msg-action-btn" onClick={handleCopyPrompt}>
                {copied ? <Check size={10} /> : <Copy size={10} />}
                <span>{copied ? "Copied" : "Prompt"}</span>
              </button>
            )}
            {fullSrc && (
              <a className="msg-action-btn" href={fullSrc} download={label}>
                <Download size={10} />
                <span>Download</span>
              </a>
            )}
          </div>
        )}
        {isPending && <div className="generation-bar" aria-hidden="true"><i /></div>}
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
