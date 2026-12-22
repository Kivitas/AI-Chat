import {
  Check,
  CheckCircle2,
  ChevronDown,
  Cloud,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  Server,
  Trash2,
  Wrench,
  XCircle,
  Zap,
} from "lucide-react";
import { useMemo, useState } from "react";
import type {
  ProviderConfig,
  ProviderId,
  ProviderModelInfo,
  ProviderStatus,
  ProviderTestResult,
} from "../types";
import { PROVIDER_KEY_FIELDS } from "../lib/constants";
import type { ProviderKeyField } from "../lib/constants";
import { backend } from "../lib/backend";
import { errMsg } from "../lib/utils";

type CategoryFilter = "all" | "cloud" | "local_server" | "custom";

interface ProvidersViewProps {
  providers: ProviderStatus[];
  remoteProvidersEnabled: boolean;
  onToggleRemoteProviders: (next: boolean) => void;
  providerDraft: Record<ProviderKeyField, string>;
  providerTouched: Record<ProviderKeyField, boolean>;
  providerVisibility: Record<ProviderKeyField, boolean>;
  providerConfigsDraft: Record<string, ProviderConfig>;
  onChangeKey: (field: ProviderKeyField, value: string) => void;
  onClearKey: (field: ProviderKeyField) => void;
  onToggleKeyVisibility: (field: ProviderKeyField) => void;
  onUpdateProviderConfig: (providerId: ProviderId, patch: Partial<ProviderConfig>) => void;
  onSave: () => void;
  saving: boolean;
  technicalMode: boolean;
  setToast: (msg: string) => void;
}

