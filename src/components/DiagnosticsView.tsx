import { RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { backend } from "../lib/backend";
import { errMsg, estimateTokens, fmtBytes } from "../lib/utils";
import type { AppSnapshot, DiagnosticsReport } from "../types";

export type GenerationStats = {
  chatId: string;
  elapsedMs: number;
  outputTokens: number;
  tps: number;
};

function SparkLine({ values, color = "var(--accent)", height = 40 }: { values: number[]; color?: string; height?: number }) {
  if (values.length < 2) return null;
  const max = Math.max(...values, 1);
  const w = 200;
  const h = height;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - (v / max) * (h - 4) - 2}`);
  const area = `M${pts[0]} ` + pts.slice(1).map((p) => `L${p}`).join(" ") + ` L${w},${h} L0,${h} Z`;
  const line = `M${pts[0]} ` + pts.slice(1).map((p) => `L${p}`).join(" ");
  const gradId = `sg-${color.replace(/[^a-z0-9]/gi, "")}`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} preserveAspectRatio="none" style={{ display: "block" }}>
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.25} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradId})`} />
      <path d={line} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function DonutChart({ pct, color = "var(--accent)", size = 72, label }: { pct: number; color?: string; size?: number; label?: string }) {
  const r = size * 0.38;
  const c = size / 2;
  const circ = 2 * Math.PI * r;
  const dash = (Math.min(pct, 100) / 100) * circ;
  return (
    <div style={{ position: "relative", width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
        <circle cx={c} cy={c} r={r} fill="none" stroke="var(--border-strong)" strokeWidth={size * 0.115} />
        <circle cx={c} cy={c} r={r} fill="none" stroke={color} strokeWidth={size * 0.115} strokeDasharray={`${dash} ${circ - dash}`} strokeLinecap="round" style={{ transition: "stroke-dasharray 600ms ease" }} />
      </svg>
      {label && (
        <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", fontSize: size * 0.17, fontWeight: 600, fontFamily: "monospace" }}>
          {label}
        </div>
      )}
    </div>
  );
}

function BarChart({ bars, unit = "", color = "var(--accent)" }: { bars: { label: string; value: number; max: number }[]; unit?: string; color?: string }) {
  return (
    <div style={{ display: "grid", gap: 8 }}>
      {bars.map((b) => (
        <div key={b.label} style={{ display: "grid", gridTemplateColumns: "88px 1fr 52px", gap: 8, alignItems: "center" }}>
          <span style={{ fontSize: "0.72rem", color: "var(--muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{b.label}</span>
          <div style={{ height: 7, borderRadius: 999, background: "var(--border-strong)", overflow: "hidden" }}>
            <div style={{ height: "100%", borderRadius: 999, width: `${Math.min((b.value / b.max) * 100, 100)}%`, background: color, transition: "width 500ms ease", minWidth: b.value > 0 ? 3 : 0 }} />
          </div>
          <span style={{ fontSize: "0.7rem", fontFamily: "monospace", color: "var(--text)", textAlign: "right" }}>
            {b.value.toLocaleString()}{unit ? ` ${unit}` : ""}
          </span>
        </div>
      ))}
    </div>
  );
}

function SegmentedBar({ segments }: { segments: { label: string; value: number; color: string }[] }) {
  const total = Math.max(segments.reduce((sum, item) => sum + item.value, 0), 1);
  return (
    <div className="diag-segment-wrap">
      <div className="diag-segment-bar">
        {segments.filter((item) => item.value > 0).map((item) => (
          <span
            key={item.label}
            style={{ width: `${Math.max(4, (item.value / total) * 100)}%`, background: item.color }}
            title={`${item.label}: ${item.value.toLocaleString()}`}
          />
        ))}
      </div>
      <div className="diag-segment-legend">
        {segments.map((item) => (
          <span key={item.label}>
            <i style={{ background: item.color }} />
            {item.label} <strong>{item.value.toLocaleString()}</strong>
          </span>
        ))}
      </div>
    </div>
  );
}

function MiniHistogram({ values, color = "var(--accent)", unit = "" }: { values: number[]; color?: string; unit?: string }) {
  const max = Math.max(...values, 1);
  return (
    <div className="diag-histogram">
      {values.map((value, index) => (
        <span
          key={`${value}-${index}`}
          style={{ height: `${Math.max(8, (value / max) * 100)}%`, background: color }}
          title={`${value.toLocaleString()}${unit ? ` ${unit}` : ""}`}
        />
      ))}
    </div>
  );
}

export function DiagnosticsView({
  snap,
  diag,
  setDiag,
  lastStats,
  generationHistory,
  sysMeta,
  technicalMode,
  setToast,
}: {
  snap: AppSnapshot;
  diag: DiagnosticsReport | null;
  setDiag: (d: DiagnosticsReport) => void;
  lastStats: GenerationStats | null;
  generationHistory: GenerationStats[];
  sysMeta: { cores: number; ramGb: number };
  technicalMode: boolean;
  setToast: (s: string) => void;
}) {
  const [refreshing, setRefreshing] = useState(false);
  const tpsHistory = generationHistory.map((item) => item.tps);
  const latencyHistory = generationHistory.map((item) => item.elapsedMs / 1000);
  const tokenHistory = generationHistory.map((item) => item.outputTokens);

  useEffect(() => {
    if (diag) return;
    backend.diagnostics().then(setDiag).catch((e) => setToast(errMsg(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function refresh() {
    setRefreshing(true);
    try {
      setDiag(await backend.diagnostics());
    } catch (e) {
      setToast(errMsg(e));
    } finally {
      setRefreshing(false);
    }
  }

  const allModels = diag ? [...diag.detectedModels] : [];
  const totalModelBytes = allModels.reduce((s, m) => s + (m.sizeBytes ?? 0), 0);
  const modelBytesByKind = ["chat", "image", "video"].map((kind) => ({
    label: kind,
    value: allModels.filter((model) => model.kind === kind).reduce((sum, model) => sum + (model.sizeBytes ?? 0), 0),
  }));
  const modelCountByKind = ["chat", "image", "video"].map((kind) => ({
    label: kind,
    value: allModels.filter((model) => model.kind === kind).length,
  }));
  const totalChats = snap.chats.length;
  const totalMsgs = snap.chats.reduce((s, c) => s + c.messages.length, 0);
  const avgMsgs = totalChats ? Math.round(totalMsgs / totalChats) : 0;
  const totalTokens = snap.chats.reduce((s, c) => s + c.messages.reduce((ms, m) => ms + estimateTokens(m.text), 0), 0);
  const roleCounts = ["user", "assistant", "media"].map((role) => ({
    label: role,
    value: snap.chats.reduce((sum, chat) => sum + chat.messages.filter((message) => message.role === role).length, 0),
  }));
  const chatsByMsg = [...snap.chats].sort((a, b) => b.messages.length - a.messages.length).slice(0, 6);
  const maxMsgsInChat = chatsByMsg[0]?.messages.length ?? 1;
  const runtimeReady = diag?.runtimeAvailability.find((r) => r.kind === "chat")?.available ?? false;
  const readyRuntimeCount = diag?.runtimeAvailability.filter((runtime) => runtime.available).length ?? 0;
  const providerReadyCount = snap.providers.filter((provider) => provider.available).length;
  const providerSavedCount = snap.providers.filter((provider) => provider.hasKey || (!provider.requiresKey && provider.enabled)).length;
  const avgTps = tpsHistory.length ? tpsHistory.reduce((s, v) => s + v, 0) / tpsHistory.length : 0;
  const bestTps = tpsHistory.length ? Math.max(...tpsHistory) : 0;
  const avgLatency = latencyHistory.length ? latencyHistory.reduce((s, v) => s + v, 0) / latencyHistory.length : 0;
  const accentColor = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#4f8cff";
  const warmColor = "#f0a46b";
  const coolColor = "#79d9ff";
  const greenColor = "#54c99a";
  const otherStorage = Math.max((diag?.diskUsageBytes ?? 0) - totalModelBytes, 0);

  const healthItems = [
    { label: "Chat runtime", ok: runtimeReady || providerReadyCount > 0 },
    { label: "Models", ok: allModels.length > 0 || providerReadyCount > 0 },
    { label: "Providers", ok: providerReadyCount > 0 || !snap.config.privacy.remoteProviders },
    { label: "Storage", ok: !diag || diag.repoOversizeWarnings.length === 0 },
  ];
  const healthScore = Math.round((healthItems.filter((item) => item.ok).length / healthItems.length) * 100);

  return (
    <div className="diag-shell">
      <div className="diag-header">
        <div className="diag-header-left">
          <h2 className="diag-title">Diagnostics</h2>
          <span className="diag-subtitle">{snap.offlineNotice}</span>
        </div>
        <div className="diag-header-actions">
          <span className={`mode-badge${technicalMode ? " active" : ""}`}>
            {technicalMode ? "Geek mode" : "Standard"}
          </span>
          <button className="secondary-button" type="button" disabled={refreshing} onClick={() => void refresh()}>
            <RefreshCw size={13} className={refreshing ? "spin" : ""} /> Refresh
          </button>
        </div>
      </div>

      <div className="diag-health">
        <div className="diag-health-score">
          <strong>{healthScore}%</strong>
          <span>readiness</span>
        </div>
        <div className="diag-health-items">
          {healthItems.map((item) => (
            <span key={item.label} className={item.ok ? "ready" : "missing"}>{item.label}</span>
          ))}
        </div>
      </div>

      <div className="diag-kpi-row">
        <div className="diag-kpi-card">
          <DonutChart pct={runtimeReady ? 100 : 0} color={runtimeReady ? accentColor : "var(--danger)"} size={64} label={runtimeReady ? "✓" : "✗"} />
          <div className="diag-kpi-text">
            <strong>Runtime</strong>
            <span className={runtimeReady ? "diag-ok" : "diag-err"}>{runtimeReady ? "Ready" : "Missing"}</span>
          </div>
        </div>
        <div className="diag-kpi-card">
          <DonutChart pct={allModels.length > 0 ? 100 : 0} color={allModels.length > 0 ? accentColor : "var(--faint)"} size={64} label={String(allModels.length)} />
          <div className="diag-kpi-text">
            <strong>Local models</strong>
            <span>{fmtBytes(totalModelBytes)}</span>
          </div>
        </div>
        <div className="diag-kpi-card">
          <DonutChart pct={Math.min((providerReadyCount / Math.max(snap.providers.length, 1)) * 100, 100)} color={greenColor} size={64} label={String(providerReadyCount)} />
          <div className="diag-kpi-text">
            <strong>API providers</strong>
            <span>{providerSavedCount} configured</span>
          </div>
        </div>
        <div className="diag-kpi-card">
          <DonutChart pct={Math.min((totalChats / 10) * 100, 100)} color={accentColor} size={64} label={String(totalChats)} />
          <div className="diag-kpi-text">
            <strong>Chats</strong>
            <span>{totalMsgs} messages</span>
          </div>
        </div>
        <div className="diag-kpi-card">
          <DonutChart pct={diag ? Math.min((diag.diskUsageBytes / (256 * 1024 * 1024)) * 100, 100) : 0} color={accentColor} size={64} label={fmtBytes(diag?.diskUsageBytes ?? 0).split(" ")[0]} />
          <div className="diag-kpi-text">
            <strong>Disk usage</strong>
            <span>{fmtBytes(diag?.diskUsageBytes ?? 0)}</span>
          </div>
        </div>
      </div>

      <div className="diag-grid">
        <div className="diag-card diag-card-wide">
          <div className="diag-card-head">
            <strong>Generation performance</strong>
            <span>{tpsHistory.length ? `${tpsHistory.length} sample${tpsHistory.length !== 1 ? "s" : ""}` : "No runs yet"}</span>
          </div>
          {tpsHistory.length >= 2 ? (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
              <div className="diag-sparkcard">
                <div className="diag-spark-label">Tokens / sec</div>
                <div className="diag-spark-value">{avgTps.toFixed(1)}<small> avg</small></div>
                <SparkLine values={tpsHistory} color={accentColor} height={44} />
                <div className="diag-spark-sub">Best: {bestTps.toFixed(1)} tok/s</div>
              </div>
              <div className="diag-sparkcard">
                <div className="diag-spark-label">Latency (s)</div>
                <div className="diag-spark-value">{avgLatency.toFixed(1)}<small> avg</small></div>
                <SparkLine values={latencyHistory} color={warmColor} height={44} />
                <div className="diag-spark-sub">Last: {latencyHistory[latencyHistory.length - 1]?.toFixed(1)}s</div>
              </div>
              <div className="diag-sparkcard">
                <div className="diag-spark-label">Output tokens</div>
                <div className="diag-spark-value">{tokenHistory[tokenHistory.length - 1] ?? 0}<small> last</small></div>
                <SparkLine values={tokenHistory} color={greenColor} height={44} />
                <div className="diag-spark-sub">Total: {tokenHistory.reduce((s, v) => s + v, 0).toLocaleString()}</div>
              </div>
            </div>
          ) : (
            <div className="diag-empty">Send a message to collect performance data.<br />Tokens/sec, latency, and output size will chart here.</div>
          )}
          {lastStats && (
            <div className="diag-perf-row">
              <div><span>Last output</span><strong>{lastStats.outputTokens} tok</strong></div>
              <div><span>Speed</span><strong>{lastStats.tps.toFixed(1)} tok/s</strong></div>
              <div><span>Time</span><strong>{(lastStats.elapsedMs / 1000).toFixed(2)}s</strong></div>
              <div><span>Est. total ctx</span><strong>~{estimateTokens(snap.chats.find((c) => c.id === lastStats.chatId)?.messages.map((m) => m.text).join(" ") ?? "")} tok</strong></div>
            </div>
          )}
        </div>

        <div className="diag-card diag-card-wide">
          <div className="diag-card-head"><strong>Resource mix</strong><span>models, storage, messages, providers</span></div>
          <div className="diag-matrix-grid">
            <div className="diag-sparkcard">
              <div className="diag-spark-label">Model storage by type</div>
              <SegmentedBar segments={modelBytesByKind.map((item, index) => ({
                label: `${item.label} ${fmtBytes(item.value)}`,
                value: item.value,
                color: [accentColor, warmColor, coolColor][index],
              }))} />
            </div>
            <div className="diag-sparkcard">
              <div className="diag-spark-label">Model count by type</div>
              <SegmentedBar segments={modelCountByKind.map((item, index) => ({
                label: item.label,
                value: item.value,
                color: [accentColor, warmColor, coolColor][index],
              }))} />
            </div>
            <div className="diag-sparkcard">
              <div className="diag-spark-label">Message mix</div>
              <SegmentedBar segments={roleCounts.map((item, index) => ({
                label: item.label,
                value: item.value,
                color: [accentColor, greenColor, warmColor][index],
              }))} />
            </div>
            <div className="diag-sparkcard">
              <div className="diag-spark-label">Provider readiness</div>
              <div className="diag-readiness-grid">
                <div><span>Ready</span><strong>{providerReadyCount}</strong></div>
                <div><span>Configured</span><strong>{providerSavedCount}</strong></div>
                <div><span>Runtimes</span><strong>{readyRuntimeCount}/{diag?.runtimeAvailability.length ?? 0}</strong></div>
              </div>
            </div>
            <div className="diag-sparkcard">
              <div className="diag-spark-label">Data folder composition</div>
              <SegmentedBar segments={[
                { label: `models ${fmtBytes(totalModelBytes)}`, value: totalModelBytes, color: accentColor },
                { label: `other ${fmtBytes(otherStorage)}`, value: otherStorage, color: warmColor },
              ]} />
            </div>
            <div className="diag-sparkcard">
              <div className="diag-spark-label">Recent token output</div>
              {tokenHistory.length ? <MiniHistogram values={tokenHistory.slice(-18)} color={greenColor} unit="tok" /> : <div className="diag-empty compact">No generation samples yet.</div>}
            </div>
          </div>
        </div>

        <div className="diag-card">
          <div className="diag-card-head"><strong>Models</strong><span>{allModels.length} local</span></div>
          {allModels.length === 0 ? (
            <div className="diag-empty">No local models detected. Place .gguf files in the Models folder and click Refresh.</div>
          ) : (
            <>
              <BarChart
                bars={allModels.slice(0, 6).map((m) => ({
                  label: m.name.length > 22 ? m.name.slice(0, 20) + "…" : m.name,
                  value: m.sizeBytes ?? 0,
                  max: Math.max(...allModels.map((x) => x.sizeBytes ?? 0), 1),
                }))}
                color={accentColor}
              />
              <div className="diag-model-list">
                {allModels.map((m) => (
                  <div key={m.id} className="diag-model-row">
                    <span className={`diag-model-dot ${m.missing ? "missing" : m.available ? "ready" : "detected"}`} />
                    <span className="diag-model-name">{m.name}</span>
                    <span className="diag-model-size">{fmtBytes(m.sizeBytes ?? 0)}</span>
                    <span className="diag-model-kind">{m.kind}</span>
                    {technicalMode && <code className="diag-model-id">{m.id} · {m.path}</code>}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="diag-card">
          <div className="diag-card-head"><strong>Chat activity</strong><span>{totalChats} chats · {totalMsgs} msgs</span></div>
          <div className="diag-stat-row"><span>Avg messages / chat</span><strong>{avgMsgs}</strong></div>
          <div className="diag-stat-row"><span>Est. total tokens used</span><strong>{totalTokens.toLocaleString()}</strong></div>
          <div className="diag-stat-row"><span>Archived chats</span><strong>{snap.chats.filter((c) => c.archived).length}</strong></div>
          <div className="diag-stat-row"><span>Pinned chats</span><strong>{snap.chats.filter((c) => c.favorite).length}</strong></div>
          {chatsByMsg.length > 0 && (
            <>
              <div className="diag-section-label" style={{ marginTop: 12 }}>Messages per chat</div>
              <BarChart
                bars={chatsByMsg.map((c) => ({
                  label: c.title.length > 18 ? c.title.slice(0, 17) + "…" : c.title,
                  value: c.messages.length,
                  max: maxMsgsInChat,
                }))}
                color={accentColor}
              />
            </>
          )}
        </div>

        <div className="diag-card">
          <div className="diag-card-head"><strong>Runtimes</strong></div>
          {diag ? (
            <div style={{ display: "grid", gap: 8 }}>
              {diag.runtimeAvailability.map((r) => (
                <div key={r.kind} className="diag-runtime-row">
                  <div className="diag-runtime-info">
                    <span className={`diag-model-dot ${r.available ? "ready" : "missing"}`} />
                    <span className="diag-runtime-kind">{r.kind}</span>
                    <strong className={r.available ? "diag-ok" : "diag-err"}>{r.available ? "Ready" : "Not found"}</strong>
                  </div>
                  {r.note && <span className="diag-runtime-note">{r.note}</span>}
                  {technicalMode && <code className="diag-runtime-note">{r.path}</code>}
                </div>
              ))}
            </div>
          ) : (
            <div className="diag-empty">Click Refresh to load runtime info.</div>
          )}
        </div>

        <div className="diag-card">
          <div className="diag-card-head"><strong>System</strong></div>
          <div className="diag-stat-row"><span>CPU logical cores</span><strong>{sysMeta.cores || "Unknown"}</strong></div>
          <div className="diag-stat-row"><span>RAM hint</span><strong>{sysMeta.ramGb ? `${sysMeta.ramGb} GB` : "Unknown"}</strong></div>
          <div className="diag-stat-row"><span>Platform</span><strong>{navigator.platform || "Unknown"}</strong></div>
          <div className="diag-stat-row"><span>Runtime</span><strong>Tauri desktop</strong></div>
          {diag && (
            <>
              <div className="diag-section-label" style={{ marginTop: 12 }}>Paths</div>
              <div className="diag-stat-row"><span>App root</span><strong style={{ wordBreak: "break-all", fontSize: "0.68rem" }}>{diag.appRoot}</strong></div>
              <div className="diag-stat-row"><span>Data dir</span><strong style={{ wordBreak: "break-all", fontSize: "0.68rem" }}>{diag.dataDir}</strong></div>
              <div className="diag-stat-row"><span>Runtimes dir</span><strong style={{ wordBreak: "break-all", fontSize: "0.68rem" }}>{diag.runtimesDir}</strong></div>
            </>
          )}
        </div>

        {technicalMode && diag && (
          <div className="diag-card diag-card-wide">
            <div className="diag-card-head"><strong>Geek details</strong><span>IDs, paths, providers</span></div>
            <div className="tech-grid">
              <div>
                <div className="diag-section-label">Provider status</div>
                {snap.providers.map((provider) => (
                  <div key={provider.id} className="diag-stat-row">
                    <span>{provider.id}</span>
                    <strong>{provider.available ? "ready" : provider.hasKey ? "saved" : "off"} · {provider.configuredModelId} ({provider.enabledModels.length} pinned)</strong>
                  </div>
                ))}
              </div>
              <div>
                <div className="diag-section-label">Missing model paths</div>
                {diag.missingModelPaths.length
                  ? diag.missingModelPaths.map((path) => <code key={path} className="tech-code-line">{path}</code>)
                  : <div className="diag-empty compact">No missing model paths.</div>}
              </div>
              <div>
                <div className="diag-section-label">Directory map</div>
                {Object.entries(snap.directories).slice(0, 12).map(([key, value]) => (
                  <code key={key} className="tech-code-line">{key}: {value ?? ""}</code>
                ))}
              </div>
              <div>
                <div className="diag-section-label">Raw summary</div>
                <pre className="tech-json">{JSON.stringify({
                  appRoot: diag.appRoot,
                  dataDir: diag.dataDir,
                  runtimesDir: diag.runtimesDir,
                  diskUsageBytes: diag.diskUsageBytes,
                  models: diag.detectedModels.length,
                  missing: diag.missingModelPaths.length,
                  warnings: diag.repoOversizeWarnings.length,
                }, null, 2)}</pre>
              </div>
            </div>
          </div>
        )}

        {diag && diag.repoOversizeWarnings.length > 0 && (
          <div className="diag-card diag-card-wide">
            <div className="diag-card-head"><strong>Oversize file warnings</strong><span>{diag.repoOversizeWarnings.length}</span></div>
            <div className="warning-list">{diag.repoOversizeWarnings.map((w) => <code key={w}>{w}</code>)}</div>
          </div>
        )}
      </div>
    </div>
  );
}
