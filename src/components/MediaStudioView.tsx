import {
  Check,
  Copy,
  Download,
  FileText,
  Film,
  Grid3x3,
  Image as ImageIcon,
  Maximize2,
  Search,
  Sparkles,
  Trash2,
  Volume2,
} from "lucide-react";
import { useMemo, useState } from "react";
import { backend } from "../lib/backend";
import {
  AUDIO_FORMATS,
  AUDIO_MODELS,
  IMAGE_FORMATS,
  IMAGE_QUALITIES,
  IMAGE_SIZES,
  TTS_VOICES,
  VIDEO_DURATIONS,
  VIDEO_SIZES,
} from "../lib/constants";
import type {
  AppSnapshot,
  MediaAsset,
  MediaGenerationOptions,
  MediaType,
  ProviderStatus,
} from "../types";
import { CinemaVideoPlayer, WaveformAudioPlayer } from "./MediaPlayers";

export type StudioTab = "image" | "video" | "audio" | "gallery";

interface GalleryEntry {
  asset: MediaAsset;
  chatId: string;
  chatTitle: string;
  messageId: string;
  createdAt: string;
}

interface MediaStudioViewProps {
  snap: AppSnapshot;
  initialTab?: StudioTab;
  busy: boolean;
  canGenerateImage: boolean;
  canGenerateVideo: boolean;
  canGenerateAudio: boolean;
  onGenerate: (
    kind: "image" | "video" | "audio",
    prompt: string,
    options: MediaGenerationOptions,
  ) => Promise<void>;
  onDeleteAsset: (chatId: string, messageId: string, assetId: string) => Promise<void>;
  onOpenLightbox: (asset: MediaAsset) => void;
  onOpenProviders: () => void;
}