export function ProvidersView({
  providers,
  remoteProvidersEnabled,
  onToggleRemoteProviders,
  providerDraft,
  providerTouched,
  providerVisibility,
  providerConfigsDraft,
  onChangeKey,
  onClearKey,
  onToggleKeyVisibility,
  onUpdateProviderConfig,
  onSave,
  saving,
  technicalMode,
  setToast,
}: ProvidersViewProps) {
  const [filter, setFilter] = useState<CategoryFilter>("all");
  const [expandedId, setExpandedId] = useState<ProviderId | null>("openai");
  const [fetchingId, setFetchingId] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, ProviderTestResult>>({});
  const [fetchedModels, setFetchedModels] = useState<Record<string, ProviderModelInfo[]>>({});
  const [modelSearch, setModelSearch] = useState<Record<string, string>>({});
  const [customModelInput, setCustomModelInput] = useState<Record<string, string>>({});

  const visibleProviders = useMemo(() => {
    if (filter === "all") return providers;
    return providers.filter((p) => p.category === filter);
  }, [providers, filter]);

  const activeCount = providers.filter((p) => p.available).length;
  const totalEnabledModels = useMemo(() => {
    return providers.reduce((sum, p) => {
      if (!p.available) return sum;
      const draft = providerConfigsDraft[p.id];
      const enabled = draft?.enabledModels?.length ? draft.enabledModels : p.enabledModels;
      return sum + Math.max(enabled.length, 1);
    }, 0);
  }, [providers, providerConfigsDraft]);

  function getEffectiveConfig(status: ProviderStatus): ProviderConfig {
    const draft = providerConfigsDraft[status.id];
    if (draft) return draft;
    return {
      enabled: status.enabled,
      baseUrl: status.baseUrl || status.defaultBaseUrl || null,
      defaultModel: status.configuredModelId || status.defaultModelId,
      enabledModels: status.enabledModels.length ? [...status.enabledModels] : [status.configuredModelId || status.defaultModelId],
      cachedModels: [...status.cachedModels],
    };
  }

  async function handleFetchModels(status: ProviderStatus) {
    const field = PROVIDER_KEY_FIELDS[status.id];
    const cfg = getEffectiveConfig(status);
    const keyOverride = providerTouched[field] && providerDraft[field].trim() ? providerDraft[field].trim() : null;
    setFetchingId(status.id);
    try {
      const models = await backend.fetchProviderModels(status.id, cfg.baseUrl ?? null, keyOverride);
      setFetchedModels((prev) => ({ ...prev, [status.id]: models }));
      const ids = models.map((m) => m.id);
      onUpdateProviderConfig(status.id, { cachedModels: ids });
      if (!cfg.defaultModel && ids[0]) {
        onUpdateProviderConfig(status.id, {
          defaultModel: ids[0],
          enabledModels: Array.from(new Set([ids[0], ...cfg.enabledModels])),
          cachedModels: ids,
        });
      }
      setToast(`Fetched ${models.length} model${models.length === 1 ? "" : "s"} from ${status.label}. Save to keep cached list.`);
    } catch (e) {
      setToast(errMsg(e, `Failed to fetch models from ${status.label}`));
    } finally {
      setFetchingId(null);
    }
  }

  async function handleTest(status: ProviderStatus) {
    const field = PROVIDER_KEY_FIELDS[status.id];
    const cfg = getEffectiveConfig(status);
    const keyOverride = providerTouched[field] && providerDraft[field].trim() ? providerDraft[field].trim() : null;
    setTestingId(status.id);
    try {
      const result = await backend.testProviderConnection(
        status.id,
        cfg.baseUrl ?? null,
        keyOverride,
        cfg.defaultModel ?? status.configuredModelId,
      );
      setTestResults((prev) => ({ ...prev, [status.id]: result }));
      setToast(result.ok ? `${status.label}: connected in ${result.latencyMs}ms` : result.message);
    } catch (e) {
      setToast(errMsg(e, `Connection test failed for ${status.label}`));
    } finally {
      setTestingId(null);
    }
  }

  function toggleModelEnabled(status: ProviderStatus, modelId: string) {
    const cfg = getEffectiveConfig(status);
    const currentDefault = cfg.defaultModel?.trim() || status.defaultModelId;
    const set = new Set(cfg.enabledModels.length ? cfg.enabledModels : [currentDefault]);
    if (set.has(modelId)) {
      if (modelId === currentDefault && set.size === 1) {
        return; // Keep at least one enabled model
      }
      set.delete(modelId);
      const nextList = Array.from(set);
      onUpdateProviderConfig(status.id, {
        enabledModels: nextList,
        defaultModel: modelId === currentDefault ? nextList[0] ?? currentDefault : currentDefault,
      });
    } else {
      set.add(modelId);
      onUpdateProviderConfig(status.id, {
        enabledModels: Array.from(set),
      });
    }
  }

  function setDefaultModel(status: ProviderStatus, modelId: string) {
    const trimmed = modelId.trim();
    if (!trimmed) return;
    const cfg = getEffectiveConfig(status);
    const nextEnabled = Array.from(new Set([trimmed, ...cfg.enabledModels]));
    onUpdateProviderConfig(status.id, {
      defaultModel: trimmed,
      enabledModels: nextEnabled,
    });
  }

  function addCustomModel(status: ProviderStatus) {
    const raw = (customModelInput[status.id] ?? "").trim();
    if (!raw) return;
    const cfg = getEffectiveConfig(status);
    const nextEnabled = Array.from(new Set([...cfg.enabledModels, raw]));
    const nextCached = Array.from(new Set([raw, ...cfg.cachedModels]));
    onUpdateProviderConfig(status.id, {
      enabledModels: nextEnabled,
      cachedModels: nextCached,
      defaultModel: cfg.defaultModel || raw,
    });
    setCustomModelInput((prev) => ({ ...prev, [status.id]: "" }));
  }

  return (
    <section className="view-stack providers-stack">
      <div className="providers-header-card">
        <div className="providers-header-main">
          <div>
            <h2>API Providers &amp; Models</h2>
            <p>
              Connect cloud APIs, Ollama, LM Studio, or any OpenAI-compatible server. Choose a default model and pin multiple models per provider to switch seamlessly inside chat.
            </p>
          </div>
          <label className="master-switch">
            <input
              id="toggle-remote-providers"
              type="checkbox"
              checked={remoteProvidersEnabled}
              onChange={(e) => onToggleRemoteProviders(e.target.checked)}
            />
            <span>{remoteProvidersEnabled ? "Providers enabled" : "Local-only"}</span>
          </label>
        </div>

        <div className="providers-stats-row">
          <div className="providers-stat">
            <span>Active providers</span>
            <strong>{activeCount} / {providers.length}</strong>
          </div>
          <div className="providers-stat">
            <span>Exposed models</span>
            <strong>{totalEnabledModels}</strong>
          </div>
          <div className="providers-stat">
            <span>Storage</span>
            <strong>AES-256 encrypted</strong>
          </div>
          <div className="providers-save-wrap">
            <button
              id="save-providers-btn"
              className="primary-button"
              type="button"
              disabled={saving}
              onClick={onSave}
            >
              {saving ? <RefreshCw size={14} className="spin" /> : <Check size={14} />}
              <span>Save providers &amp; keys</span>
            </button>
          </div>
        </div>
      </div>

      <div className="provider-filter-tabs" role="tablist" aria-label="Filter providers">
        {([
          { id: "all", label: "All", icon: <KeyRound size={12} /> },
          { id: "cloud", label: "Cloud APIs", icon: <Cloud size={12} /> },
          { id: "local_server", label: "Local Servers", icon: <Server size={12} /> },
          { id: "custom", label: "Custom Endpoint", icon: <Wrench size={12} /> },
        ] as const).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={filter === tab.id}
            className={`provider-filter-tab${filter === tab.id ? " active" : ""}`}
            onClick={() => setFilter(tab.id)}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      <div className="providers-list">
        {visibleProviders.map((status) => {
          const field = PROVIDER_KEY_FIELDS[status.id];
          const cfg = getEffectiveConfig(status);
          const isExpanded = expandedId === status.id;
          const visible = providerVisibility[field];
          const testRes = testResults[status.id];
          const searchQ = (modelSearch[status.id] ?? "").trim().toLowerCase();
          const liveModels = fetchedModels[status.id];
          const enabledList = cfg.enabledModels.length ? cfg.enabledModels : [cfg.defaultModel || status.defaultModelId];
          const defaultModel = cfg.defaultModel?.trim() || status.defaultModelId;

          const allKnownIds = Array.from(
            new Set([
              defaultModel,
              ...enabledList,
              ...(liveModels ? liveModels.map((m) => m.id) : []),
              ...cfg.cachedModels,
              ...status.suggestedModels,
            ]),
          ).filter(Boolean);

          const filteredModelIds = searchQ
            ? allKnownIds.filter((id) => id.toLowerCase().includes(searchQ))
            : allKnownIds.slice(0, 60);

          const liveCount = liveModels?.length ?? cfg.cachedModels.length;

          const badgeState = !remoteProvidersEnabled
            ? (status.hasKey || (!status.requiresKey && cfg.enabled)) ? "paused" : "idle"
            : status.available
              ? "ready"
              : status.hasKey
                ? "paused"
                : "idle";

          const badgeLabel =
            badgeState === "ready"
              ? "Ready"
              : badgeState === "paused"
                ? remoteProvidersEnabled ? "Paused" : "Saved"
                : status.requiresKey
                  ? "No key"
                  : "Off";

          return (
            <article
              key={status.id}
              className={`provider-card${isExpanded ? " expanded" : ""}${badgeState === "ready" ? " is-ready" : ""}`}
            >
              <button
                type="button"
                className="provider-card-head"
                aria-expanded={isExpanded}
                onClick={() => setExpandedId(isExpanded ? null : status.id)}
              >
                <div className="provider-card-title-group">
                  <span className={`provider-icon-badge ${status.category}`}>
                    {status.category === "local_server" ? (
                      <Server size={15} />
                    ) : status.category === "custom" ? (
                      <Wrench size={15} />
                    ) : (
                      <Cloud size={15} />
                    )}
                  </span>
                  <div className="provider-card-meta">
                    <div className="provider-card-title-row">
                      <strong>{status.label}</strong>
                      <span className={`status-pill ${badgeState}`}>{badgeLabel}</span>
                      {status.supportsImageGen && <span className="cap-pill">Image</span>}
                      {status.supportsVideoGen && <span className="cap-pill">Video</span>}
                      {status.supportsAudioGen && <span className="cap-pill">Audio</span>}
                    </div>
                    <span className="provider-card-desc">{status.description}</span>
                  </div>
                </div>
                <div className="provider-card-right">
                  <span className="provider-model-pill">{defaultModel}</span>
                  <ChevronDown size={15} className={isExpanded ? "chevron open" : "chevron"} />
                </div>
              </button>

              {isExpanded && (
                <div className="provider-card-body">
                  <div className="provider-card-controls-row">
                    <label className="toggle-inline">
                      <input
                        type="checkbox"
                        checked={cfg.enabled ?? status.enabled}
                        onChange={(e) => onUpdateProviderConfig(status.id, { enabled: e.target.checked })}
                      />
                      <span>Enable {status.label}</span>
                    </label>

                    <div className="provider-action-group">
                      <button
                        type="button"
                        className="secondary-button compact"
                        disabled={testingId === status.id}
                        onClick={() => void handleTest(status)}
                      >
                        {testingId === status.id ? <RefreshCw size={12} className="spin" /> : <Zap size={12} />}
                        <span>Test</span>
                      </button>
                      <button
                        type="button"
                        className="secondary-button compact"
                        disabled={fetchingId === status.id}
                        onClick={() => void handleFetchModels(status)}
                      >
                        {fetchingId === status.id ? <RefreshCw size={12} className="spin" /> : <Download size={12} />}
                        <span>Fetch models</span>
                      </button>
                    </div>
                  </div>

                  {testRes && (
                    <div className={`provider-test-banner${testRes.ok ? " ok" : " fail"}`}>
                      {testRes.ok ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
                      <span>{testRes.message}</span>
                      <time>{testRes.latencyMs}ms</time>
                    </div>
                  )}

                  <div className="provider-fields-grid">
                    <label className="field">
                      <span>{status.requiresKey ? "API key" : "API key (optional)"}</span>
                      <div className="provider-key-input">
                        <input
                          type={visible ? "text" : "password"}
                          value={providerDraft[field]}
                          placeholder={
                            providerTouched[field] && providerDraft[field] === ""
                              ? "Will clear saved key on save"
                              : status.hasKey
                                ? "Stored securely (type to replace)"
                                : status.requiresKey
                                  ? `Paste ${status.label} API key`
                                  : "Optional bearer token"
                          }
                          autoComplete="off"
                          autoCapitalize="off"
                          autoCorrect="off"
                          spellCheck={false}
                          onChange={(e) => onChangeKey(field, e.target.value)}
                        />
                        <button
                          className="icon-button"
                          type="button"
                          title={visible ? "Hide key" : "Show key"}
                          onClick={() => onToggleKeyVisibility(field)}
                        >
                          {visible ? <EyeOff size={13} /> : <Eye size={13} />}
                        </button>
                        {status.hasKey && (
                          <button
                            className="icon-button danger"
                            type="button"
                            title={`Remove saved ${status.label} key on save`}
                            onClick={() => onClearKey(field)}
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </label>

                    <label className="field">
                      <span>Base URL {status.defaultBaseUrl ? "(optional override)" : "(required)"}</span>
                      <input
                        type="url"
                        value={cfg.baseUrl ?? ""}
                        placeholder={status.defaultBaseUrl || "https://api.example.com/v1"}
                        spellCheck={false}
                        onChange={(e) => onUpdateProviderConfig(status.id, { baseUrl: e.target.value })}
                      />
                    </label>
                  </div>

                  <div className="provider-models-section">
                    <div className="provider-models-head">
                      <div>
                        <strong>Models for {status.label}</strong>
                        <span>
                          {enabledList.length} enabled in chat picker
                          {liveCount > 0 ? ` · ${liveCount} discovered` : ""}
                        </span>
                      </div>
                      <label className="provider-default-select">
                        <span>Default:</span>
                        <select
                          value={defaultModel}
                          onChange={(e) => setDefaultModel(status, e.target.value)}
                        >
                          {allKnownIds.map((id) => (
                            <option key={id} value={id}>{id}</option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <div className="provider-models-tools">
                      <label className="search-box compact">
                        <Search size={12} />
                        <input
                          value={modelSearch[status.id] ?? ""}
                          onChange={(e) => setModelSearch((prev) => ({ ...prev, [status.id]: e.target.value }))}
                          placeholder="Filter available models…"
                        />
                      </label>
                      <div className="provider-add-model">
                        <input
                          value={customModelInput[status.id] ?? ""}
                          onChange={(e) => setCustomModelInput((prev) => ({ ...prev, [status.id]: e.target.value }))}
                          placeholder="Add custom model ID…"
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              addCustomModel(status);
                            }
                          }}
                        />
                        <button
                          type="button"
                          className="secondary-button compact"
                          disabled={!(customModelInput[status.id] ?? "").trim()}
                          onClick={() => addCustomModel(status)}
                        >
                          <Plus size={12} />
                          <span>Add</span>
                        </button>
                      </div>
                    </div>

                    <div className="model-chip-grid">
                      {filteredModelIds.map((id) => {
                        const enabled = enabledList.includes(id);
                        const isDefault = id === defaultModel;
                        return (
                          <button
                            key={id}
                            type="button"
                            className={`model-chip${enabled ? " enabled" : ""}${isDefault ? " default" : ""}`}
                            title={enabled ? (isDefault ? "Default model" : "Click to remove from picker") : "Click to add to picker"}
                            onClick={() => toggleModelEnabled(status, id)}
                          >
                            {enabled && <Check size={11} />}
                            <span>{id}</span>
                            {isDefault && <em className="model-chip-tag">default</em>}
                          </button>
                        );
                      })}
                      {filteredModelIds.length === 0 && (
                        <p className="compact-note">No models match. Type a custom model ID above and click Add.</p>
                      )}
                    </div>
                  </div>

                  {technicalMode && (
                    <div className="tech-meta">
                      <code>provider:{status.id}:{defaultModel}</code>
                      <code>{cfg.baseUrl || status.defaultBaseUrl || "unset"}</code>
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
