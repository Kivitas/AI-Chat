import type { CSSProperties } from "react";
import type { AppSnapshot } from "../types";

export type ThemeVar =
  | "--bg"
  | "--surface"
  | "--surface-2"
  | "--surface-3"
  | "--text"
  | "--muted"
  | "--faint"
  | "--border"
  | "--border-strong"
  | "--accent-contrast"
  | "--shadow-sm"
  | "--shadow"
  | "--shadow-lg";

export type Theme = {
  id: string;
  name: string;
  mode: "light" | "dark" | "night";
  accent: string;
  vars?: Partial<Record<ThemeVar, string>>;
};

export type AppearanceSettings = AppSnapshot["config"]["appearance"];

export const THEME_VAR_NAMES: ThemeVar[] = [
  "--bg",
  "--surface",
  "--surface-2",
  "--surface-3",
  "--text",
  "--muted",
  "--faint",
  "--border",
  "--border-strong",
  "--accent-contrast",
  "--shadow-sm",
  "--shadow",
  "--shadow-lg",
];

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  themeId: "charcoal",
  themeGroup: "dark",
  smooth: true,
  compact: false,
  autoScroll: true,
  typewriter: true,
  showPerformance: true,
  wideMessages: false,
  technicalMode: false,
  scale: 100,
  messageStyle: "minimal",
  sidebarCollapsed: false,
};

