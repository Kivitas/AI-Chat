use std::{
    collections::{HashMap, HashSet},
    sync::{
        atomic::{AtomicBool, Ordering},
        OnceLock,
    },
    time::{Duration, Instant},
};

use base64::{engine::general_purpose::STANDARD, Engine};
use reqwest::{
    header::{HeaderMap, HeaderValue, AUTHORIZATION, CONTENT_TYPE},
    Client,
};
use serde_json::{json, Value};

use crate::{
    error::{AppError, AppResult},
    models::{
        MediaGenerationOptions, ModelRecord, ProviderConfig, ProviderModelInfo,
        ProviderStatusRecord, ProviderTestResult,
    },
    storage::ProviderSecrets,
};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum ProviderKind {
    OpenAI,
    OpenRouter,
    Gemini,
    Claude,
    Mistral,
    Groq,
    DeepSeek,
    XAI,
    Ollama,
    LMStudio,
    Custom,
}

#[derive(Debug, Clone)]
pub struct ChatTurn {
    pub role: String,
    pub content: String,
}

impl ProviderKind {
    pub const ALL: [ProviderKind; 11] = [
        ProviderKind::OpenAI,
        ProviderKind::OpenRouter,
        ProviderKind::Gemini,
        ProviderKind::Claude,
        ProviderKind::Mistral,
        ProviderKind::Groq,
        ProviderKind::DeepSeek,
        ProviderKind::XAI,
        ProviderKind::Ollama,
        ProviderKind::LMStudio,
        ProviderKind::Custom,
    ];

    pub fn from_id(id: &str) -> Option<Self> {
        match id.trim().to_ascii_lowercase().as_str() {
            "openai" => Some(ProviderKind::OpenAI),
            "openrouter" => Some(ProviderKind::OpenRouter),
            "gemini" | "google" => Some(ProviderKind::Gemini),
            "claude" | "anthropic" => Some(ProviderKind::Claude),
            "mistral" => Some(ProviderKind::Mistral),
            "groq" => Some(ProviderKind::Groq),
            "deepseek" => Some(ProviderKind::DeepSeek),
            "xai" | "grok" => Some(ProviderKind::XAI),
            "ollama" => Some(ProviderKind::Ollama),
            "lmstudio" | "lm-studio" => Some(ProviderKind::LMStudio),
            "custom" => Some(ProviderKind::Custom),
            _ => None,
        }
    }

