export interface DiffLine {
  kind: "meta" | "hunk" | "add" | "del" | "context";
  text: string;
  oldLine?: number;
  newLine?: number;
}

export function parseUnifiedDiff(diff: string): DiffLine[] {
  const lines = diff.replace(/\r\n/g, "\n").split("\n");
  const out: DiffLine[] = [];
  let oldNum = 0;
  let newNum = 0;

  for (const line of lines) {
    if (line.startsWith("---") || line.startsWith("+++") || line.startsWith("diff ") || line.startsWith("index ")) {
      out.push({ kind: "meta", text: line });
      continue;
    }
    if (line.startsWith("@@")) {
      const m = line.match(/@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
      if (m) {
        oldNum = Number(m[1]);
        newNum = Number(m[2]);
      }
      out.push({ kind: "hunk", text: line });
      continue;
    }
    if (line.startsWith("+")) {
      out.push({ kind: "add", text: line.slice(1), newLine: newNum > 0 ? newNum++ : undefined });
      continue;
    }
    if (line.startsWith("-")) {
      out.push({ kind: "del", text: line.slice(1), oldLine: oldNum > 0 ? oldNum++ : undefined });
      continue;
    }
    out.push({
      kind: "context",
      text: line.startsWith(" ") ? line.slice(1) : line,
      oldLine: oldNum > 0 ? oldNum++ : undefined,
      newLine: newNum > 0 ? newNum++ : undefined,
    });
  }

  return out;
}

export interface ParsedToolCall {
  action: string;
  path: string;
  content?: string;
  search?: string;
  replace?: string;
  command?: string;
}

function extractXmlTag(block: string, tag: string): string | undefined {
  const open = `<${tag}>`;
  const close = `</${tag}>`;
  const start = block.indexOf(open);
  if (start === -1) return undefined;
  const contentStart = start + open.length;
  const end = block.indexOf(close, contentStart);
  if (end === -1) return undefined;
  return block.slice(contentStart, end);
}

export function parseToolCallsClient(response: string): { cleaned: string; calls: ParsedToolCall[] } {
  const calls: ParsedToolCall[] = [];
  let cleaned = response;
  const open = "<tool_call>";
  const close = "</tool_call>";

  while (true) {
    const start = cleaned.indexOf(open);
    if (start === -1) break;
    const end = cleaned.indexOf(close, start + open.length);
    if (end === -1) break;

    const block = cleaned.slice(start + open.length, end);
    const action = extractXmlTag(block, "action")?.trim() ?? "";
    const path = extractXmlTag(block, "path")?.trim() ?? ".";
    const contentRaw = extractXmlTag(block, "content");
    const searchRaw = extractXmlTag(block, "search");
    const replaceRaw = extractXmlTag(block, "replace");
    const command = extractXmlTag(block, "command")?.trim();

    if (action) {
      calls.push({
        action,
        path,
        content: contentRaw !== undefined ? contentRaw.replace(/^\r?\n/, "").replace(/\r?\n$/, "") : undefined,
        search: searchRaw !== undefined ? searchRaw.replace(/^\r?\n/, "").replace(/\r?\n$/, "") : undefined,
        replace: replaceRaw !== undefined ? replaceRaw.replace(/^\r?\n/, "").replace(/\r?\n$/, "") : undefined,
        command,
      });
    }

    cleaned = cleaned.slice(0, start) + cleaned.slice(end + close.length);
  }

  return { cleaned: cleaned.trim(), calls };
}

export function buildClientPatchDiff(path: string, search: string, replace: string): string {
  const out = [`--- a/${path}`, `+++ b/${path}`, "@@ patch @@"];
  for (const line of search.replace(/\r\n/g, "\n").split("\n")) out.push(`-${line}`);
  for (const line of replace.replace(/\r\n/g, "\n").split("\n")) out.push(`+${line}`);
  return out.join("\n");
}