export const THEMES: Theme[] = [
  // Curated flagship themes first
  { id: "charcoal", name: "Charcoal", mode: "dark", accent: "#8eb4ff", vars: { "--bg": "#111214", "--surface": "rgba(22,23,27,0.92)", "--surface-2": "#191b20", "--surface-3": "#21242b", "--text": "#eceef2", "--muted": "#9aa1ad", "--faint": "#686f7b", "--accent-contrast": "#0b1019" } },
  { id: "graphite", name: "Graphite", mode: "light", accent: "#225c54", vars: { "--bg": "#f7f6f3", "--surface": "rgba(255,255,254,0.94)", "--surface-2": "#f0eee9", "--surface-3": "#ffffff", "--text": "#171716", "--muted": "#5f5d58", "--faint": "#8f8c85" } },
  { id: "noir", name: "AMOLED", mode: "night", accent: "#f4f4f5", vars: { "--bg": "#000000", "--surface": "rgba(8,8,10,0.96)", "--surface-2": "#0a0a0c", "--surface-3": "#121215", "--text": "#f7f7f8", "--muted": "#a1a1aa", "--faint": "#66666e", "--accent-contrast": "#09090b" } },
  { id: "paper", name: "Paper", mode: "light", accent: "#3f6b54", vars: { "--bg": "#fbfaf6", "--surface": "rgba(255,255,251,0.95)", "--surface-2": "#f4f1ea", "--surface-3": "#ffffff", "--text": "#1b1a17", "--muted": "#68645d" } },
  { id: "alpine", name: "Alpine", mode: "light", accent: "#356b73", vars: { "--bg": "#f0f6f5", "--surface-2": "#e8f0ef", "--surface-3": "#fbffff" } },
  { id: "clay", name: "Clay", mode: "light", accent: "#8a5643", vars: { "--bg": "#f7f1ed", "--surface-2": "#efe4de", "--text": "#241915", "--muted": "#75645d" } },
  { id: "mono", name: "Mono", mode: "light", accent: "#343a40", vars: { "--bg": "#f5f5f5", "--surface-2": "#eeeeee", "--surface-3": "#ffffff", "--text": "#151515", "--muted": "#5d6266" } },
  { id: "linen", name: "Linen", mode: "light", accent: "#9a623c", vars: { "--bg": "#faf4ea", "--surface-2": "#f0e4d5", "--surface-3": "#fffaf3" } },
  { id: "sage", name: "Sage", mode: "light", accent: "#5b745d", vars: { "--bg": "#f0f5ed", "--surface-2": "#e6eee2", "--surface-3": "#fbfff8" } },
  { id: "frost", name: "Frost", mode: "light", accent: "#3d72a4", vars: { "--bg": "#eef5fb", "--surface-2": "#e4edf5", "--surface-3": "#fbfdff" } },
  { id: "mint", name: "Mint", mode: "light", accent: "#28845e", vars: { "--bg": "#eff9f3", "--surface-2": "#e1f1e8", "--surface-3": "#fbfffd" } },
  { id: "glacier", name: "Glacier", mode: "light", accent: "#317fa7", vars: { "--bg": "#edf8fb", "--surface-2": "#e0f0f5", "--surface-3": "#fbfeff" } },
  { id: "circuit", name: "Circuit", mode: "light", accent: "#286f6c", vars: { "--bg": "#eef4f2", "--surface-2": "#e3ebe8", "--surface-3": "#fbfffe", "--text": "#111b1a" } },
  { id: "studio", name: "Studio", mode: "light", accent: "#4f6178", vars: { "--bg": "#f4f3f0", "--surface-2": "#e8e7e2", "--surface-3": "#fdfcf8" } },
  { id: "porcelain", name: "Porcelain", mode: "light", accent: "#4d6a82", vars: { "--bg": "#f7f8fa", "--surface-2": "#eaedf1", "--surface-3": "#ffffff", "--text": "#171d23", "--muted": "#66707a" } },
  { id: "fjord", name: "Fjord", mode: "light", accent: "#2c7a7b", vars: { "--bg": "#eef7f7", "--surface-2": "#e0efef", "--surface-3": "#fbffff", "--text": "#102224" } },
  { id: "amberglass", name: "Amberglass", mode: "light", accent: "#a56611", vars: { "--bg": "#fbf5ea", "--surface-2": "#f1e7d0", "--surface-3": "#fffdf8", "--text": "#261b0c" } },
  { id: "cotton", name: "Cotton", mode: "light", accent: "#4b74a8", vars: { "--bg": "#f9fbff", "--surface-2": "#edf2f8", "--surface-3": "#ffffff", "--text": "#152033", "--muted": "#637083" } },
  { id: "meadow", name: "Meadow", mode: "light", accent: "#4f7d4f", vars: { "--bg": "#f4f8ef", "--surface-2": "#e9f0e1", "--surface-3": "#fcfff7", "--text": "#172116" } },
  { id: "cobalt", name: "Cobalt", mode: "light", accent: "#265fa8", vars: { "--bg": "#f0f5fd", "--surface-2": "#e1eaf7", "--surface-3": "#fbfdff", "--text": "#101a2a" } },
  { id: "coral", name: "Coral", mode: "light", accent: "#bf5b4b", vars: { "--bg": "#fff5f2", "--surface-2": "#f5e7e2", "--surface-3": "#fffdfb", "--text": "#281916" } },
  { id: "seaglass", name: "Sea Glass", mode: "light", accent: "#2f8174", vars: { "--bg": "#edf8f6", "--surface-2": "#dff0ed", "--surface-3": "#fbfffe", "--text": "#10221f" } },
  { id: "pearl", name: "Pearl", mode: "light", accent: "#6c7485", vars: { "--bg": "#fafafa", "--surface-2": "#eeeeef", "--surface-3": "#ffffff", "--text": "#191b20", "--muted": "#606670" } },
  { id: "forest", name: "Forest", mode: "dark", accent: "#7fc8a9", vars: { "--bg": "#101713", "--surface": "rgba(19,28,23,0.95)", "--surface-2": "#17241d", "--surface-3": "#1d2b24" } },
  { id: "oxide", name: "Oxide", mode: "dark", accent: "#f0a46b", vars: { "--bg": "#171311", "--surface-2": "#241a16", "--surface-3": "#2a211d" } },
  { id: "nord", name: "Nord", mode: "dark", accent: "#88c0d0", vars: { "--bg": "#111827", "--surface-2": "#172033", "--surface-3": "#1f2a3e", "--text": "#eceff4" } },
  { id: "espresso", name: "Espresso", mode: "dark", accent: "#d2a46b", vars: { "--bg": "#171210", "--surface-2": "#211916", "--surface-3": "#2a211d" } },
  { id: "ink", name: "Ink", mode: "dark", accent: "#a8c7ff", vars: { "--bg": "#10131a", "--surface-2": "#171b25", "--surface-3": "#1f2532" } },
  { id: "ember", name: "Ember", mode: "dark", accent: "#f06a45", vars: { "--bg": "#171111", "--surface-2": "#251817", "--surface-3": "#2d1e1b" } },
  { id: "carbon", name: "Carbon", mode: "dark", accent: "#9fb2c1", vars: { "--bg": "#111315", "--surface-2": "#191d21", "--surface-3": "#20262b" } },
  { id: "copper", name: "Copper", mode: "dark", accent: "#d08b5b", vars: { "--bg": "#161414", "--surface-2": "#211d1b", "--surface-3": "#29231f" } },
  { id: "harbor", name: "Harbor", mode: "dark", accent: "#6ed3d6", vars: { "--bg": "#0f171a", "--surface-2": "#152226", "--surface-3": "#1d2c31" } },
  { id: "moss", name: "Moss", mode: "dark", accent: "#b1c983", vars: { "--bg": "#121711", "--surface-2": "#1a2218", "--surface-3": "#232c20" } },
  { id: "slate", name: "Slate", mode: "dark", accent: "#b8c2cc", vars: { "--bg": "#121416", "--surface-2": "#1a1e22", "--surface-3": "#232930" } },
  { id: "voltage", name: "Voltage", mode: "dark", accent: "#79b8ff", vars: { "--bg": "#0f1218", "--surface-2": "#151b24", "--surface-3": "#1d2531", "--text": "#edf4ff" } },
  { id: "basalt", name: "Basalt", mode: "dark", accent: "#9dd1d0", vars: { "--bg": "#101314", "--surface-2": "#171c1e", "--surface-3": "#202729", "--text": "#edf5f4" } },
  { id: "pine", name: "Pine", mode: "dark", accent: "#8ccf9f", vars: { "--bg": "#0f1712", "--surface-2": "#162119", "--surface-3": "#1e2b22", "--muted": "#9eb1a5" } },
  { id: "steel", name: "Steel", mode: "dark", accent: "#9ab7d3", vars: { "--bg": "#11161b", "--surface-2": "#18212a", "--surface-3": "#212c36", "--text": "#edf3f8" } },
  { id: "graphene", name: "Graphene", mode: "dark", accent: "#b7c4cf", vars: { "--bg": "#0f1012", "--surface-2": "#16181b", "--surface-3": "#1e2226", "--muted": "#9aa3ab" } },
  { id: "reef", name: "Reef", mode: "dark", accent: "#5fd0bd", vars: { "--bg": "#0d1516", "--surface-2": "#132123", "--surface-3": "#1b2b2e", "--text": "#e9fbf7" } },
  { id: "jade", name: "Jade", mode: "dark", accent: "#66c39b", vars: { "--bg": "#0d1512", "--surface-2": "#14201a", "--surface-3": "#1c2b23", "--text": "#e9f8ef" } },
  { id: "night", name: "Night", mode: "night", accent: "#d7d38f" },
  { id: "midnight", name: "Midnight", mode: "night", accent: "#9bbcff", vars: { "--bg": "#060914", "--surface-2": "#0d1220", "--surface-3": "#141b2c" } },
  { id: "aurora", name: "Aurora", mode: "night", accent: "#81f7d8", vars: { "--bg": "#050c0d", "--surface-2": "#0b1516", "--surface-3": "#112022" } },
  { id: "cyber", name: "Cyber", mode: "night", accent: "#5dffcf", vars: { "--bg": "#020b0c", "--surface-2": "#061516", "--surface-3": "#0b2021" } },
  { id: "terminal-night", name: "Terminal", mode: "night", accent: "#83f28f", vars: { "--bg": "#030604", "--surface-2": "#07100a", "--surface-3": "#0c1810", "--text": "#dfffe5", "--muted": "#92b998" } },
  { id: "obsidian", name: "Obsidian", mode: "night", accent: "#c9b891", vars: { "--bg": "#080808", "--surface-2": "#10100f", "--surface-3": "#171715" } },
  { id: "starlight", name: "Starlight", mode: "night", accent: "#c7d8ff", vars: { "--bg": "#05070d", "--surface-2": "#0b1120", "--surface-3": "#131b2d" } },
  { id: "signal", name: "Signal", mode: "night", accent: "#ffd166", vars: { "--bg": "#080707", "--surface-2": "#120f10", "--surface-3": "#1b1617", "--text": "#fff5da" } },
  { id: "deep-space", name: "Deep Space", mode: "night", accent: "#79d9ff", vars: { "--bg": "#030712", "--surface-2": "#09111e", "--surface-3": "#101a2a", "--text": "#e9f6ff" } },
  { id: "monolith", name: "Monolith", mode: "night", accent: "#d8d8d8", vars: { "--bg": "#050505", "--surface-2": "#0c0c0c", "--surface-3": "#151515", "--text": "#f3f3f3", "--muted": "#ababab" } },
  { id: "cold-lab", name: "Cold Lab", mode: "night", accent: "#8fd3ff", vars: { "--bg": "#03070d", "--surface-2": "#09111a", "--surface-3": "#101b28", "--text": "#edf7ff" } },
  { id: "deepwater", name: "Deepwater", mode: "night", accent: "#61d6d0", vars: { "--bg": "#020708", "--surface-2": "#061012", "--surface-3": "#0d1b1e", "--text": "#ecffff" } },
];

export function themeSwatchStyle(themeOption: Theme): CSSProperties {
  const surface =
    themeOption.vars?.["--surface-3"] ??
    (themeOption.mode === "light" ? "#ffffff" : themeOption.mode === "dark" ? "#222120" : "#111113");
  const bg =
    themeOption.vars?.["--bg"] ??
    (themeOption.mode === "light" ? "#f5f4f1" : themeOption.mode === "dark" ? "#131312" : "#09090b");
  return {
    background: `linear-gradient(135deg, ${bg} 0 36%, ${surface} 36% 68%, ${themeOption.accent} 68% 100%)`,
  };
}