    pub fn id(self) -> &'static str {
        match self {
            ProviderKind::OpenAI => "openai",
            ProviderKind::OpenRouter => "openrouter",
            ProviderKind::Gemini => "gemini",
            ProviderKind::Claude => "claude",
            ProviderKind::Mistral => "mistral",
            ProviderKind::Groq => "groq",
            ProviderKind::DeepSeek => "deepseek",
            ProviderKind::XAI => "xai",
            ProviderKind::Ollama => "ollama",
            ProviderKind::LMStudio => "lmstudio",
            ProviderKind::Custom => "custom",
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            ProviderKind::OpenAI => "OpenAI",
            ProviderKind::OpenRouter => "OpenRouter",
            ProviderKind::Gemini => "Gemini",
            ProviderKind::Claude => "Claude",
            ProviderKind::Mistral => "Mistral",
            ProviderKind::Groq => "Groq",
            ProviderKind::DeepSeek => "DeepSeek",
            ProviderKind::XAI => "xAI",
            ProviderKind::Ollama => "Ollama",
            ProviderKind::LMStudio => "LM Studio",
            ProviderKind::Custom => "Custom API",
        }
    }

    pub fn category(self) -> &'static str {
        match self {
            ProviderKind::Ollama | ProviderKind::LMStudio => "local_server",
            ProviderKind::Custom => "custom",
            _ => "cloud",
        }
    }

    pub fn description(self) -> &'static str {
        match self {
            ProviderKind::OpenAI => "GPT, reasoning, GPT Image, and Sora video models",
            ProviderKind::OpenRouter => "Unified gateway to 200+ cloud & open-weight models",
            ProviderKind::Gemini => "Google Gemini 2.5 Flash/Pro and thinking models",
            ProviderKind::Claude => "Anthropic Claude Sonnet, Opus, and Haiku models",
            ProviderKind::Mistral => "Mistral Large, Codestral, and Small models",
            ProviderKind::Groq => "Ultra-fast inference for Llama, Qwen, and DeepSeek",
            ProviderKind::DeepSeek => "DeepSeek Chat (V3) and Reasoner (R1)",
            ProviderKind::XAI => "Grok models from xAI",
            ProviderKind::Ollama => "Local Ollama server (OpenAI-compatible endpoint)",
            ProviderKind::LMStudio => "Local LM Studio server (OpenAI-compatible endpoint)",
            ProviderKind::Custom => {
                "Any OpenAI-compatible proxy, vLLM, Together, or self-hosted API"
            }
        }
    }

    pub fn requires_key(self) -> bool {
        !matches!(
            self,
            ProviderKind::Ollama | ProviderKind::LMStudio | ProviderKind::Custom
        )
    }

    pub fn supports_base_url(self) -> bool {
        true
    }

    pub fn default_base_url(self) -> &'static str {
        match self {
            ProviderKind::OpenAI => "https://api.openai.com/v1",
            ProviderKind::OpenRouter => "https://openrouter.ai/api/v1",
            ProviderKind::Gemini => "https://generativelanguage.googleapis.com/v1beta",
            ProviderKind::Claude => "https://api.anthropic.com/v1",
            ProviderKind::Mistral => "https://api.mistral.ai/v1",
            ProviderKind::Groq => "https://api.groq.com/openai/v1",
            ProviderKind::DeepSeek => "https://api.deepseek.com/v1",
            ProviderKind::XAI => "https://api.x.ai/v1",
            ProviderKind::Ollama => "http://localhost:11434/v1",
            ProviderKind::LMStudio => "http://localhost:1234/v1",
            ProviderKind::Custom => "",
        }
    }

    pub fn default_model(self) -> &'static str {
        match self {
            ProviderKind::OpenAI => "gpt-4.1",
            ProviderKind::OpenRouter => "openrouter/auto",
            ProviderKind::Gemini => "gemini-2.5-flash",
            ProviderKind::Claude => "claude-sonnet-4-20250514",
            ProviderKind::Mistral => "mistral-large-latest",
            ProviderKind::Groq => "llama-3.3-70b-versatile",
            ProviderKind::DeepSeek => "deepseek-chat",
            ProviderKind::XAI => "grok-3-mini",
            ProviderKind::Ollama => "llama3.2",
            ProviderKind::LMStudio => "local-model",
            ProviderKind::Custom => "gpt-4o-mini",
        }
    }

    pub fn suggested_models(self) -> &'static [&'static str] {
        match self {
            ProviderKind::OpenAI => &[
                "gpt-4.1",
                "gpt-4.1-mini",
                "gpt-4.1-nano",
                "gpt-4o",
                "gpt-4o-mini",
                "o3",
                "o4-mini",
            ],
            ProviderKind::OpenRouter => &[
                "openrouter/auto",
                "anthropic/claude-sonnet-4",
                "openai/gpt-4.1",
                "google/gemini-2.5-flash",
                "google/gemini-2.5-pro",
                "deepseek/deepseek-r1",
                "meta-llama/llama-3.3-70b-instruct",
            ],
            ProviderKind::Gemini => &[
                "gemini-2.5-flash",
                "gemini-2.5-pro",
                "gemini-2.5-flash-lite",
                "gemini-2.0-flash",
            ],
            ProviderKind::Claude => &[
                "claude-sonnet-4-20250514",
                "claude-opus-4-20250514",
                "claude-3-7-sonnet-latest",
                "claude-3-5-haiku-latest",
            ],
            ProviderKind::Mistral => &[
                "mistral-large-latest",
                "mistral-medium-latest",
                "mistral-small-latest",
                "codestral-latest",
            ],
            ProviderKind::Groq => &[
                "llama-3.3-70b-versatile",
                "llama-3.1-8b-instant",
                "deepseek-r1-distill-llama-70b",
                "qwen/qwen3-32b",
            ],
            ProviderKind::DeepSeek => &["deepseek-chat", "deepseek-reasoner"],
            ProviderKind::XAI => &["grok-3", "grok-3-mini", "grok-2-latest"],
            ProviderKind::Ollama => &[
                "llama3.2",
                "qwen2.5-coder:7b",
                "deepseek-r1:8b",
                "gemma3:4b",
            ],
            ProviderKind::LMStudio => &["local-model"],
            ProviderKind::Custom => &[],
        }
    }

    pub fn supports_image_gen(self) -> bool {
        matches!(
            self,
            ProviderKind::OpenAI | ProviderKind::Gemini | ProviderKind::Custom
        )
    }

    pub fn supports_video_gen(self) -> bool {
        matches!(self, ProviderKind::OpenAI | ProviderKind::Custom)
    }

    pub fn supports_audio_gen(self) -> bool {
        matches!(self, ProviderKind::OpenAI | ProviderKind::Custom)
    }

    pub fn is_enabled(self, config: Option<&ProviderConfig>) -> bool {
        config.and_then(|c| c.enabled).unwrap_or(true)
    }

    pub fn resolved_base_url(self, config: Option<&ProviderConfig>) -> String {
        let raw = config
            .and_then(|c| c.base_url.as_deref())
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| self.default_base_url());
        raw.trim_end_matches('/').to_string()
    }

    pub fn resolved_default_model(self, config: Option<&ProviderConfig>) -> String {
        config
            .and_then(|c| c.default_model.as_deref())
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(ToString::to_string)
            .unwrap_or_else(|| self.default_model().to_string())
    }

    pub fn resolved_enabled_models(self, config: Option<&ProviderConfig>) -> Vec<String> {
        let mut seen = HashSet::new();
        let mut out = Vec::new();
        let default_model = self.resolved_default_model(config);
        if seen.insert(default_model.clone()) {
            out.push(default_model);
        }
        if let Some(cfg) = config {
            for model in &cfg.enabled_models {
                let trimmed = model.trim();
                if !trimmed.is_empty() && seen.insert(trimmed.to_string()) {
                    out.push(trimmed.to_string());
                }
            }
        }
        out
    }

    pub fn is_configured(self, config: Option<&ProviderConfig>, has_key: bool) -> bool {
        let base_url = self.resolved_base_url(config);
        if self == ProviderKind::Custom {
            return !base_url.is_empty();
        }
        if !self.requires_key() {
            return !base_url.is_empty() && config.and_then(|c| c.enabled).unwrap_or(false);
        }
        has_key
    }

    pub fn model_records(
        self,
        remote_enabled: bool,
        has_key: bool,
        config: Option<&ProviderConfig>,
    ) -> Vec<ModelRecord> {
        let provider_enabled = self.is_enabled(config);
        let configured = self.is_configured(config, has_key);
        let available = remote_enabled && provider_enabled && configured;
        if !available {
            return Vec::new();
        }
        let default_model = self.resolved_default_model(config);
        self.resolved_enabled_models(config)
            .into_iter()
            .map(|model_name| {
                let is_default = model_name == default_model;
                ModelRecord {
                    id: format_provider_model_id(self, &model_name),
                    name: if is_default {
                        format!("{} · {} (default)", self.label(), model_name)
                    } else {
                        format!("{} · {}", self.label(), model_name)
                    },
                    path: format!("provider://{}/{model_name}", self.id()),
                    kind: "chat".to_string(),
                    size_bytes: 0,
                    last_modified: None,
                    available: true,
                    favorite: is_default,
                    missing: false,
                    provider_id: Some(self.id().to_string()),
                    model_name: Some(model_name),
                }
            })
            .collect()
    }

    pub fn status_record(
        self,
        remote_enabled: bool,
        has_key: bool,
        config: Option<&ProviderConfig>,
    ) -> ProviderStatusRecord {
        let base_url = self.resolved_base_url(config);
        let configured_model = self.resolved_default_model(config);
        let enabled_models = self.resolved_enabled_models(config);
        let cached_models = config.map(|c| c.cached_models.clone()).unwrap_or_default();
        let enabled = self.is_enabled(config);
        let configured = self.is_configured(config, has_key);
        let available = remote_enabled && enabled && configured;

        let note = if available {
            let extra = enabled_models.len().saturating_sub(1);
            if extra > 0 {
                format!(
                    "Ready · default {} (+{} more enabled).",
                    configured_model, extra
                )
            } else {
                format!("Ready · uses {}.", configured_model)
            }
        } else if !remote_enabled && configured {
            format!(
                "Configured. Enable remote providers to use {}.",
                configured_model
            )
        } else if !enabled && configured {
            format!("Paused for this provider ({}).", configured_model)
        } else if self == ProviderKind::Custom && base_url.is_empty() {
            "Enter an OpenAI-compatible base URL (e.g. https://api.example.com/v1).".to_string()
        } else if !self.requires_key() {
            format!(
                "Local server at {}. Toggle on after starting the server.",
                base_url
            )
        } else {
            format!("No saved API key. Add a key to use {}.", configured_model)
        };

        ProviderStatusRecord {
            id: self.id().to_string(),
            label: self.label().to_string(),
            category: self.category().to_string(),
            description: self.description().to_string(),
            requires_key: self.requires_key(),
            supports_base_url: self.supports_base_url(),
            default_base_url: self.default_base_url().to_string(),
            base_url,
            default_model_id: self.default_model().to_string(),
            configured_model_id: configured_model,
            suggested_models: self
                .suggested_models()
                .iter()
                .map(|s| (*s).to_string())
                .collect(),
            enabled_models,
            cached_models,
            enabled,
            has_key,
            available,
            note,
            supports_image_gen: self.supports_image_gen(),
            supports_video_gen: self.supports_video_gen(),
            supports_audio_gen: self.supports_audio_gen(),
        }
    }
}

pub fn format_provider_model_id(provider: ProviderKind, model: &str) -> String {
    format!("provider:{}:{}", provider.id(), model.trim())
}

/// Parses both the new `provider:<provider_id>:<model_id>` format and legacy `provider:<provider_id>`.
pub fn parse_provider_model_id(model_id: &str) -> Option<(ProviderKind, Option<String>)> {
    let rest = model_id.strip_prefix("provider:")?;
    if let Some((pid, model)) = rest.split_once(':') {
        let provider = ProviderKind::from_id(pid)?;
        let trimmed = model.trim();
        if trimmed.is_empty() {
            Some((provider, None))
        } else {
            Some((provider, Some(trimmed.to_string())))
        }
    } else {
        let provider = ProviderKind::from_id(rest)?;
        Some((provider, None))
    }
}

pub fn is_openai_reasoning_model(model: &str) -> bool {
    let lower = model.trim().to_ascii_lowercase();
    lower.starts_with("o1")
        || lower.starts_with("o3")
        || lower.starts_with("o4")
        || lower.starts_with("gpt-5")
}

static HTTP_CLIENT: OnceLock<Client> = OnceLock::new();

