import "katex/dist/katex.min.css";
import "highlight.js/styles/github-dark.css";
import {
  Brain,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  WrapText,
} from "lucide-react";
import { memo, useEffect, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import type { Components } from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";

interface Props {
  text: string;
  role: string;
}

// ── Normalise LLM math output to remark-math format ──────────────────────────
function normaliseLatex(raw: string): string {
  return raw
    .replace(/\\\\(begin|end)\{/g, "\\$1{")
    .replace(/\\begin\{align\*?\}/g, "\\begin{aligned}")
    .replace(/\\end\{align\*?\}/g, "\\end{aligned}")
    .replace(/\\begin\{gather\*?\}/g, "\\begin{gathered}")
    .replace(/\\end\{gather\*?\}/g, "\\end{gathered}")
    .replace(
      /\\begin\{equation\*?\}([\s\S]*?)\\end\{equation\*?\}/g,
      (_m, math) => `\n\n$$\n${String(math).trim()}\n$$\n\n`,
    )
    .replace(
      /```(?:latex|math)\s*([\s\S]*?)```/gi,
      (_m, math) => `\n\n$$\n${math.trim()}\n$$\n\n`,
    )
    .replace(/\\\[([\s\S]*?)\\\]/g, (_m, math) => `\n\n$$\n${math.trim()}\n$$\n\n`)
    .replace(/\\\(([\s\S]*?)\\\)/g, (_m, math) => `$${String(math).trim()}$`)
    .replace(
      /(^|[^$])\\begin\{(aligned|alignedat|gathered|multline\*?|split|cases|array|matrix|pmatrix|bmatrix|Bmatrix|vmatrix|Vmatrix)\}([\s\S]*?)\\end\{\2\}/g,
      (_m, prefix, env, math) =>
        `${prefix}\n\n$$\n\\begin{${env}}${math}\\end{${env}}\n$$\n\n`,
    )
    .replace(/<math[^>]*>([\s\S]*?)<\/math>/gi, (_m, math) => `\n\n$$\n${math.trim()}\n$$\n\n`);
}

// ── Strip <tool_call> blocks from visible text ────────────────────────────────
function stripToolCalls(text: string): string {
  let cleaned = text
    .replace(/```xml\s*<tool_call>[\s\S]*?<\/tool_call>\s*```/gi, "")
    .replace(/```\s*<tool_call>[\s\S]*?<\/tool_call>\s*```/gi, "")
    .replace(/<tool_call>[\s\S]*?<\/tool_call>/gi, "");

  const incompleteIndex = cleaned.lastIndexOf("<tool_call>");
  if (incompleteIndex !== -1 && cleaned.indexOf("</tool_call>", incompleteIndex) === -1) {
    let stripStart = incompleteIndex;
    const before = cleaned.slice(0, incompleteIndex);
    if (before.trimEnd().endsWith("```xml")) {
      stripStart = before.lastIndexOf("```xml");
    } else if (before.trimEnd().endsWith("```")) {
      stripStart = before.lastIndexOf("```");
    }
    cleaned = cleaned.slice(0, stripStart);
  }

  return cleaned.trim();
}

// ── Extract optional <think>...</think> reasoning block ──────────────────────
function extractThinking(raw: string): { thinking: string; answer: string; streaming: boolean } {
  const openTag = "<think>";
  const closeTag = "</think>";
  const start = raw.indexOf(openTag);
  if (start === -1) {
    return { thinking: "", answer: raw, streaming: false };
  }
  const end = raw.indexOf(closeTag, start + openTag.length);
  if (end === -1) {
    const thinking = raw.slice(start + openTag.length).trim();
    const answer = raw.slice(0, start).trim();
    return { thinking, answer, streaming: true };
  }
  const thinking = raw.slice(start + openTag.length, end).trim();
  const answer = `${raw.slice(0, start)}${raw.slice(end + closeTag.length)}`.trim();
  return { thinking, answer, streaming: false };
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={`md-code-copy${copied ? " copied" : ""}`}
      title="Copy code"
      onClick={() => {
        navigator.clipboard.writeText(text).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 1400);
      }}
    >
      {copied ? <Check size={11} /> : <Copy size={11} />}
      <span>{copied ? "Copied" : "Copy"}</span>
    </button>
  );
}

let hljs: typeof import("highlight.js").default | null = null;
const HIGHLIGHT_LANGUAGES = [
  "python", "javascript", "typescript", "rust", "cpp", "c", "java", "go",
  "bash", "shell", "sh", "json", "html", "css", "sql", "yaml", "toml",
  "markdown", "r", "latex", "matlab", "haskell", "kotlin", "swift", "php",
  "ruby", "scala", "dart", "lua", "perl", "zig", "diff", "xml",
];

async function loadHljs() {
  if (hljs) return hljs;
  const mod = await import("highlight.js");
  hljs = mod.default;
  return hljs;
}

