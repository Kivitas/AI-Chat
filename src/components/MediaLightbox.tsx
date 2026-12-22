import { Check, Copy, Download, X } from "lucide-react";
import { useEffect, useState } from "react";
import { backend } from "../lib/backend";
import type { MediaAsset } from "../types";
import { CinemaVideoPlayer, WaveformAudioPlayer } from "./MediaPlayers";

interface MediaLightboxProps {
  asset: MediaAsset | null;
  onClose: () => void;
}

export function MediaLightbox({ asset, onClose }: MediaLightboxProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!asset) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [asset, onClose]);

  if (!asset) return null;
  const src = backend.toAssetUrl(asset.path);
  const label = asset.sourceLabel ?? (asset.kind === "image" ? "Generated image" : asset.kind === "video" ? "Generated video" : "Generated audio");
  const prompt = asset.prompt ?? asset.contentPreview ?? "";

  function copyPrompt() {
    if (!prompt) return;
    navigator.clipboard.writeText(prompt).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  }

  return (
    <div
      className="modal-backdrop media-lightbox-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onClick={onClose}
    >
      <div className="media-lightbox" onClick={(e) => e.stopPropagation()}>
        <div className="media-lightbox-head">
          <div>
            <strong>{label}</strong>
            {asset.modelUsed && <span className="msg-model-badge">{asset.modelUsed}</span>}
          </div>
          <div className="media-lightbox-actions">
            {prompt && (
              <button className="secondary-button compact" type="button" onClick={copyPrompt}>
                {copied ? <Check size={13} /> : <Copy size={13} />}
                <span>{copied ? "Copied" : "Copy prompt"}</span>
              </button>
            )}
            {src && (
              <a className="secondary-button compact" href={src} download={label}>
                <Download size={13} />
                <span>Download</span>
              </a>
            )}
            <button className="icon-button compact" type="button" aria-label="Close preview" onClick={onClose}>
              <X size={15} />
            </button>
          </div>
        </div>
        <div className="media-lightbox-stage">
          {asset.kind === "image" && src ? (
            <img src={src} alt={label} />
          ) : asset.kind === "video" && src ? (
            <CinemaVideoPlayer src={src} label={label} />
          ) : asset.kind === "audio" && src ? (
            <div className="media-lightbox-audio">
              <WaveformAudioPlayer src={src} seed={asset.id + label} label={label} />
            </div>
          ) : null}
        </div>
        {prompt && <p className="media-lightbox-prompt">{prompt}</p>}
      </div>
    </div>
  );
}