export function MediaStudioView({
  snap,
  initialTab = "image",
  busy,
  canGenerateImage,
  canGenerateVideo,
  canGenerateAudio,
  onGenerate,
  onDeleteAsset,
  onOpenLightbox,
  onOpenProviders,
}: MediaStudioViewProps) {
  const [tab, setTab] = useState<StudioTab>(initialTab);
  const [prompt, setPrompt] = useState("");
  const [providerId, setProviderId] = useState<string>("");
  const [modelOverride, setModelOverride] = useState("");

  // Image options
  const [imageSize, setImageSize] = useState<string>(IMAGE_SIZES[0]);
  const [imageQuality, setImageQuality] = useState<string>("high");
  const [imageFormat, setImageFormat] = useState<string>("png");

  // Video options
  const [videoSize, setVideoSize] = useState<string>(VIDEO_SIZES[0]);
  const [videoDuration, setVideoDuration] = useState<number>(8);

  // Audio options
  const [audioModel, setAudioModel] = useState<string>(AUDIO_MODELS[0]);
  const [audioVoice, setAudioVoice] = useState<string>("nova");
  const [audioFormat, setAudioFormat] = useState<string>("mp3");
  const [audioSpeed, setAudioSpeed] = useState<number>(1.0);

  // Gallery filters
  const [filterKind, setFilterKind] = useState<"all" | MediaType>("all");
  const [galleryQuery, setGalleryQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const allEntries = useMemo<GalleryEntry[]>(() => {
    const items: GalleryEntry[] = [];
    for (const chat of snap.chats) {
      for (const msg of chat.messages) {
        for (const asset of msg.attachments) {
          if (asset.path.startsWith("pending://")) continue;
          items.push({
            asset,
            chatId: chat.id,
            chatTitle: chat.title,
            messageId: msg.id,
            createdAt: msg.createdAt,
          });
        }
      }
    }
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [snap.chats]);

  const counts = useMemo(() => {
    const out = { all: allEntries.length, image: 0, video: 0, audio: 0, file: 0 };
    for (const e of allEntries) out[e.asset.kind] += 1;
    return out;
  }, [allEntries]);

  const filteredEntries = useMemo(() => {
    const q = galleryQuery.trim().toLowerCase();
    return allEntries.filter((entry) => {
      if (filterKind !== "all" && entry.asset.kind !== filterKind) return false;
      if (!q) return true;
      return (
        (entry.asset.sourceLabel ?? "").toLowerCase().includes(q) ||
        (entry.asset.prompt ?? "").toLowerCase().includes(q) ||
        (entry.asset.contentPreview ?? "").toLowerCase().includes(q) ||
        (entry.asset.modelUsed ?? "").toLowerCase().includes(q) ||
        entry.chatTitle.toLowerCase().includes(q)
      );
    });
  }, [allEntries, filterKind, galleryQuery]);

  const eligibleProviders = useMemo<ProviderStatus[]>(() => {
    if (tab === "image") return snap.providers.filter((p) => p.supportsImageGen && p.available);
    if (tab === "video") return snap.providers.filter((p) => p.supportsVideoGen && p.available);
    if (tab === "audio") return snap.providers.filter((p) => p.supportsAudioGen && p.available);
    return [];
  }, [snap.providers, tab]);

  const activeCanGenerate =
    tab === "image"
      ? canGenerateImage
      : tab === "video"
        ? canGenerateVideo
        : tab === "audio"
          ? canGenerateAudio
          : false;

  const recentForTab = useMemo(
    () => allEntries.filter((e) => e.asset.kind === tab).slice(0, 6),
    [allEntries, tab],
  );

  async function handleSubmit() {
    if (tab === "gallery" || !prompt.trim() || !activeCanGenerate || busy) return;
    const options: MediaGenerationOptions = {
      providerId: providerId || null,
      model: (tab === "audio" ? modelOverride.trim() || audioModel : modelOverride.trim()) || null,
    };
    if (tab === "image") {
      options.size = imageSize;
      options.quality = imageQuality;
      options.format = imageFormat;
    } else if (tab === "video") {
      options.size = videoSize;
      options.durationSeconds = videoDuration;
    } else if (tab === "audio") {
      options.voice = audioVoice;
      options.format = audioFormat;
      options.speed = audioSpeed;
    }
    await onGenerate(tab, prompt.trim(), options);
  }

  function handleCopyPrompt(id: string, text: string) {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1400);
  }

  return (
    <div className="panel-scroll studio-view">
      <div className="studio-header">
        <div>
          <h2>Media Studio</h2>
          <p className="muted">
            Generate images, videos, and natural speech audio with your API providers or local runtimes.
          </p>
        </div>
        <div className="studio-tabs" role="tablist" aria-label="Media Studio modes">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "image"}
            className={`studio-tab${tab === "image" ? " active" : ""}`}
            onClick={() => {
              setTab("image");
              setProviderId("");
              setModelOverride("");
            }}
          >
            <ImageIcon size={14} />
            <span>Image</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "video"}
            className={`studio-tab${tab === "video" ? " active" : ""}`}
            onClick={() => {
              setTab("video");
              setProviderId("");
              setModelOverride("");
            }}
          >
            <Film size={14} />
            <span>Video</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "audio"}
            className={`studio-tab${tab === "audio" ? " active" : ""}`}
            onClick={() => {
              setTab("audio");
              setProviderId("");
              setModelOverride("");
            }}
          >
            <Volume2 size={14} />
            <span>Audio (TTS)</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "gallery"}
            className={`studio-tab${tab === "gallery" ? " active" : ""}`}
            onClick={() => setTab("gallery")}
          >
            <Grid3x3 size={14} />
            <span>Gallery</span>
            <span className="studio-tab-count">{counts.all}</span>
          </button>
        </div>
      </div>

      {tab !== "gallery" ? (
        <>
          <div className="studio-grid">
            <section className="studio-card studio-prompt-card">
              <div className="studio-card-head">
                <strong>
                  {tab === "image"
                    ? "Image prompt"
                    : tab === "video"
                      ? "Video prompt"
                      : "Script to speak"}
                </strong>
                {!activeCanGenerate && (
                  <button
                    type="button"
                    className="inline-link-btn"
                    onClick={onOpenProviders}
                  >
                    Configure provider →
                  </button>
                )}
              </div>

              <textarea
                className="studio-textarea"
                rows={5}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={
                  tab === "image"
                    ? "Describe the scene, lighting, lens, composition, and style…"
                    : tab === "video"
                      ? "Describe the motion, camera movement, atmosphere, and subject…"
                      : "Enter the narration, dialogue, or summary to convert into natural speech…"
                }
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                    e.preventDefault();
                    void handleSubmit();
                  }
                }}
              />

              {tab === "audio" && (
                <div className="studio-voice-grid">
                  {TTS_VOICES.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      className={`studio-voice-chip${audioVoice === v.id ? " active" : ""}`}
                      onClick={() => setAudioVoice(v.id)}
                    >
                      <strong>{v.label}</strong>
                      <span>{v.desc}</span>
                    </button>
                  ))}
                </div>
              )}

              <div className="studio-submit-row">
                <span className="tiny muted">
                  {activeCanGenerate
                    ? "⌘/Ctrl+Enter to generate · saved to active chat & gallery"
                    : `Enable a compatible ${tab} provider (e.g. OpenAI, Gemini, or Custom) or add a local runtime.`}
                </span>
                <button
                  type="button"
                  className="primary-button"
                  disabled={!prompt.trim() || !activeCanGenerate || busy}
                  onClick={() => void handleSubmit()}
                >
                  <Sparkles size={14} />
                  <span>
                    {busy
                      ? `Generating ${tab}…`
                      : `Generate ${tab === "audio" ? "Audio" : tab === "video" ? "Video" : "Image"}`}
                  </span>
                </button>
              </div>
              {busy && (
                <div className="studio-progress" aria-live="polite">
                  <div className="generation-bar" aria-hidden="true"><i /></div>
                  <span className="tiny">
                    Sending request to {providerId || (eligibleProviders[0]?.label ?? "local runtime")}…
                  </span>
                </div>
              )}
            </section>

            <aside className="studio-card studio-controls-card">
              <div className="studio-card-head">
                <strong>Output settings</strong>
              </div>

              <label className="studio-field">
                <span>Provider</span>
                <select value={providerId} onChange={(e) => setProviderId(e.target.value)}>
                  <option value="">Auto (best available)</option>
                  {eligibleProviders.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>

              {tab === "image" && (
                <>
                  <label className="studio-field">
                    <span>Size</span>
                    <select value={imageSize} onChange={(e) => setImageSize(e.target.value)}>
                      {IMAGE_SIZES.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </label>
                  <label className="studio-field">
                    <span>Quality</span>
                    <select value={imageQuality} onChange={(e) => setImageQuality(e.target.value)}>
                      {IMAGE_QUALITIES.map((q) => (
                        <option key={q} value={q}>{q}</option>
                      ))}
                    </select>
                  </label>
                  <label className="studio-field">
                    <span>Format</span>
                    <select value={imageFormat} onChange={(e) => setImageFormat(e.target.value)}>
                      {IMAGE_FORMATS.map((f) => (
                        <option key={f} value={f}>{f.toUpperCase()}</option>
                      ))}
                    </select>
                  </label>
                </>
              )}

              {tab === "video" && (
                <>
                  <label className="studio-field">
                    <span>Resolution</span>
                    <select value={videoSize} onChange={(e) => setVideoSize(e.target.value)}>
                      {VIDEO_SIZES.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </label>
                  <label className="studio-field">
                    <span>Duration</span>
                    <select
                      value={videoDuration}
                      onChange={(e) => setVideoDuration(Number(e.target.value))}
                    >
                      {VIDEO_DURATIONS.map((d) => (
                        <option key={d} value={d}>{d} seconds</option>
                      ))}
                    </select>
                  </label>
                </>
              )}

              {tab === "audio" && (
                <>
                  <label className="studio-field">
                    <span>Speech model</span>
                    <select value={audioModel} onChange={(e) => setAudioModel(e.target.value)}>
                      {AUDIO_MODELS.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </label>
                  <label className="studio-field">
                    <span>Format</span>
                    <select value={audioFormat} onChange={(e) => setAudioFormat(e.target.value)}>
                      {AUDIO_FORMATS.map((f) => (
                        <option key={f} value={f}>{f.toUpperCase()}</option>
                      ))}
                    </select>
                  </label>
                  <label className="studio-field">
                    <span>Speed ({audioSpeed.toFixed(2)}×)</span>
                    <input
                      type="range"
                      min={0.5}
                      max={2.0}
                      step={0.05}
                      value={audioSpeed}
                      onChange={(e) => setAudioSpeed(Number(e.target.value))}
                    />
                  </label>
                </>
              )}

              <label className="studio-field">
                <span>Model override (optional)</span>
                <input
                  value={modelOverride}
                  onChange={(e) => setModelOverride(e.target.value)}
                  placeholder={
                    tab === "image"
                      ? "gpt-image-1 / imagen-3.0-generate-002"
                      : tab === "video"
                        ? "sora-2"
                        : "gpt-4o-mini-tts"
                  }
                />
              </label>
            </aside>
          </div>

          <section className="studio-recent">
            <div className="studio-card-head">
              <strong>Recent {tab} creations</strong>
              <button type="button" className="inline-link-btn" onClick={() => setTab("gallery")}>
                Open full gallery →
              </button>
            </div>
            {recentForTab.length === 0 ? (
              <div className="studio-empty-strip">
                No {tab} assets yet. Generate one above to preview it here.
              </div>
            ) : (
              <div className="gallery-grid">
                {recentForTab.map((entry) => (
                  <GalleryCard
                    key={entry.asset.id}
                    entry={entry}
                    copied={copiedId === entry.asset.id}
                    onCopyPrompt={handleCopyPrompt}
                    onOpenLightbox={onOpenLightbox}
                    onDelete={() => void onDeleteAsset(entry.chatId, entry.messageId, entry.asset.id)}
                  />
                ))}
              </div>
            )}
          </section>
        </>
      ) : (
        <section className="studio-gallery-section">
          <div className="gallery-toolbar">
            <div className="gallery-filters">
              {(["all", "image", "video", "audio", "file"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  className={`gallery-filter-pill${filterKind === k ? " active" : ""}`}
                  onClick={() => setFilterKind(k)}
                >
                  <span>
                    {k === "all"
                      ? "All"
                      : k === "image"
                        ? "Images"
                        : k === "video"
                          ? "Videos"
                          : k === "audio"
                            ? "Audio"
                            : "Files"}
                  </span>
                  <small>{counts[k]}</small>
                </button>
              ))}
            </div>
            <label className="search-box gallery-search">
              <Search size={13} />
              <input
                value={galleryQuery}
                onChange={(e) => setGalleryQuery(e.target.value)}
                placeholder="Search prompts, models, chats…"
              />
            </label>
          </div>

          {filteredEntries.length === 0 ? (
            <div className="studio-empty-strip">
              No matching media assets. Try generating an image, video, or audio clip in Media Studio.
            </div>
          ) : (
            <div className="gallery-grid">
              {filteredEntries.map((entry) => (
                <GalleryCard
                  key={entry.asset.id}
                  entry={entry}
                  copied={copiedId === entry.asset.id}
                  onCopyPrompt={handleCopyPrompt}
                  onOpenLightbox={onOpenLightbox}
                  onDelete={() => void onDeleteAsset(entry.chatId, entry.messageId, entry.asset.id)}
                />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function GalleryCard({
  entry,
  copied,
  onCopyPrompt,
  onOpenLightbox,
  onDelete,
}: {
  entry: GalleryEntry;
  copied: boolean;
  onCopyPrompt: (id: string, text: string) => void;
  onOpenLightbox: (asset: MediaAsset) => void;
  onDelete: () => void;
}) {
  const { asset } = entry;
  const src = backend.toAssetUrl(asset.thumbnailPath ?? asset.path);
  const fullSrc = backend.toAssetUrl(asset.path);
  const label = asset.sourceLabel ?? asset.kind;
  const prompt = asset.prompt ?? asset.contentPreview ?? "";

  return (
    <article className={`gallery-card ${asset.kind}`}>
      <div className="gallery-card-media">
        {asset.kind === "image" && src ? (
          <button
            type="button"
            className="gallery-media-btn"
            aria-label={`Preview ${label}`}
            onClick={() => onOpenLightbox(asset)}
          >
            <img src={src} alt={label} loading="lazy" />
            <span className="gallery-zoom-badge"><Maximize2 size={12} /></span>
          </button>
        ) : asset.kind === "video" && fullSrc ? (
          <CinemaVideoPlayer
            src={fullSrc}
            poster={asset.thumbnailPath ? backend.toAssetUrl(asset.thumbnailPath) : undefined}
            compact
            label={label}
            onExpand={() => onOpenLightbox(asset)}
          />
        ) : asset.kind === "audio" && fullSrc ? (
          <div className="gallery-audio-stage">
            <WaveformAudioPlayer src={fullSrc} seed={asset.id + label} compact label={label} />
          </div>
        ) : (
          <div className="gallery-file-stage">
            <FileText size={24} />
            <span>{label}</span>
          </div>
        )}
      </div>

      <div className="gallery-card-body">
        <div className="gallery-card-title">
          <strong title={label}>{label}</strong>
          <span className="gallery-kind-tag">{asset.kind}</span>
        </div>
        <div className="gallery-card-meta-stack">
          {asset.modelUsed && <span className="gallery-model-chip">{asset.modelUsed}</span>}
          <span className="gallery-chat-label" title={entry.chatTitle}>{entry.chatTitle}</span>
        </div>
        {prompt && <p className="gallery-card-prompt">{prompt}</p>}
        <div className="gallery-card-actions">
          {prompt && (
            <button
              type="button"
              className="msg-action-btn"
              onClick={() => onCopyPrompt(asset.id, prompt)}
            >
              {copied ? <Check size={11} /> : <Copy size={11} />}
              <span>{copied ? "Copied" : asset.kind === "audio" ? "Script" : "Prompt"}</span>
            </button>
          )}
          {fullSrc && (
            <a className="msg-action-btn" href={fullSrc} download={label}>
              <Download size={11} />
              <span>Save</span>
            </a>
          )}
          <button
            type="button"
            className="msg-action-btn danger"
            title="Delete asset"
            onClick={onDelete}
          >
            <Trash2 size={11} />
          </button>
        </div>
      </div>
    </article>
  );
}