fn client() -> &'static Client {
    HTTP_CLIENT.get_or_init(|| {
        Client::builder()
            .timeout(Duration::from_secs(180))
            .build()
            .unwrap_or_else(|_| Client::new())
    })
}

fn provider_error(provider: ProviderKind, message: impl Into<String>) -> AppError {
    AppError::Message(format!(
        "{} provider error: {}",
        provider.label(),
        message.into()
    ))
}

fn header_value(value: &str) -> AppResult<HeaderValue> {
    HeaderValue::from_str(value)
        .map_err(|error| AppError::Message(format!("Invalid API key or header: {error}")))
}

fn chat_completions_url(base_url: &str) -> String {
    let trimmed = base_url.trim_end_matches('/');
    if trimmed.ends_with("/chat/completions") {
        trimmed.to_string()
    } else {
        format!("{trimmed}/chat/completions")
    }
}

fn models_url(provider: ProviderKind, base_url: &str) -> String {
    let trimmed = base_url.trim_end_matches('/');
    match provider {
        ProviderKind::Gemini => format!("{trimmed}/models?pageSize=200"),
        ProviderKind::Claude => format!("{trimmed}/models?limit=100"),
        _ => format!("{trimmed}/models"),
    }
}

fn text_from_parts(parts: &[Value]) -> Option<String> {
    let mut collected = String::new();
    for part in parts {
        if part.get("thought").and_then(Value::as_bool) == Some(true) {
            continue;
        }
        if let Some(text) = text_from_value(part) {
            collected.push_str(&text);
        }
    }
    if collected.trim().is_empty() {
        None
    } else {
        Some(collected)
    }
}

fn text_from_value(value: &Value) -> Option<String> {
    match value {
        Value::String(text) => Some(text.clone()),
        Value::Array(items) => text_from_parts(items),
        Value::Object(map) => {
            if let Some(text) = map.get("text").and_then(Value::as_str) {
                return Some(text.to_string());
            }
            if let Some(parts) = map.get("parts").and_then(Value::as_array) {
                return text_from_parts(parts);
            }
            if let Some(content) = map.get("content") {
                return text_from_value(content);
            }
            if let Some(message) = map.get("message") {
                return text_from_value(message);
            }
            None
        }
        _ => None,
    }
}

fn extract_chat_completions_text(provider: ProviderKind, value: &Value) -> AppResult<String> {
    let choices = value
        .get("choices")
        .and_then(Value::as_array)
        .ok_or_else(|| {
            AppError::Message(format!(
                "{} response did not include choices",
                provider.label()
            ))
        })?;
    let message = choices
        .first()
        .and_then(|choice| choice.get("message"))
        .ok_or_else(|| {
            AppError::Message(format!(
                "{} response did not include message content",
                provider.label()
            ))
        })?;
    let reasoning = message
        .get("reasoning_content")
        .or_else(|| message.get("reasoning"))
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let content = message
        .get("content")
        .and_then(text_from_value)
        .unwrap_or_default();
    if content.trim().is_empty() {
        return Err(provider_error(provider, "empty message content"));
    }
    if let Some(r) = reasoning {
        Ok(format!("<think>\n{r}\n</think>\n\n{content}"))
    } else {
        Ok(content)
    }
}

fn extract_gemini_text(value: &Value) -> AppResult<String> {
    let candidates = value
        .get("candidates")
        .and_then(Value::as_array)
        .ok_or_else(|| {
            AppError::Message("Gemini response did not include candidates".to_string())
        })?;
    let parts = candidates
        .first()
        .and_then(|candidate| candidate.get("content"))
        .and_then(|content| content.get("parts"))
        .and_then(Value::as_array)
        .ok_or_else(|| {
            AppError::Message("Gemini response did not include text parts".to_string())
        })?;
    let mut reasoning = String::new();
    let mut answer = String::new();
    for part in parts {
        let Some(text) = part.get("text").and_then(Value::as_str) else {
            continue;
        };
        if part.get("thought").and_then(Value::as_bool) == Some(true) {
            reasoning.push_str(text);
        } else {
            answer.push_str(text);
        }
    }
    if answer.trim().is_empty() {
        return Err(provider_error(ProviderKind::Gemini, "empty response"));
    }
    if !reasoning.trim().is_empty() {
        Ok(format!(
            "<think>\n{}\n</think>\n\n{}",
            reasoning.trim(),
            answer
        ))
    } else {
        Ok(answer)
    }
}

fn extract_anthropic_text(value: &Value) -> AppResult<String> {
    let content = value
        .get("content")
        .and_then(Value::as_array)
        .ok_or_else(|| {
            AppError::Message("Anthropic response did not include content".to_string())
        })?;
    let mut reasoning = String::new();
    let mut answer = String::new();
    for block in content {
        match block.get("type").and_then(Value::as_str) {
            Some("thinking") => {
                if let Some(t) = block.get("thinking").and_then(Value::as_str) {
                    reasoning.push_str(t);
                }
            }
            _ => {
                if let Some(t) = block.get("text").and_then(Value::as_str) {
                    answer.push_str(t);
                }
            }
        }
    }
    if answer.trim().is_empty() {
        return Err(provider_error(ProviderKind::Claude, "empty response"));
    }
    if !reasoning.trim().is_empty() {
        Ok(format!(
            "<think>\n{}\n</think>\n\n{}",
            reasoning.trim(),
            answer
        ))
    } else {
        Ok(answer)
    }
}

async fn post_json(
    provider: ProviderKind,
    url: &str,
    headers: HeaderMap,
    body: Value,
) -> AppResult<Value> {
    let response = client()
        .post(url)
        .headers(headers)
        .json(&body)
        .send()
        .await
        .map_err(|error| provider_error(provider, format!("request failed: {error}")))?;

    let status = response.status();
    let raw = response
        .text()
        .await
        .map_err(|error| provider_error(provider, format!("failed to read response: {error}")))?;

    if !status.is_success() {
        return Err(provider_error(
            provider,
            format!("HTTP {}: {}", status, clip_error_body(&raw)),
        ));
    }

    serde_json::from_str(&raw)
        .map_err(|error| provider_error(provider, format!("invalid JSON response: {error}")))
}

async fn get_json(provider: ProviderKind, url: &str, headers: HeaderMap) -> AppResult<Value> {
    let response = client()
        .get(url)
        .headers(headers)
        .send()
        .await
        .map_err(|error| provider_error(provider, format!("request failed: {error}")))?;

    let status = response.status();
    let raw = response
        .text()
        .await
        .map_err(|error| provider_error(provider, format!("failed to read response: {error}")))?;

    if !status.is_success() {
        return Err(provider_error(
            provider,
            format!("HTTP {}: {}", status, clip_error_body(&raw)),
        ));
    }

    serde_json::from_str(&raw)
        .map_err(|error| provider_error(provider, format!("invalid JSON response: {error}")))
}

async fn get_bytes(provider: ProviderKind, url: &str, headers: HeaderMap) -> AppResult<Vec<u8>> {
    let response = client()
        .get(url)
        .headers(headers)
        .send()
        .await
        .map_err(|error| provider_error(provider, format!("request failed: {error}")))?;

    let status = response.status();
    let bytes = response
        .bytes()
        .await
        .map_err(|error| provider_error(provider, format!("failed to read response: {error}")))?;

    if !status.is_success() {
        let raw = String::from_utf8_lossy(&bytes);
        return Err(provider_error(
            provider,
            format!("HTTP {}: {}", status, clip_error_body(&raw)),
        ));
    }

    Ok(bytes.to_vec())
}

