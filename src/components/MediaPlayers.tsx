import {
  Maximize2,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";

function fmtTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function buildWaveformBars(seedText: string, count: number): number[] {
  let h = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    h ^= seedText.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < count; i += 1) {
    h ^= i + 0x9e3779b9;
    h = Math.imul(h, 0x85ebca6b);
    const norm = ((h >>> 0) % 1000) / 1000;
    const envelope = Math.sin((i / (count - 1)) * Math.PI) * 0.48 + 0.52;
    const height = Math.max(0.18, Math.min(1, (0.28 + norm * 0.72) * envelope));
    bars.push(height);
  }
  return bars;
}

const SPEED_STEPS = [1, 1.25, 1.5, 2, 0.75] as const;

interface WaveformAudioPlayerProps {
  src: string;
  seed?: string;
  compact?: boolean;
  label?: string;
}

export function WaveformAudioPlayer({
  src,
  seed = "audio",
  compact = false,
  label = "Generated audio",
}: WaveformAudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(0);

  const barCount = compact ? 28 : 44;
  const bars = useMemo(() => buildWaveformBars(`${seed}:${src.slice(-24)}`, barCount), [seed, src, barCount]);
  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  function togglePlay() {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  }

  function seekTo(fraction: number) {
    const el = audioRef.current;
    if (!el || !duration) return;
    const clamped = Math.max(0, Math.min(1, fraction));
    el.currentTime = clamped * duration;
    setCurrentTime(clamped * duration);
  }

  function cycleSpeed() {
    const nextIdx = (speedIdx + 1) % SPEED_STEPS.length;
    setSpeedIdx(nextIdx);
    if (audioRef.current) {
      audioRef.current.playbackRate = SPEED_STEPS[nextIdx];
    }
  }

  function toggleMute() {
    const el = audioRef.current;
    if (!el) return;
    el.muted = !el.muted;
    setMuted(el.muted);
  }

  return (
    <div className={`wave-player${compact ? " compact" : ""}${playing ? " playing" : ""}`} aria-label={label}>
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setCurrentTime(0);
        }}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime || 0)}
      />

      <button
        type="button"
        className="wave-play-btn"
        aria-label={playing ? "Pause audio" : "Play audio"}
        onClick={togglePlay}
      >
        {playing ? <Pause size={compact ? 13 : 15} fill="currentColor" /> : <Play size={compact ? 13 : 15} fill="currentColor" style={{ marginLeft: 1 }} />}
      </button>

      <div className="wave-track-wrap">
        <div
          className="wave-bars"
          role="slider"
          aria-label="Seek audio"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          tabIndex={0}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            seekTo((e.clientX - rect.left) / rect.width);
          }}
        >
          {bars.map((h, i) => {
            const active = i / bars.length <= progress;
            return (
              <span
                key={i}
                className={`wave-bar${active ? " active" : ""}`}
                style={{
                  height: `${Math.round(h * 100)}%`,
                  animationDelay: playing ? `${(i % 7) * 80}ms` : undefined,
                }}
              />
            );
          })}
        </div>
        <div className="wave-time-row">
          <span>{fmtTime(currentTime)}</span>
          <span>{duration > 0 ? fmtTime(duration) : "--:--"}</span>
        </div>
      </div>

      <div className="wave-controls">
        {!compact && (
          <button
            type="button"
            className="wave-speed-btn"
            title="Playback speed"
            onClick={cycleSpeed}
          >
            {SPEED_STEPS[speedIdx]}×
          </button>
        )}
        <button
          type="button"
          className="wave-icon-btn"
          aria-label={muted ? "Unmute audio" : "Mute audio"}
          onClick={toggleMute}
        >
          {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
        </button>
      </div>
    </div>
  );
}

interface CinemaVideoPlayerProps {
  src: string;
  poster?: string;
  compact?: boolean;
  label?: string;
  onExpand?: () => void;
}

export function CinemaVideoPlayer({
  src,
  poster,
  compact = false,
  label = "Generated video",
  onExpand,
}: CinemaVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);

  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  function togglePlay() {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  }

  function toggleMute() {
    const el = videoRef.current;
    if (!el) return;
    el.muted = !el.muted;
    setMuted(el.muted);
  }

  function handleExpand() {
    if (onExpand) {
      onExpand();
      return;
    }
    videoRef.current?.requestFullscreen?.().catch(() => {});
  }

  return (
    <div className={`cinema-player${compact ? " compact" : ""}${playing ? " playing" : ""}`} aria-label={label}>
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        preload="metadata"
        playsInline
        onClick={togglePlay}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime || 0)}
      />

      {!playing && (
        <button
          type="button"
          className="cinema-center-play"
          aria-label="Play video"
          onClick={togglePlay}
        >
          <Play size={compact ? 18 : 22} fill="currentColor" style={{ marginLeft: 2 }} />
        </button>
      )}

      <div className="cinema-bar">
        <button
          type="button"
          className="cinema-ctrl-btn"
          aria-label={playing ? "Pause video" : "Play video"}
          onClick={togglePlay}
        >
          {playing ? <Pause size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
        </button>

        <div
          className="cinema-progress"
          onClick={(e) => {
            const el = videoRef.current;
            if (!el || !duration) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            el.currentTime = frac * duration;
          }}
        >
          <i style={{ width: `${progress}%` }} />
        </div>

        <span className="cinema-time">
          {fmtTime(currentTime)}
          {duration > 0 ? ` / ${fmtTime(duration)}` : ""}
        </span>

        <button
          type="button"
          className="cinema-ctrl-btn"
          aria-label={muted ? "Unmute video" : "Mute video"}
          onClick={toggleMute}
        >
          {muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
        </button>

        <button
          type="button"
          className="cinema-ctrl-btn"
          aria-label="Expand video"
          onClick={handleExpand}
        >
          <Maximize2 size={12} />
        </button>
      </div>
    </div>
  );
}
