# Models, Providers & Performance

Keep model weights, runtime binaries, API keys, and generated local data out of Git. The app loads models and runtimes from local folders at runtime.

## Local Folder Locations

- Chat GGUF models: `Data/Models/` (scanned recursively)
- Image model files: `Data/ImageModels/`
- Video model files: `Data/VideoModels/`
- Chat runtime executable: `Runtimes/Chat/llama-cli.exe` (Windows) or `Runtimes/Chat/llama-cli` (Linux/macOS)
- Image runtime executable: `Runtimes/Image/`
- Video runtime executable: `Runtimes/Video/`

Supported local model extensions: `.gguf` for chat; `.gguf`, `.safetensors`, `.ckpt`, `.onnx`, `.pt`, `.pth` for image/video (plus `.mp4`/`.webm` for video references).

## API Providers & Model Selection

Open **Providers** in the sidebar to manage remote APIs and local OpenAI-compatible servers:

| Provider | Category | Default Base URL | Notes |
| --- | --- | --- | --- |
| OpenAI | Cloud | `https://api.openai.com/v1` | Supports chat, reasoning (`o3`/`o4-mini`), GPT Image, and Sora |
| OpenRouter | Cloud | `https://openrouter.ai/api/v1` | Access 200+ models with one key |
| Gemini | Cloud | `https://generativelanguage.googleapis.com/v1beta` | Native `streamGenerateContent` SSE + thinking support |
| Claude | Cloud | `https://api.anthropic.com/v1` | Native Anthropic Messages API + thinking blocks |
| Mistral | Cloud | `https://api.mistral.ai/v1` | Mistral Large, Medium, Small, Codestral |
| Groq | Cloud | `https://api.groq.com/openai/v1` | Fast inference for Llama, Qwen, DeepSeek |
| DeepSeek | Cloud | `https://api.deepseek.com/v1` | DeepSeek Chat (V3) and Reasoner (R1) |
| xAI | Cloud | `https://api.x.ai/v1` | Grok models |
| Ollama | Local server | `http://localhost:11434/v1` | No API key required |
| LM Studio | Local server | `http://localhost:1234/v1` | No API key required |
| Custom API | Custom | User-defined | Any OpenAI-compatible endpoint or proxy |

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

## Media Generation

- Image and video generation use local runtimes in `Runtimes/Image/` and `Runtimes/Video/` when installed and paired with compatible models.
- When remote providers are enabled with an OpenAI API key, OpenAI GPT Image (`gpt-image-1`) and Sora (`sora-2`) are available as fallbacks or direct cloud generators.

## Storage Hygiene

- Never commit `node_modules/`, `dist/`, `src-tauri/target/`, runtime binaries, or model files.
- Never commit `Data/Config/Accounts/`, API keys, encrypted chats, logs, backups, or generated media.
- Run `npm run validate:repo-files` before committing.

## Portable Paths

Paths resolve from `${APP_ROOT}`, `${DATA_DIR}`, and `${MEDIA_DIR}`. Keep path templates variable-based so the app stays portable across machines and USB drives.