const LANG_ALIAS: Record<string, string> = {
  ts: "typescript",
  tsx: "typescript",
  js: "javascript",
  jsx: "javascript",
  rs: "rust",
  py: "python",
  sh: "bash",
  yml: "yaml",
  md: "markdown",
};

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [wrapped, setWrapped] = useState(false);
  const lines = useMemo(() => code.split("\n"), [code]);
  const isLong = lines.length > 26;
  const [collapsed, setCollapsed] = useState(false);

  const normalizedLang = LANG_ALIAS[lang.toLowerCase()] ?? lang.toLowerCase();
  const isDiff = normalizedLang === "diff";
  const highlightKey = `${normalizedLang}\u0000${code}`;
  const [highlighted, setHighlighted] = useState<{ key: string; value: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!code || isDiff) return;

    void loadHljs().then((hl) => {
      const validLang = normalizedLang && HIGHLIGHT_LANGUAGES.includes(normalizedLang) ? normalizedLang : null;
      try {
        const result = validLang
          ? hl.highlight(code, { language: validLang, ignoreIllegals: true })
          : hl.highlightAuto(code, HIGHLIGHT_LANGUAGES);
        if (!cancelled) setHighlighted({ key: highlightKey, value: result.value });
      } catch {
        if (!cancelled) setHighlighted(null);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [code, highlightKey, isDiff, normalizedLang]);

  const highlightedHtml = highlighted?.key === highlightKey ? highlighted.value : null;
  const showGutter = lines.length > 1 && !isDiff;

  return (
    <div className={`md-code-block${wrapped ? " wrapped" : ""}${collapsed ? " collapsed" : ""}${isDiff ? " is-diff" : ""}`}>
      <div className="md-code-head">
        <div className="md-code-head-left">
          <Code2 size={12} className="md-code-icon" />
          <span className="md-code-lang">{lang || "code"}</span>
          <span className="md-code-meta">{lines.length} {lines.length === 1 ? "line" : "lines"}</span>
        </div>
        <div className="md-code-head-actions">
          <button
            type="button"
            className={`md-code-tool${wrapped ? " active" : ""}`}
            title={wrapped ? "Disable line wrap" : "Wrap long lines"}
            onClick={() => setWrapped((v) => !v)}
          >
            <WrapText size={11} />
          </button>
          {isLong && (
            <button
              type="button"
              className="md-code-tool"
              title={collapsed ? "Expand code" : "Collapse code"}
              onClick={() => setCollapsed((v) => !v)}
            >
              {collapsed ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
            </button>
          )}
          <CopyButton text={code} />
        </div>
      </div>
      {!collapsed && (
        <div className="md-code-scroll">
          {showGutter && (
            <div className="md-code-gutter" aria-hidden="true">
              {lines.map((_, i) => (
                <span key={i}>{i + 1}</span>
              ))}
            </div>
          )}
          <pre className="md-code-pre">
            {isDiff ? (
              <code className="md-diff-code">
                {lines.map((line, i) => {
                  const cls = line.startsWith("+") && !line.startsWith("+++")
                    ? "diff-add"
                    : line.startsWith("-") && !line.startsWith("---")
                      ? "diff-del"
                      : line.startsWith("@@")
                        ? "diff-hunk"
                        : line.startsWith("---") || line.startsWith("+++")
                          ? "diff-meta"
                          : "";
                  return (
                    <span key={i} className={`md-diff-line ${cls}`}>{line || " "}</span>
                  );
                })}
              </code>
            ) : highlightedHtml ? (
              <code
                className={normalizedLang ? `language-${normalizedLang} hljs` : "hljs"}
                dangerouslySetInnerHTML={{ __html: highlightedHtml }}
              />
            ) : (
              <code className={normalizedLang ? `language-${normalizedLang}` : ""}>{code}</code>
            )}
          </pre>
        </div>
      )}
    </div>
  );
}

const markdownComponents: Components = {
  code({ children, className }) {
    const match = /language-([\w+-]+)/.exec(className ?? "");
    const lang = match?.[1] ?? "";
    const raw = String(children).replace(/\n$/, "");
    const isBlock = raw.includes("\n") || !!match;

    if (!isBlock) {
      return <code className="md-inline-code">{children}</code>;
    }
    return <CodeBlock lang={lang} code={raw} />;
  },
  pre({ children }) {
    return <>{children}</>;
  },
  table({ children, ...props }) {
    return (
      <div className="table-wrap">
        <table className="md-table" {...props}>{children}</table>
      </div>
    );
  },
  a({ children, href, ...props }) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" {...props}>
        {children}
      </a>
    );
  },
};

const katexOptions = {
  throwOnError: false,
  colorIsTextColor: true,
  trust: false,
  strict: "ignore" as const,
};

function ThinkingPanel({ content, streaming }: { content: string; streaming: boolean }) {
  const [open, setOpen] = useState(streaming);
  return (
    <div className={`thinking-panel${streaming ? " streaming" : ""}`}>
      <button
        type="button"
        className="thinking-toggle"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Brain size={13} />
        <span>{streaming ? "Thinking…" : "Reasoning"}</span>
        <ChevronDown size={13} className={open ? "chevron open" : "chevron"} />
      </button>
      {open && <div className="thinking-body">{content}</div>}
    </div>
  );
}

export const MessageRenderer = memo(function MessageRenderer({ text, role }: Props) {
  const withoutToolCalls = stripToolCalls(text);
  const { thinking, answer, streaming } = role === "assistant"
    ? extractThinking(withoutToolCalls)
    : { thinking: "", answer: withoutToolCalls, streaming: false };
  const processed = normaliseLatex(answer);

  return (
    <div className={`msg-rendered msg-rendered-${role}`}>
      {thinking && <ThinkingPanel content={thinking} streaming={streaming} />}
      {processed && (
        <ReactMarkdown
          remarkPlugins={[remarkGfm, remarkMath]}
          rehypePlugins={[[rehypeKatex, katexOptions]]}
          components={markdownComponents}
        >
          {processed}
        </ReactMarkdown>
      )}
    </div>
  );
});
