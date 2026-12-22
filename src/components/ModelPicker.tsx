import { Check, ChevronDown, Cloud, Cpu, KeyRound, Search, Server, Sparkles } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ModelRecord, ProviderStatus } from "../types";
import { fmtBytes, shortModelLabel } from "../lib/utils";

interface ModelPickerProps {
  models: ModelRecord[];
  providers: ProviderStatus[];
  selectedModelId: string;
  disabled?: boolean;
  placement?: "top" | "bottom";
  onSelect: (modelId: string) => void;
  onManageProviders: () => void;
  triggerRef?: React.RefObject<HTMLButtonElement | null>;
}

export function ModelPicker({
  models,
  providers,
  selectedModelId,
  disabled,
  placement = "bottom",
  onSelect,
  onManageProviders,
  triggerRef,
}: ModelPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const providerMap = useMemo(
    () => new Map(providers.map((p) => [p.id, p])),
    [providers],
  );

  const selectedModel = useMemo(() => {
    if (!selectedModelId) return null;
    const exact = models.find((m) => m.id === selectedModelId);
    if (exact) return exact;
    if (selectedModelId.startsWith("provider:") && selectedModelId.split(":").length === 2) {
      const pid = selectedModelId.slice("provider:".length);
      return models.find((m) => m.providerId === pid && m.favorite) ?? models.find((m) => m.providerId === pid) ?? null;
    }
    return null;
  }, [models, selectedModelId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return models;
    return models.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        (m.modelName ?? "").toLowerCase().includes(q) ||
        (m.providerId ?? "").toLowerCase().includes(q),
    );
  }, [models, query]);

  const grouped = useMemo(() => {
    const localModels: ModelRecord[] = [];
    const byProvider = new Map<string, ModelRecord[]>();

    for (const model of filtered) {
      if (model.providerId) {
        const list = byProvider.get(model.providerId) ?? [];
        list.push(model);
        byProvider.set(model.providerId, list);
      } else {
        localModels.push(model);
      }
    }

    const groups: Array<{
      id: string;
      label: string;
      kind: "local" | "local_server" | "cloud" | "custom";
      items: ModelRecord[];
    }> = [];

    if (localModels.length) {
      groups.push({ id: "local", label: "Local GGUF", kind: "local", items: localModels });
    }
    for (const [providerId, items] of byProvider.entries()) {
      const status = providerMap.get(providerId as ProviderStatus["id"]);
      groups.push({
        id: providerId,
        label: status?.label ?? providerId,
        kind: status?.category ?? "cloud",
        items,
      });
    }
    return groups;
  }, [filtered, providerMap]);

  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => searchRef.current?.focus());
    const onPointer = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const triggerLabel = selectedModel
    ? shortModelLabel(selectedModel)
    : models.length
      ? "Select model"
      : "No models";

  const triggerProvider = selectedModel?.providerId
    ? providerMap.get(selectedModel.providerId as ProviderStatus["id"])?.label ?? selectedModel.providerId
    : selectedModel
      ? "Local"
      : null;

  return (
    <div className="model-picker" ref={containerRef}>
      <button
        ref={triggerRef}
        id="model-picker-trigger"
        type="button"
        className={`model-picker-trigger${open ? " open" : ""}`}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="model-picker-icon">
          {selectedModel?.providerId ? <Sparkles size={13} /> : <Cpu size={13} />}
        </span>
        <span className="model-picker-text">
          {triggerProvider && <span className="model-picker-provider">{triggerProvider}</span>}
          <span className="model-picker-name">{triggerLabel}</span>
        </span>
        <ChevronDown size={13} className={open ? "chevron open" : "chevron"} />
      </button>

      {open && (
        <div
          className={`model-picker-popover${placement === "top" ? " above" : ""}`}
          role="listbox"
          aria-label="Choose AI model"
        >
          <div className="model-picker-search">
            <Search size={13} />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search models or providers…"
              aria-label="Search models"
            />
          </div>

          <div className="model-picker-list">
            {grouped.length === 0 ? (
              <div className="model-picker-empty">
                {models.length === 0
                  ? "No local or provider models enabled yet."
                  : "No models match your search."}
              </div>
            ) : (
              grouped.map((group) => (
                <div key={group.id} className="model-picker-group">
                  <div className="model-picker-group-label">
                    {group.kind === "local" ? (
                      <Cpu size={11} />
                    ) : group.kind === "local_server" ? (
                      <Server size={11} />
                    ) : (
                      <Cloud size={11} />
                    )}
                    <span>{group.label}</span>
                  </div>
                  {group.items.map((item) => {
                    const isSelected = selectedModel?.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        className={`model-picker-item${isSelected ? " selected" : ""}`}
                        onClick={() => {
                          onSelect(item.id);
                          setOpen(false);
                          setQuery("");
                        }}
                      >
                        <div className="model-picker-item-main">
                          <span className="model-picker-item-name">{shortModelLabel(item)}</span>
                          <span className="model-picker-item-meta">
                            {item.providerId
                              ? item.favorite
                                ? "Default"
                                : "Enabled"
                              : fmtBytes(item.sizeBytes)}
                          </span>
                        </div>
                        {isSelected && <Check size={14} className="model-picker-check" />}
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>

          <div className="model-picker-footer">
            <button
              type="button"
              className="model-picker-manage"
              onClick={() => {
                setOpen(false);
                setQuery("");
                onManageProviders();
              }}
            >
              <KeyRound size={12} />
              <span>Manage API providers &amp; models</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