fn clip_error_body(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.chars().count() > 360 {
        let short: String = trimmed.chars().take(360).collect();
        format!("{short}…")
    } else {
        trimmed.to_string()
    }
}

fn provider_key(secrets: &ProviderSecrets, provider: ProviderKind) -> Option<&str> {
    secrets.key_for(provider).filter(|k| !k.trim().is_empty())
}

fn build_auth_headers(provider: ProviderKind, api_key: Option<&str>) -> AppResult<HeaderMap> {
    let mut headers = HeaderMap::new();
    headers.insert(CONTENT_TYPE, HeaderValue::from_static("application/json"));

    match provider {
        ProviderKind::Gemini => {
            if let Some(key) = api_key {
                headers.insert("x-goog-api-key", header_value(key)?);
            }
        }
        ProviderKind::Claude => {
            if let Some(key) = api_key {
                headers.insert("x-api-key", header_value(key)?);
            }
            headers.insert("anthropic-version", HeaderValue::from_static("2023-06-01"));
        }
        ProviderKind::OpenRouter => {
            if let Some(key) = api_key {
                headers.insert(AUTHORIZATION, header_value(&format!("Bearer {key}"))?);
            }
            headers.insert(
                "HTTP-Referer",
                HeaderValue::from_static("https://github.com/Kivitas/AI-Chat"),
            );
            headers.insert("X-Title", HeaderValue::from_static("AI Chat"));
        }
        _ => {
            if let Some(key) = api_key {
                headers.insert(AUTHORIZATION, header_value(&format!("Bearer {key}"))?);
            }
        }
    }

    Ok(headers)
}

pub fn provider_models(
    enabled: bool,
    secrets: &ProviderSecrets,
    configs: &HashMap<String, ProviderConfig>,
) -> Vec<ModelRecord> {
    ProviderKind::ALL
        .into_iter()
        .flat_map(|provider| {
            provider.model_records(
                enabled,
                provider_key(secrets, provider).is_some(),
                configs.get(provider.id()),
            )
        })
        .collect()
}

pub fn provider_statuses(
    enabled: bool,
    secrets: &ProviderSecrets,
    configs: &HashMap<String, ProviderConfig>,
) -> Vec<ProviderStatusRecord> {
    ProviderKind::ALL
        .into_iter()
        .map(|provider| {
            provider.status_record(
                enabled,
                provider_key(secrets, provider).is_some(),
                configs.get(provider.id()),
            )
        })
        .collect()
}

pub fn preferred_provider_kind(
    secrets: &ProviderSecrets,
    configs: &HashMap<String, ProviderConfig>,
) -> Option<ProviderKind> {
    ProviderKind::ALL.into_iter().find(|provider| {
        let cfg = configs.get(provider.id());
        provider.is_enabled(cfg)
            && provider.is_configured(cfg, provider_key(secrets, *provider).is_some())
    })
}

/// Returns the first provider that can generate images and is configured.
pub fn preferred_image_provider(
    secrets: &ProviderSecrets,
    configs: &HashMap<String, ProviderConfig>,
) -> Option<ProviderKind> {
    [
        ProviderKind::OpenAI,
        ProviderKind::Gemini,
        ProviderKind::Custom,
    ]
    .into_iter()
    .find(|provider| {
        let cfg = configs.get(provider.id());
        provider.is_enabled(cfg)
            && provider.is_configured(cfg, provider_key(secrets, *provider).is_some())
    })
}

/// Returns the first provider that can generate videos and is configured.
pub fn preferred_video_provider(
    secrets: &ProviderSecrets,
    configs: &HashMap<String, ProviderConfig>,
) -> Option<ProviderKind> {
    [ProviderKind::OpenAI, ProviderKind::Custom]
        .into_iter()
        .find(|provider| {
            let cfg = configs.get(provider.id());
            provider.is_enabled(cfg)
                && provider.is_configured(cfg, provider_key(secrets, *provider).is_some())
        })
}

/// Returns the first provider that can generate audio/TTS and is configured.
pub fn preferred_audio_provider(
    secrets: &ProviderSecrets,
    configs: &HashMap<String, ProviderConfig>,
) -> Option<ProviderKind> {
    [ProviderKind::OpenAI, ProviderKind::Custom]
        .into_iter()
        .find(|provider| {
            let cfg = configs.get(provider.id());
            provider.is_enabled(cfg)
                && provider.is_configured(cfg, provider_key(secrets, *provider).is_some())
        })
}

/// Build OpenAI-compatible multi-turn `messages` array.
pub fn build_openai_messages(
    system_prompt: &str,
    turns: &[ChatTurn],
    user_prompt: &str,
) -> Vec<Value> {
    let mut messages = Vec::with_capacity(turns.len() + 2);
    if !system_prompt.trim().is_empty() {
        messages.push(json!({ "role": "system", "content": system_prompt }));
    }
    for turn in turns {
        let role = match turn.role.as_str() {
            "assistant" => "assistant",
            "system" => "system",
            _ => "user",
        };
        let content = turn.content.trim();
        if !content.is_empty() {
            messages.push(json!({ "role": role, "content": content }));
        }
    }
    if !user_prompt.trim().is_empty() {
        messages.push(json!({ "role": "user", "content": user_prompt.trim() }));
    }
    messages
}

/// Build alternating Anthropic `messages` array (must start with `user`, no consecutive same roles).
pub fn build_anthropic_messages(turns: &[ChatTurn], user_prompt: &str) -> Vec<Value> {
    let mut merged: Vec<(String, String)> = Vec::new();
    let push_turn = |merged: &mut Vec<(String, String)>, role: &str, content: &str| {
        let text = content.trim();
        if text.is_empty() {
            return;
        }
        if let Some(last) = merged.last_mut() {
            if last.0 == role {
                last.1.push_str("\n\n");
                last.1.push_str(text);
                return;
            }
        }
        merged.push((role.to_string(), text.to_string()));
    };

    for turn in turns {
        let role = if turn.role == "assistant" {
            "assistant"
        } else {
            "user"
        };
        push_turn(&mut merged, role, &turn.content);
    }
    push_turn(&mut merged, "user", user_prompt);

    if let Some(first) = merged.first() {
        if first.0 != "user" {
            merged.remove(0);
        }
    }

    merged
        .into_iter()
        .map(|(role, content)| json!({ "role": role, "content": content }))
        .collect()
}

/// Build Gemini `contents` array (`user` / `model` roles, merged when adjacent).
pub fn build_gemini_contents(turns: &[ChatTurn], user_prompt: &str) -> Vec<Value> {
    let mut merged: Vec<(String, String)> = Vec::new();
    let push_turn = |merged: &mut Vec<(String, String)>, role: &str, content: &str| {
        let text = content.trim();
        if text.is_empty() {
            return;
        }
        if let Some(last) = merged.last_mut() {
            if last.0 == role {
                last.1.push_str("\n\n");
                last.1.push_str(text);
                return;
            }
        }
        merged.push((role.to_string(), text.to_string()));
    };

    for turn in turns {
        let role = if turn.role == "assistant" {
            "model"
        } else {
            "user"
        };
        push_turn(&mut merged, role, &turn.content);
    }
    push_turn(&mut merged, "user", user_prompt);

    merged
        .into_iter()
        .map(|(role, text)| json!({ "role": role, "parts": [{ "text": text }] }))
        .collect()
}

pub struct ProviderRequest<'a> {
    pub provider: ProviderKind,
    pub model: Option<&'a str>,
    pub secrets: &'a ProviderSecrets,
    pub config: Option<&'a ProviderConfig>,
    pub system_prompt: &'a str,
    pub turns: &'a [ChatTurn],
    pub user_prompt: &'a str,
    pub max_tokens: u32,
    pub temperature: f32,
}

