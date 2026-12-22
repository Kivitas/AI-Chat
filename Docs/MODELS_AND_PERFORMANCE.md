# Models, Providers & Performance

Keep model weights, runtime binaries, API keys, and generated local data out of Git. The app loads models and runtimes from local folders at runtime.

## Local Folder Locations

- Chat GGUF models: `Data/Models/` (scanned recursively)
- Image model files: `Data/ImageModels/`
- Video model files: `Data/VideoModels/`
- Audio/TTS model files: `Data/AudioModels/`
- Chat runtime executable: `Runtimes/Chat/llama-cli.exe` (Windows) or `Runtimes/Chat/llama-cli` (Linux/macOS)
- Image runtime executable: `Runtimes/Image/`
- Video runtime executable: `Runtimes/Video/`
- Audio/TTS runtime executable: `Runtimes/Audio/` (`audio-runtime`, `piper`, or `kokoro`)

Supported local model extensions: `.gguf` for chat; `.gguf`, `.safetensors`, `.ckpt`, `.onnx`, `.pt`, `.pth` for image/video (plus `.mp4`/`.webm` for video references); `.onnx`, `.pt`, `.pth`, `.bin`, `.gguf` for audio/TTS.

## API Providers & Model Selection

Open **Providers** in the sidebar to manage remote APIs and local OpenAI-compatible servers:

| Provider | Category | Default Base URL | Notes |
| --- | --- | --- | --- |
| OpenAI | Cloud | `https://api.openai.com/v1` | Supports chat, reasoning (`o3`/`o4-mini`), GPT Image, Sora video, and TTS audio |
| OpenRouter | Cloud | `https://openrouter.ai/api/v1` | Access 200+ models with one key |
| Gemini | Cloud | `https://generativelanguage.googleapis.com/v1beta` | Native `streamGenerateContent` SSE, thinking support, and Imagen image generation |
| Claude | Cloud | `https://api.anthropic.com/v1` | Native Anthropic Messages API + thinking blocks |
| Mistral | Cloud | `https://api.mistral.ai/v1` | Mistral Large, Medium, Small, Codestral |
| Groq | Cloud | `https://api.groq.com/openai/v1` | Fast inference for Llama, Qwen, DeepSeek |
| DeepSeek | Cloud | `https://api.deepseek.com/v1` | DeepSeek Chat (V3) and Reasoner (R1) |
| xAI | Cloud | `https://api.x.ai/v1` | Grok models |
| Ollama | Local server | `http://localhost:11434/v1` | No API key required |
| LM Studio | Local server | `http://localhost:1234/v1` | No API key required |
| Custom API | Custom | User-defined | Any OpenAI-compatible endpoint or proxy (chat, image, video, audio) |

### Choosing Models Per Provider

1. Expand a provider card inside **Providers**.
2. Click **Fetch models** to query its live `/models` endpoint (or browse the curated suggested models).
3. Click model chips to pin/unpin models in the chat **ModelPicker** dropdown.
4. Pick a **Default** model for that provider.
5. Add any unlisted model ID using the **Add custom model ID…** box.
6. Click **Save providers & keys**.

Non-secret provider settings (enabled state, base URL overrides, default model, pinned model list, cached catalog) are saved in `Data/Config/app-config.json`. API keys are encrypted separately under `Data/Config/Accounts/<user>/provider-secrets.json` using AES-256-GCM.

Model IDs use the format `provider:<provider_id>:<model_id>`. Legacy `provider:<provider_id>` IDs remain supported and resolve to that provider's configured default model.

### Multi-Turn Context & Reasoning

- Cloud/API requests send structured multi-turn `messages` arrays (preserving `system`, `user`, and `assistant` turns).
- OpenAI reasoning models (`o1*`, `o3*`, `o4*`, `gpt-5*`) automatically omit `temperature` and use `max_completion_tokens`.
- Reasoning tokens returned via `reasoning_content`, Anthropic `thinking_delta`, or Gemini `thought: true` parts are displayed in a collapsible **Reasoning** panel.
- Active streaming requests can be cancelled anytime with the **Stop** button in the composer.

## Performance Tips

- Leave **CPU threads** blank in Settings to let `llama-cli` use host defaults.
- Leave **GPU/NPU layers** blank unless you want to force a specific offload count.
- Keep `Data/Models/` tidy by removing unused `.gguf` files.
- Use smaller local models or fast API models (such as `gpt-4.1-mini`, `gemini-2.5-flash`, or Groq) for everyday work, and larger/reasoning models for complex tasks.
- Prompt cache files are stored in `Data/Logs/PromptCache/` and reused across the same chat and local model.
- Use `Diagnostics` to track tokens/sec, latency, disk usage, and provider readiness.

## Media Generation (Studio & Gallery)

- **Image generation**: uses local `Runtimes/Image/` when paired with `Data/ImageModels/`, or cloud APIs (**OpenAI** `gpt-image-1`, **Gemini** Imagen `imagen-3.0-generate-002`, **Custom** OpenAI-compatible endpoints) with configurable size, quality, and format (`png`/`jpeg`/`webp`).
- **Video generation**: uses local `Runtimes/Video/` when paired with `Data/VideoModels/`, or **OpenAI** Sora (`sora-2`) / **Custom** endpoints with resolution and duration controls.
- **Audio (TTS) generation**: uses local `Runtimes/Audio/` (`piper`/`kokoro`) when paired with `Data/AudioModels/`, or **OpenAI** (`gpt-4o-mini-tts`, `tts-1`, `tts-1-hd`) / **Custom** `/audio/speech` endpoints with 10 voices, format (`mp3`/`wav`/`opus`/`flac`/`aac`), and speed (`0.5×–2.0×`).
- All outputs are saved locally under `Data/Media/{Images,Videos,Audio}/` and surfaced in both chat attachments and the **Studio → Gallery** view (with inline players, full-screen Lightbox, copy prompt, download, and delete).

## Code Mode & Agentic Tools

- **Code** view provides a 3-pane IDE: file explorer/search/Git diff on the left, multi-tab code/diff editor + collapsible terminal in the center, and the coding agent chat on the right.
- Supported `<tool_call>` actions: `patch_file` (`<search>`/`<replace>` with unified diff preview), `write_file`, `create_file`, `delete_file`, `read_file`, `list_files`, `search_code`, and `run_command`.
- All workspace file IPC commands and tool executions pass through `resolve_safe_workspace_path`, which rejects absolute paths, `..` traversal, and symlinks resolving outside the attached workspace root.
- Toggle **Auto-apply loop** to let the agent apply tool calls automatically (capped at 4 steps) or keep **Ask before apply** to review every diff card first.

## Storage Hygiene

- Never commit `node_modules/`, `dist/`, `src-tauri/target/`, runtime binaries, or model files.
- Never commit `Data/Config/Accounts/`, API keys, encrypted chats, logs, backups, or generated media.
- Run `npm run validate:repo-files` before committing.

## Portable Paths

Paths resolve from `${APP_ROOT}`, `${DATA_DIR}`, and `${MEDIA_DIR}`. Keep path templates variable-based so the app stays portable across machines and USB drives.
