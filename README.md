# AI Chat

A modern, local-first desktop AI chat app for running local GGUF models, local OpenAI-compatible servers (Ollama, LM Studio), and cloud API providers — all inside a single encrypted, portable folder.

Built with **Tauri v2**, **React**, **TypeScript**, and **Rust**. Chats and API keys are encrypted locally with AES-256-GCM + Argon2id. Nothing leaves your device unless you explicitly enable API providers.

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](https://www.gnu.org/licenses/gpl-3.0)
[![CI](https://github.com/Kivitas/ai-chat/actions/workflows/ci.yml/badge.svg)](https://github.com/Kivitas/ai-chat/actions/workflows/ci.yml)

## Screenshots

| Code Mode (3-pane IDE) | Chat — Reasoning, LaTeX, Code & Diff |
| :---: | :---: |
| ![Code Mode IDE](Docs/screenshots/code-mode.png) | ![Chat with Reasoning, LaTeX, Code and Diff blocks](Docs/screenshots/chat-code-diff.png) |

| Generated Image & Video Cards | Cinema Video & Waveform Audio Player |
| :---: | :---: |
| ![Editorial Image and Cinema Video cards](Docs/screenshots/chat-image-video.png) | ![Cinema Video and Waveform Audio players](Docs/screenshots/chat-video-audio.png) |

| Media Studio | Media Gallery (Image · Video · Audio) |
| :---: | :---: |
| ![Media Studio](Docs/screenshots/media-studio.png) | ![Media Gallery](Docs/screenshots/media-gallery.png) |

| 11 API Providers & Model Selection | Light Theme (Graphite) |
| :---: | :---: |
| ![Providers View](Docs/screenshots/providers.png) | ![Graphite Light Theme](Docs/screenshots/chat-light.png) |

## Highlights

- **Modern Chat Interface**
  - Clean floating composer with inline searchable model switcher, file/folder attachments, and one-click **Stop** & **Regenerate** controls.
  - Date-grouped sidebar (**Pinned**, **Today**, **Yesterday**, **Previous 7 days**, **Older**), archive toggle, search, and quick pin buttons.
  - Rich message rendering with GitHub-flavored Markdown, IDE-grade code blocks (line-number gutter, line count, word-wrap toggle, collapse toggle, colored `diff` blocks, green copy feedback), KaTeX math, and collapsible **`<think>...</think>` reasoning panels**.
  - Curated light, dark, and AMOLED/night themes with minimal, card, or bubble message styles.
  - Keyboard shortcuts: `Ctrl/Cmd+K` (model picker / search), `Ctrl/Cmd+N` (new chat), `Escape` (close popovers & modals).
  - Incognito mode for ephemeral replies that are never persisted to disk.

- **Expanded API Providers & Per-Provider Model Selection**
  - Supports **11 providers**: **OpenAI**, **OpenRouter**, **Gemini**, **Claude (Anthropic)**, **Mistral**, **Groq**, **DeepSeek**, **xAI**, **Ollama**, **LM Studio**, and **Custom OpenAI-compatible endpoints**.
  - Dedicated **Providers** view with:
    - Master local-only / remote toggle and per-provider enable/pause switches.
    - Encrypted API key management (mask/reveal/replace/delete).
    - Optional custom **Base URL** override for proxies, vLLM, Together, Ollama, or LM Studio.
    - **Test Connection** with latency check.
    - **Fetch Models** directly from provider `/models` endpoints.
    - **Default model** selection, multi-model pinning chips for the chat switcher, and custom model ID entry.
  - Native **multi-turn `messages` arrays** for cloud/API providers (preserving system, user, and assistant roles).
  - Reasoning-model support (automatically omits `temperature` for OpenAI reasoning models and wraps reasoning deltas in collapsible `<think>` blocks).
  - Cooperative streaming cancellation via SSE.

- **Code Mode (Claude Code / Codex-style IDE)**
  - 3-pane workspace with **Files** tree (create/open/delete), **Search** across files, and **Git** branch/status/unified diff viewer.
  - Multi-tab live **syntax-highlighted editor** (`highlight.js` overlay for TypeScript, JavaScript, Rust, Python, CSS, HTML, JSON, Markdown, and more) with line numbers, dirty indicator, and `Ctrl/Cmd+S` save.
  - Collapsible integrated **Terminal** with exit code badges, stdout/stderr history, and one-click **Ask AI to fix** on failures.
  - Coding Agent chat powered by any configured local or cloud model, with slash presets (`/fix`, `/explain`, `/test`, `/refactor`, `/review`), color-coded green/red **diff preview cards** (`patch_file`, `write_file`, `create_file`, `delete_file`, `read_file`, `list_files`, `search_code`), and **Ask before apply** vs **Auto-apply loop** mode.
  - Strict workspace path sanitization (`resolve_safe_workspace_path`) blocking absolute paths, `..` traversal, and symlink escapes.

- **Media Studio & Custom In-App Players (Images, Videos & Audio/TTS)**
  - Dedicated **Studio** view with **Image**, **Video**, **Audio (TTS)**, and **Gallery** tabs.
  - **Custom Waveform Audio Player**: seekable waveform bars with animated playback glow, play/pause, duration readout, speed selector (`0.75×–2×`), mute toggle, script copy, and save.
  - **Custom Cinema Video Player**: widescreen 16:9 stage with poster thumbnail support, floating play button, gradient timeline scrub bar, mute, fullscreen, and lightbox expand.
  - **Editorial Image Cards & Shimmer States**: crisp aspect framing, glass model badges, hover quick actions (expand/download), prompt caption, and animated shimmer skeletons while generating.
  - **Images**: OpenAI (`gpt-image-1`), Google Gemini Imagen (`imagen-3.0-generate-002`), Custom endpoints, or local runtimes — configurable size, quality, and format (`png`/`jpeg`/`webp`).
  - **Videos**: OpenAI Sora (`sora-2`), Custom endpoints, or local runtimes — configurable resolution and duration.
  - **Audio (TTS)**: OpenAI (`gpt-4o-mini-tts`, `tts-1`, `tts-1-hd`), Custom endpoints, or local `piper`/`kokoro` runtimes — 10 selectable voices, format (`mp3`/`wav`/`opus`/`flac`/`aac`), and speed control (`0.5×–2.0×`).
  - Upgraded **Gallery** with kind filters, search, stacked 2-line metadata badges, inline players, full-screen **Lightbox** preview, copy prompt/script, download, and delete actions.

- **Local-First Models & Workspace Tools**
  - Runs local `.gguf` chat models through isolated `llama-cli` execution.
  - Attach a workspace folder per chat (or globally) to browse files and apply agentic `<tool_call>` edits.
  - Encrypted backups and diagnostics with live throughput/latency charts.

## Folder Layout

In a release folder, keep the executable at the top level:

```text
AI Chat/
|-- AI Chat.exe
|-- App/
|   `-- WebView2Profile/
|-- Data/
|   |-- Models/
|   |-- ImageModels/
|   |-- VideoModels/
|   |-- AudioModels/
|   |-- Chats/
|   |-- Profiles/
|   |-- Characters/
|   |-- Media/
|   |   |-- Images/
|   |   |-- Videos/
|   |   `-- Audio/
|   |-- Config/
|   |-- Presets/
|   |-- Backups/
|   `-- Logs/
|-- Runtimes/
|   |-- Chat/
|   |-- Image/
|   |-- Video/
|   `-- Audio/
`-- README.md
```

- `Data/Models/` — scanned recursively for chat `.gguf` files.
- `Runtimes/Chat/` — place `llama-cli.exe` (Windows) or `llama-cli` (Linux/macOS) here.
- `Runtimes/Image/`, `Runtimes/Video/`, and `Runtimes/Audio/` — optional local media runtimes paired with `Data/ImageModels/`, `Data/VideoModels/`, and `Data/AudioModels/`.

## Providers & Model Selection

Open the **Providers** tab in the sidebar (or click **Manage API providers & models** at the bottom of the model switcher):

1. Toggle **Providers enabled** at the top of the view.
2. Expand any provider (**OpenAI**, **OpenRouter**, **Gemini**, **Claude**, **Mistral**, **Groq**, **DeepSeek**, **xAI**, **Ollama**, **LM Studio**, or **Custom API**).
3. Add an API key (optional for Ollama, LM Studio, and Custom) and optional Base URL override.
4. Click **Test** to verify connectivity and **Fetch models** to discover live models from the endpoint.
5. Select a **Default model**, pin any extra models you want in the chat switcher, or add a custom model ID.
6. Click **Save providers & keys**.

All keys are encrypted locally under `Data/Config/Accounts/` using your account master key. Never commit or upload `Data/Config/Accounts/`.

## Development

Prerequisites:

- Node.js 20+
- Rust stable (MSRV `1.77.2`)
- Tauri v2 OS prerequisites

Frontend commands:

```sh
npm install
npm run lint
npm run build
npm run validate:repo-files
npm run tauri:dev
```

Rust checks & tests:

```sh
cd src-tauri
cargo fmt --check
cargo check --locked
cargo test --lib --locked
```

## More Docs

- Windows setup guide: [setup.md](setup.md)
- Installation and release guide: [installation.md](installation.md)
- Models, providers, and performance notes: [Docs/MODELS_AND_PERFORMANCE.md](Docs/MODELS_AND_PERFORMANCE.md)
- Security policy: [SECURITY.md](SECURITY.md)
- Contributing guide: [CONTRIBUTING.md](CONTRIBUTING.md)

## License

AGPL-3.0-only / GPL-3.0. See [LICENSE](LICENSE).