fn resolve_request_credentials(
    provider: ProviderKind,
    secrets: &ProviderSecrets,
    config: Option<&ProviderConfig>,
    model_override: Option<&str>,
) -> AppResult<(String, Option<String>, String)> {
    let api_key = provider_key(secrets, provider).map(ToString::to_string);
    if provider.requires_key() && api_key.is_none() {
        return Err(provider_error(provider, "no API key is saved"));
    }
    let base_url = provider.resolved_base_url(config);
    if base_url.is_empty() {
        return Err(provider_error(
            provider,
            "base URL is not configured for this provider",
        ));
    }
    let model = model_override
        .map(str::trim)
        .filter(|m| !m.is_empty())
        .map(ToString::to_string)
        .unwrap_or_else(|| provider.resolved_default_model(config));
    Ok((base_url, api_key, model))
}

pub async fn generate_provider_reply(req: &ProviderRequest<'_>) -> AppResult<String> {
    let (base_url, api_key, model) =
        resolve_request_credentials(req.provider, req.secrets, req.config, req.model)?;
    let headers = build_auth_headers(req.provider, api_key.as_deref())?;

    match req.provider {
        ProviderKind::Gemini => {
            let body = json!({
                "system_instruction": {
                    "parts": [{ "text": req.system_prompt }]
                },
                "contents": build_gemini_contents(req.turns, req.user_prompt),
                "generationConfig": {
                    "temperature": req.temperature,
                    "maxOutputTokens": req.max_tokens
                }
            });
            let url = format!("{base_url}/models/{model}:generateContent");
            let response = post_json(req.provider, &url, headers, body).await?;
            extract_gemini_text(&response)
        }
        ProviderKind::Claude => {
            let body = json!({
                "model": model,
                "max_tokens": req.max_tokens,
                "temperature": req.temperature,
                "system": req.system_prompt,
                "messages": build_anthropic_messages(req.turns, req.user_prompt)
            });
            let url = format!("{base_url}/messages");
            let response = post_json(req.provider, &url, headers, body).await?;
            extract_anthropic_text(&response)
        }
        _ => {
            let mut body = json!({
                "model": model,
                "messages": build_openai_messages(req.system_prompt, req.turns, req.user_prompt),
            });
            if req.provider == ProviderKind::OpenAI {
                body["max_completion_tokens"] = json!(req.max_tokens);
                body["store"] = json!(false);
                if !is_openai_reasoning_model(&model) {
                    body["temperature"] = json!(req.temperature);
                }
            } else {
                body["max_tokens"] = json!(req.max_tokens);
                body["temperature"] = json!(req.temperature);
            }
            let url = chat_completions_url(&base_url);
            let response = post_json(req.provider, &url, headers, body).await?;
            extract_chat_completions_text(req.provider, &response)
        }
    }
}

#[derive(Default)]
struct StreamAccumulator {
    reasoning_open: bool,
    reasoning_text: String,
    answer_text: String,
}

impl StreamAccumulator {
    fn push_reasoning(&mut self, delta: &str) {
        if delta.is_empty() {
            return;
        }
        if !self.reasoning_open {
            self.reasoning_open = true;
        }
        self.reasoning_text.push_str(delta);
    }

    fn push_answer(&mut self, delta: &str) {
        if delta.is_empty() {
            return;
        }
        self.answer_text.push_str(delta);
    }

    fn snapshot(&self) -> String {
        if self.reasoning_text.trim().is_empty() {
            return self.answer_text.clone();
        }
        if self.answer_text.is_empty() {
            format!("<think>\n{}\n</think>", self.reasoning_text)
        } else {
            format!(
                "<think>\n{}\n</think>\n\n{}",
                self.reasoning_text, self.answer_text
            )
        }
    }

    fn has_content(&self) -> bool {
        !self.answer_text.trim().is_empty() || !self.reasoning_text.trim().is_empty()
    }
}

#[derive(Debug, Default)]
enum SseDelta {
    #[default]
    None,
    Answer(String),
    Reasoning(String),
    Both {
        reasoning: String,
        answer: String,
    },
}

/// Drain complete SSE `data:` lines from `buf`, emitting accumulated partial text.
fn drain_sse_lines(
    buf: &mut String,
    acc: &mut StreamAccumulator,
    flush: bool,
    extract: &impl Fn(&Value) -> SseDelta,
    on_partial: &impl Fn(String),
) {
    loop {
        let next_nl = buf.find('\n');
        let raw_line = if let Some(nl) = next_nl {
            let line = buf[..nl].trim_end_matches('\r').to_string();
            buf.drain(..=nl);
            line
        } else if flush && !buf.trim().is_empty() {
            let line = buf.trim_end_matches('\r').to_string();
            buf.clear();
            line
        } else {
            break;
        };

        let trimmed = raw_line.trim();
        if trimmed.is_empty() || trimmed.starts_with(':') {
            continue;
        }
        let Some(after_prefix) = trimmed.strip_prefix("data:") else {
            continue;
        };
        let data = after_prefix.trim_start();
        if data.is_empty() || data == "[DONE]" {
            continue;
        }
        let Ok(value) = serde_json::from_str::<Value>(data) else {
            continue;
        };
        match extract(&value) {
            SseDelta::None => continue,
            SseDelta::Answer(delta) => acc.push_answer(&delta),
            SseDelta::Reasoning(delta) => acc.push_reasoning(&delta),
            SseDelta::Both { reasoning, answer } => {
                acc.push_reasoning(&reasoning);
                acc.push_answer(&answer);
            }
        }
        if acc.has_content() {
            on_partial(acc.snapshot());
        }
    }
}

