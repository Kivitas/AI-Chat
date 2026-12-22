import { useEffect, useMemo, useRef, useState } from "react";

let hljsPromise: Promise<typeof import("highlight.js").default> | null = null;

function getHljs() {
  if (!hljsPromise) {
    hljsPromise = import("highlight.js").then((m) => m.default);
  }
  return hljsPromise;
}

function mapExtToLang(relPath: string): string {
  const lower = relPath.toLowerCase();
  if (lower.endsWith(".ts") || lower.endsWith(".tsx")) return "typescript";
  if (lower.endsWith(".js") || lower.endsWith(".jsx") || lower.endsWith(".mjs")) return "javascript";
  if (lower.endsWith(".rs")) return "rust";
  if (lower.endsWith(".py")) return "python";
  if (lower.endsWith(".css")) return "css";
  if (lower.endsWith(".html") || lower.endsWith(".xml")) return "xml";
  if (lower.endsWith(".json")) return "json";
  if (lower.endsWith(".md")) return "markdown";
  if (lower.endsWith(".toml")) return "ini";
  if (lower.endsWith(".yml") || lower.endsWith(".yaml")) return "yaml";
  if (lower.endsWith(".sh")) return "bash";
  if (lower.endsWith(".sql")) return "sql";
  if (lower.endsWith(".go")) return "go";
  return "";
}

interface CodeEditorSurfaceProps {
  relPath: string;
  value: string;
  onChange: (next: string) => void;
}

export function CodeEditorSurface({ relPath, value, onChange }: CodeEditorSurfaceProps) {
  const lang = useMemo(() => mapExtToLang(relPath), [relPath]);
  const lineCount = useMemo(() => value.split("\n").length, [value]);
  const [highlighted, setHighlighted] = useState<{ key: string; html: string } | null>(null);
  const preRef = useRef<HTMLPreElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);

  const key = `${lang}\u0000${value}`;

  useEffect(() => {
    let cancelled = false;
    if (!value) return;
    void getHljs().then((hl) => {
      try {
        const res = lang
          ? hl.highlight(value, { language: lang, ignoreIllegals: true })
          : hl.highlightAuto(value);
        if (!cancelled) setHighlighted({ key, html: res.value });
      } catch {
        if (!cancelled) setHighlighted(null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [key, lang, value]);

  function syncScroll() {
    const ta = taRef.current;
    if (!ta) return;
    if (preRef.current) {
      preRef.current.scrollTop = ta.scrollTop;
      preRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop;
    }
  }

  const html = highlighted?.key === key ? highlighted.html : null;

  return (
    <div className="code-editor-surface">
      <div className="code-gutter" ref={gutterRef} aria-hidden="true">
        {Array.from({ length: Math.min(lineCount, 1000) }, (_, i) => (
          <span key={i}>{i + 1}</span>
        ))}
      </div>
      <div className="code-stack">
        <pre ref={preRef} className="code-highlight-layer" aria-hidden="true">
          {html ? (
            <code
              className={lang ? `language-${lang} hljs` : "hljs"}
              dangerouslySetInnerHTML={{ __html: `${html}\n` }}
            />
          ) : (
            <code>{`${value}\n`}</code>
          )}
        </pre>
        <textarea
          ref={taRef}
          className="code-textarea overlay"
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          value={value}
          onScroll={syncScroll}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    </div>
  );
}