/// Streaming variant of `generate_provider_reply`. Supports all providers, reasoning deltas,
/// and cooperative cancellation via `cancel_flag`.
pub async fn generate_provider_reply_streaming<F: Fn(String)>(
    req: &ProviderRequest<'_>,
    cancel_flag: Option<&AtomicBool>,
    on_partial: F,
) -> AppResult<String> {
    let (base_url, api_key, model) =
        resolve_request_credentials(req.provider, req.secrets, req.config, req.model)?;
    let headers = build_auth_headers(req.provider, api_key.as_deref())?;

    let (url, body) = match req.provider {
        ProviderKind::Gemini => {
            let body = json!({
                "system_instruction": { "parts": [{ "text": req.system_prompt }] },
                "contents": build_gemini_contents(req.turns, req.user_prompt),
                "generationConfig": {
                    "temperature": req.temperature,
                    "maxOutputTokens": req.max_tokens
                }
            });
            let url = format!("{base_url}/models/{model}:streamGenerateContent?alt=sse");
            (url, body)
        }
        ProviderKind::Claude => {
            let body = json!({
                "model": model,
                "max_tokens": req.max_tokens,
                "temperature": req.temperature,
                "system": req.system_prompt,
                "messages": build_anthropic_messages(req.turns, req.user_prompt),
                "stream": true
            });
            (format!("{base_url}/messages"), body)
        }
        _ => {
            let mut body = json!({
                "model": model,
                "messages": build_openai_messages(req.system_prompt, req.turns, req.user_prompt),
                "stream": true
            });
            if req.provider == ProviderKind::OpenAI {
                body["max_completion_tokens"] = json!(req.max_tokens);
                body["store"] = json!(false);
                if !is_openai_reasoning_model(&model) {
                    body["temperature"] = json!(req.temperature);
                }
            } else {
                body["max_tokens"] = json!(req.max_tokens);
                body["temperature"] = json!(req.temperature);
            }
            (chat_completions_url(&base_url), body)
        }
    };

    let mut response = client()
        .post(&url)
        .headers(headers)
        .json(&body)
        .send()
        .await
        .map_err(|e| provider_error(req.provider, format!("request failed: {e}")))?;

    let status = response.status();
    if !status.is_success() {
        let raw = response.bytes().await.unwrap_or_default();
        return Err(provider_error(
            req.provider,
            format!(
                "HTTP {}: {}",
                status,
                clip_error_body(&String::from_utf8_lossy(&raw))
            ),
        ));
    }

    let mut buf = String::new();
    let mut acc = StreamAccumulator::default();
    let provider = req.provider;

    let extract = move |v: &Value| -> SseDelta {
        match provider {
            ProviderKind::Gemini => {
                let Some(parts) = v
                    .get("candidates")
                    .and_then(Value::as_array)
                    .and_then(|c| c.first())
                    .and_then(|c| c.get("content"))
                    .and_then(|c| c.get("parts"))
                    .and_then(Value::as_array)
                else {
                    return SseDelta::None;
                };
                let mut reasoning = String::new();
                let mut answer = String::new();
                for part in parts {
                    let Some(t) = part.get("text").and_then(Value::as_str) else {
                        continue;
                    };
                    if part.get("thought").and_then(Value::as_bool) == Some(true) {
                        reasoning.push_str(t);
                    } else {
                        answer.push_str(t);
                    }
                }
                match (reasoning.is_empty(), answer.is_empty()) {
                    (true, true) => SseDelta::None,
                    (false, true) => SseDelta::Reasoning(reasoning),
                    (true, false) => SseDelta::Answer(answer),
                    (false, false) => SseDelta::Both { reasoning, answer },
                }
            }
            ProviderKind::Claude => {
                if v.get("type").and_then(Value::as_str) != Some("content_block_delta") {
                    return SseDelta::None;
                }
                let Some(delta) = v.get("delta") else {
                    return SseDelta::None;
                };
                match delta.get("type").and_then(Value::as_str) {
                    Some("thinking_delta") => delta
                        .get("thinking")
                        .and_then(Value::as_str)
                        .map(|s| SseDelta::Reasoning(s.to_string()))
                        .unwrap_or(SseDelta::None),
                    _ => delta
                        .get("text")
                        .and_then(Value::as_str)
                        .map(|s| SseDelta::Answer(s.to_string()))
                        .unwrap_or(SseDelta::None),
                }
            }
            _ => {
                let Some(delta) = v
                    .get("choices")
                    .and_then(Value::as_array)
                    .and_then(|c| c.first())
                    .and_then(|c| c.get("delta"))
                else {
                    return SseDelta::None;
                };
                let reasoning = delta
                    .get("reasoning_content")
                    .or_else(|| delta.get("reasoning"))
                    .and_then(Value::as_str)
                    .unwrap_or("");
                let answer = delta.get("content").and_then(Value::as_str).unwrap_or("");
                match (reasoning.is_empty(), answer.is_empty()) {
                    (true, true) => SseDelta::None,
                    (false, true) => SseDelta::Reasoning(reasoning.to_string()),
                    (true, false) => SseDelta::Answer(answer.to_string()),
                    (false, false) => SseDelta::Both {
                        reasoning: reasoning.to_string(),
                        answer: answer.to_string(),
                    },
                }
            }
        }
    };

    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|e| provider_error(req.provider, format!("stream read error: {e}")))?
    {
        if let Some(flag) = cancel_flag {
            if flag.load(Ordering::Relaxed) {
                if acc.has_content() {
                    return Ok(acc.snapshot());
                }
                return Err(AppError::Message("Generation stopped by user.".to_string()));
            }
        }
        buf.push_str(&String::from_utf8_lossy(&chunk));
        drain_sse_lines(&mut buf, &mut acc, false, &extract, &on_partial);
    }
    drain_sse_lines(&mut buf, &mut acc, true, &extract, &on_partial);

    if acc.has_content() {
        Ok(acc.snapshot())
    } else {
        Err(provider_error(req.provider, "empty streaming response"))
    }
}

/// Fetch live models from a provider's `/models` endpoint.
pub async fn fetch_provider_models(
    provider: ProviderKind,
    secrets: &ProviderSecrets,
    config: Option<&ProviderConfig>,
    base_url_override: Option<&str>,
    api_key_override: Option<&str>,
) -> AppResult<Vec<ProviderModelInfo>> {
    let effective_key = api_key_override
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .or_else(|| provider_key(secrets, provider));
    if provider.requires_key() && effective_key.is_none() {
        return Err(provider_error(
            provider,
            "add an API key first to fetch models",
        ));
    }

    let base_url = base_url_override
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.trim_end_matches('/').to_string())
        .unwrap_or_else(|| provider.resolved_base_url(config));
    if base_url.is_empty() {
        return Err(provider_error(
            provider,
            "enter a base URL before fetching models",
        ));
    }

    let headers = build_auth_headers(provider, effective_key)?;
    let url = models_url(provider, &base_url);
    let payload = get_json(provider, &url, headers).await?;

    let mut models: Vec<ProviderModelInfo> = match provider {
        ProviderKind::Gemini => payload
            .get("models")
            .and_then(Value::as_array)
            .into_iter()
            .flatten()
            .filter_map(|item| {
                let supports_chat = item
                    .get("supportedGenerationMethods")
                    .and_then(Value::as_array)
                    .map(|methods| {
                        methods
                            .iter()
                            .any(|m| m.as_str() == Some("generateContent"))
                    })
                    .unwrap_or(true);
                if !supports_chat {
                    return None;
                }
                let raw_name = item.get("name").and_then(Value::as_str)?;
                let id = raw_name
                    .strip_prefix("models/")
                    .unwrap_or(raw_name)
                    .to_string();
                let label = item
                    .get("displayName")
                    .and_then(Value::as_str)
                    .map(ToString::to_string);
                let context_length = item.get("inputTokenLimit").and_then(Value::as_u64);
                Some(ProviderModelInfo {
                    id,
                    label,
                    context_length,
                })
            })
            .collect(),
        ProviderKind::Claude => payload
            .get("data")
            .and_then(Value::as_array)
            .into_iter()
            .flatten()
            .filter_map(|item| {
                let id = item.get("id").and_then(Value::as_str)?.to_string();
                let label = item
                    .get("display_name")
                    .and_then(Value::as_str)
                    .map(ToString::to_string);
                Some(ProviderModelInfo {
                    id,
                    label,
                    context_length: None,
                })
            })
            .collect(),
        _ => payload
            .get("data")
            .and_then(Value::as_array)
            .into_iter()
            .flatten()
            .filter_map(|item| {
                let id = item.get("id").and_then(Value::as_str)?.to_string();
                let label = item
                    .get("name")
                    .and_then(Value::as_str)
                    .filter(|name| *name != id)
                    .map(ToString::to_string);
                let context_length = item
                    .get("context_length")
                    .or_else(|| item.get("context_window"))
                    .and_then(Value::as_u64);
                Some(ProviderModelInfo {
                    id,
                    label,
                    context_length,
                })
            })
            .collect(),
    };

    models.sort_by(|a, b| a.id.cmp(&b.id));
    models.dedup_by(|a, b| a.id == b.id);
    Ok(models)
}

/// Quick connection test against a provider (uses `/models` first to avoid spending tokens).
pub async fn test_provider_connection(
    provider: ProviderKind,
    secrets: &ProviderSecrets,
    config: Option<&ProviderConfig>,
    base_url_override: Option<&str>,
    api_key_override: Option<&str>,
    model_override: Option<&str>,
) -> ProviderTestResult {
    let started = Instant::now();
    let model = model_override
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToString::to_string)
        .unwrap_or_else(|| provider.resolved_default_model(config));

    match fetch_provider_models(
        provider,
        secrets,
        config,
        base_url_override,
        api_key_override,
    )
    .await
    {
        Ok(models) => ProviderTestResult {
            ok: true,
            provider_id: provider.id().to_string(),
            model,
            latency_ms: started.elapsed().as_millis() as u64,
            message: format!(
                "Connected successfully ({} model{} found).",
                models.len(),
                if models.len() == 1 { "" } else { "s" }
            ),
        },
        Err(error) => ProviderTestResult {
            ok: false,
            provider_id: provider.id().to_string(),
            model,
            latency_ms: started.elapsed().as_millis() as u64,
            message: error.to_string(),
        },
    }
}

/// Generate an image via a cloud or OpenAI-compatible provider API.
/// Returns `(raw_bytes, extension, model_used)`.
pub async fn generate_provider_image(
    provider: ProviderKind,
    secrets: &ProviderSecrets,
    config: Option<&ProviderConfig>,
    prompt: &str,
    options: &MediaGenerationOptions,
) -> AppResult<(Vec<u8>, String, String)> {
    match provider {
        ProviderKind::OpenAI | ProviderKind::Custom => {
            let api_key = provider_key(secrets, provider);
            if provider.requires_key() && api_key.is_none() {
                return Err(provider_error(provider, "no API key is saved"));
            }
            let base_url = provider.resolved_base_url(config);
            if base_url.is_empty() {
                return Err(provider_error(provider, "base URL is not configured"));
            }
            let headers = build_auth_headers(provider, api_key)?;
            let model = options
                .model
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or("gpt-image-1")
                .to_string();
            let size = options
                .size
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or("1024x1024");
            let quality = options
                .quality
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or("medium");
            let format = match options
                .format
                .as_deref()
                .unwrap_or("png")
                .to_ascii_lowercase()
                .as_str()
            {
                "jpeg" | "jpg" => "jpeg",
                "webp" => "webp",
                _ => "png",
            };

            let mut body = json!({
                "model": model,
                "prompt": prompt,
                "n": 1,
                "size": size,
            });
            if provider == ProviderKind::OpenAI || model.starts_with("gpt-image") {
                body["quality"] = json!(quality);
                body["output_format"] = json!(format);
            } else {
                body["response_format"] = json!("b64_json");
            }

            let response = post_json(
                provider,
                &format!("{base_url}/images/generations"),
                headers,
                body,
            )
            .await?;
            if let Some(b64) = response
                .get("data")
                .and_then(|d| d.as_array())
                .and_then(|arr| arr.first())
                .and_then(|item| item.get("b64_json"))
                .and_then(|v| v.as_str())
            {
                let bytes = STANDARD.decode(b64).map_err(|error| {
                    provider_error(provider, format!("failed to decode image bytes: {error}"))
                })?;
                return Ok((bytes, format.to_string(), model));
            }

            let url = response
                .get("data")
                .and_then(|d| d.as_array())
                .and_then(|arr| arr.first())
                .and_then(|item| item.get("url"))
                .and_then(|v| v.as_str())
                .ok_or_else(|| provider_error(provider, "response did not include image data"))?;
            let bytes = get_bytes(provider, url, HeaderMap::new()).await?;
            Ok((bytes, format.to_string(), model))
        }
        ProviderKind::Gemini => {
            let api_key = provider_key(secrets, provider)
                .ok_or_else(|| provider_error(provider, "no API key is saved"))?;
            let base_url = provider.resolved_base_url(config);
            let headers = build_auth_headers(provider, Some(api_key))?;
            let model = options
                .model
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or("imagen-3.0-generate-002")
                .to_string();
            let aspect = match options.size.as_deref().unwrap_or("1024x1024") {
                "1536x1024" => "3:2",
                "1024x1536" => "2:3",
                "16:9" | "1280x720" => "16:9",
                "9:16" | "720x1280" => "9:16",
                _ => "1:1",
            };
            let body = json!({
                "instances": [{ "prompt": prompt }],
                "parameters": {
                    "sampleCount": 1,
                    "aspectRatio": aspect,
                }
            });
            let url = format!("{base_url}/models/{model}:predict");
            let response = post_json(provider, &url, headers, body).await?;
            let b64 = response
                .get("predictions")
                .and_then(Value::as_array)
                .and_then(|arr| arr.first())
                .and_then(|item| item.get("bytesBase64Encoded"))
                .and_then(Value::as_str)
                .ok_or_else(|| {
                    provider_error(provider, "response did not include image prediction data")
                })?;
            let bytes = STANDARD.decode(b64).map_err(|error| {
                provider_error(provider, format!("failed to decode image bytes: {error}"))
            })?;
            Ok((bytes, "png".to_string(), model))
        }
        _ => Err(provider_error(
            provider,
            "image generation is not supported for this provider",
        )),
    }
}

/// Generate a video via OpenAI Sora or a compatible Custom endpoint.
/// Returns `(raw_mp4_bytes, extension, model_used)`.
pub async fn generate_provider_video<F>(
    provider: ProviderKind,
    secrets: &ProviderSecrets,
    config: Option<&ProviderConfig>,
    prompt: &str,
    options: &MediaGenerationOptions,
    mut on_progress: F,
) -> AppResult<(Vec<u8>, String, String)>
where
    F: FnMut(String, Option<u64>),
{
    match provider {
        ProviderKind::OpenAI | ProviderKind::Custom => {
            let api_key = provider_key(secrets, provider);
            if provider.requires_key() && api_key.is_none() {
                return Err(provider_error(provider, "no API key is saved"));
            }
            let base_url = provider.resolved_base_url(config);
            if base_url.is_empty() {
                return Err(provider_error(provider, "base URL is not configured"));
            }
            let headers = build_auth_headers(provider, api_key)?;
            let model = options
                .model
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or("sora-2")
                .to_string();
            let size = options
                .size
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or("1280x720");
            let seconds = options.duration_seconds.unwrap_or(4).clamp(2, 20);

            let body = json!({
                "model": model,
                "prompt": prompt,
                "size": size,
                "seconds": seconds.to_string(),
            });
            let mut video = post_json(
                provider,
                &format!("{base_url}/videos"),
                headers.clone(),
                body,
            )
            .await?;
            let video_id = video
                .get("id")
                .and_then(Value::as_str)
                .ok_or_else(|| provider_error(provider, "response did not include video id"))?
                .to_string();
            let mut status = video
                .get("status")
                .and_then(Value::as_str)
                .unwrap_or("queued")
                .to_string();
            let mut progress = video
                .get("progress")
                .and_then(Value::as_f64)
                .map(|value| value.round().clamp(0.0, 100.0) as u64);
            on_progress(status.clone(), progress);

            for _ in 0..180 {
                if status != "queued" && status != "in_progress" {
                    break;
                }
                tokio::time::sleep(Duration::from_secs(5)).await;
                video = get_json(
                    provider,
                    &format!("{base_url}/videos/{video_id}"),
                    headers.clone(),
                )
                .await?;
                status = video
                    .get("status")
                    .and_then(Value::as_str)
                    .unwrap_or("in_progress")
                    .to_string();
                progress = video
                    .get("progress")
                    .and_then(Value::as_f64)
                    .map(|value| value.round().clamp(0.0, 100.0) as u64);
                on_progress(status.clone(), progress);
            }

            if status == "completed" {
                let bytes = get_bytes(
                    provider,
                    &format!("{base_url}/videos/{video_id}/content?variant=video"),
                    headers,
                )
                .await?;
                return Ok((bytes, "mp4".to_string(), model));
            }

            if status == "failed" {
                let message = video
                    .get("error")
                    .and_then(|error| error.get("message"))
                    .and_then(Value::as_str)
                    .unwrap_or("video generation failed");
                return Err(provider_error(provider, message));
            }

            Err(provider_error(
                provider,
                "video generation timed out before completion",
            ))
        }
        _ => Err(provider_error(
            provider,
            "video generation is not supported for this provider",
        )),
    }
}

/// Generate speech/audio (TTS) via OpenAI or an OpenAI-compatible `/audio/speech` endpoint.
/// Returns `(raw_audio_bytes, format_extension, model_used)`.
pub async fn generate_provider_audio(
    provider: ProviderKind,
    secrets: &ProviderSecrets,
    config: Option<&ProviderConfig>,
    text: &str,
    options: &MediaGenerationOptions,
) -> AppResult<(Vec<u8>, String, String)> {
    match provider {
        ProviderKind::OpenAI | ProviderKind::Custom => {
            let api_key = provider_key(secrets, provider);
            if provider.requires_key() && api_key.is_none() {
                return Err(provider_error(provider, "no API key is saved"));
            }
            let base_url = provider.resolved_base_url(config);
            if base_url.is_empty() {
                return Err(provider_error(provider, "base URL is not configured"));
            }
            let headers = build_auth_headers(provider, api_key)?;
            let model = options
                .model
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or("gpt-4o-mini-tts")
                .to_string();
            let voice = options
                .voice
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or("alloy");
            let format = match options
                .format
                .as_deref()
                .unwrap_or("mp3")
                .to_ascii_lowercase()
                .as_str()
            {
                "wav" => "wav",
                "opus" => "opus",
                "flac" => "flac",
                "aac" => "aac",
                _ => "mp3",
            };
            let speed = options.speed.unwrap_or(1.0).clamp(0.25, 4.0);
            let body = json!({
                "model": model,
                "input": text,
                "voice": voice,
                "response_format": format,
                "speed": speed,
            });
            let url = format!("{base_url}/audio/speech");
            let response = client()
                .post(&url)
                .headers(headers)
                .json(&body)
                .send()
                .await
                .map_err(|e| provider_error(provider, format!("audio request failed: {e}")))?;

            let status = response.status();
            let bytes = response
                .bytes()
                .await
                .map_err(|e| provider_error(provider, format!("failed to read audio: {e}")))?;
            if !status.is_success() {
                return Err(provider_error(
                    provider,
                    format!(
                        "HTTP {}: {}",
                        status,
                        clip_error_body(&String::from_utf8_lossy(&bytes))
                    ),
                ));
            }
            Ok((bytes.to_vec(), format.to_string(), model))
        }
        _ => Err(provider_error(
            provider,
            "audio generation is not supported for this provider",
        )),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_legacy_and_explicit_provider_model_ids() {
        assert_eq!(
            parse_provider_model_id("provider:openai"),
            Some((ProviderKind::OpenAI, None))
        );
        assert_eq!(
            parse_provider_model_id("provider:openai:gpt-4.1-mini"),
            Some((ProviderKind::OpenAI, Some("gpt-4.1-mini".to_string())))
        );
        assert_eq!(
            parse_provider_model_id("provider:openrouter:deepseek/deepseek-r1"),
            Some((
                ProviderKind::OpenRouter,
                Some("deepseek/deepseek-r1".to_string())
            ))
        );
        assert_eq!(
            parse_provider_model_id("provider:ollama:qwen2.5-coder:7b"),
            Some((ProviderKind::Ollama, Some("qwen2.5-coder:7b".to_string())))
        );
        assert_eq!(parse_provider_model_id("abc123local"), None);
    }

    #[test]
    fn detects_openai_reasoning_models() {
        assert!(is_openai_reasoning_model("o3"));
        assert!(is_openai_reasoning_model("o4-mini"));
        assert!(is_openai_reasoning_model("o1-preview"));
        assert!(is_openai_reasoning_model("gpt-5-mini"));
        assert!(!is_openai_reasoning_model("gpt-4.1"));
        assert!(!is_openai_reasoning_model("gpt-4o-mini"));
    }

    #[test]
    fn builds_alternating_anthropic_messages() {
        let turns = vec![
            ChatTurn {
                role: "assistant".into(),
                content: "orphan".into(),
            },
            ChatTurn {
                role: "user".into(),
                content: "hi".into(),
            },
            ChatTurn {
                role: "user".into(),
                content: "still me".into(),
            },
            ChatTurn {
                role: "assistant".into(),
                content: "hello".into(),
            },
        ];
        let msgs = build_anthropic_messages(&turns, "how are you?");
        assert_eq!(msgs.len(), 3);
        assert_eq!(msgs[0]["role"], "user");
        assert_eq!(msgs[0]["content"], "hi\n\nstill me");
        assert_eq!(msgs[1]["role"], "assistant");
        assert_eq!(msgs[2]["role"], "user");
        assert_eq!(msgs[2]["content"], "how are you?");
    }

    #[test]
    fn drains_sse_with_and_without_space_and_flushes_tail() {
        let mut buf = "data:{\"choices\":[{\"delta\":{\"content\":\"Hel\"}}]}\ndata: {\"choices\":[{\"delta\":{\"content\":\"lo\"}}]}".to_string();
        let mut acc = StreamAccumulator::default();
        let seen = std::cell::RefCell::new(Vec::new());
        drain_sse_lines(
            &mut buf,
            &mut acc,
            true,
            &|v| {
                v.get("choices")
                    .and_then(Value::as_array)
                    .and_then(|c| c.first())
                    .and_then(|c| c.get("delta"))
                    .and_then(|d| d.get("content"))
                    .and_then(Value::as_str)
                    .map(|s| SseDelta::Answer(s.to_string()))
                    .unwrap_or(SseDelta::None)
            },
            &|s| seen.borrow_mut().push(s),
        );
        assert_eq!(acc.snapshot(), "Hello");
        assert_eq!(seen.borrow().len(), 2);
    }

    #[test]
    fn wraps_reasoning_deltas_in_think_tags() {
        let mut acc = StreamAccumulator::default();
        acc.push_reasoning("step 1");
        assert_eq!(acc.snapshot(), "<think>\nstep 1\n</think>");
        acc.push_answer("42");
        assert_eq!(acc.snapshot(), "<think>\nstep 1\n</think>\n\n42");
    }

    #[test]
    fn emits_multiple_models_per_provider() {
        let mut secrets = ProviderSecrets::default();
        secrets.set_key(ProviderKind::OpenAI, Some("sk-test".into()));
        let mut configs = HashMap::new();
        configs.insert(
            "openai".to_string(),
            ProviderConfig {
                enabled: Some(true),
                base_url: None,
                default_model: Some("gpt-4.1".into()),
                enabled_models: vec!["o4-mini".into(), "gpt-4.1-mini".into()],
                cached_models: vec![],
            },
        );
        let models = provider_models(true, &secrets, &configs);
        assert_eq!(models.len(), 3);
        assert_eq!(models[0].id, "provider:openai:gpt-4.1");
        assert_eq!(models[1].id, "provider:openai:o4-mini");
        assert_eq!(models[2].id, "provider:openai:gpt-4.1-mini");
    }
}
