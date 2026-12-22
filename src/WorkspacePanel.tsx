import { useEffect, useState } from "react";
import { AlertTriangle, FileText, Folder, FolderOpen, X } from "lucide-react";
import { backend } from "./lib/backend";
import type { FolderContext, FolderFile } from "./types";
import { FileViewerModal } from "./FileViewerModal";
import { fmtBytes } from "./lib/utils";

interface Props {
  folderPath: string;
  onClose: () => void;
}

interface TreeNode {
  name: string;
  path: string;
  isDir: boolean;
  children?: TreeNode[];
  file?: FolderFile;
}

function buildTree(files: FolderFile[]): TreeNode[] {
  const root: TreeNode[] = [];
  const dirMap = new Map<string, TreeNode>();

  for (const file of files) {
    const parts = file.relPath.split("/");
    let current = root;
    let pathSoFar = "";

    for (let i = 0; i < parts.length - 1; i++) {
      const part = parts[i];
      pathSoFar = pathSoFar ? `${pathSoFar}/${part}` : part;
      if (!dirMap.has(pathSoFar)) {
        const node: TreeNode = { name: part, path: pathSoFar, isDir: true, children: [] };
        dirMap.set(pathSoFar, node);
        current.push(node);
      }
      current = dirMap.get(pathSoFar)!.children!;
    }

    const fileName = parts[parts.length - 1];
    current.push({ name: fileName, path: file.relPath, isDir: false, file });
  }

  return root;
}

function TreeItem({
  node,
  depth,
  onFileClick,
}: {
  node: TreeNode;
  depth: number;
  onFileClick: (f: FolderFile) => void;
}) {
  const [open, setOpen] = useState(depth < 2);

  if (node.isDir) {
    return (
      <div className="ws-dir">
        <button
          type="button"
          className="ws-dir-row"
          style={{ paddingLeft: `${8 + depth * 14}px` }}
          onClick={() => setOpen((v) => !v)}
        >
          <span className="ws-icon">
            {open ? <FolderOpen size={13} /> : <Folder size={13} />}
          </span>
          <span className="ws-name">{node.name}/</span>
        </button>
        {open &&
          node.children?.map((child) => (
            <TreeItem key={child.path} node={child} depth={depth + 1} onFileClick={onFileClick} />
          ))}
      </div>
    );
  }

  return (
    <button
      type="button"
      className="ws-file-row"
      style={{ paddingLeft: `${8 + depth * 14}px` }}
      onClick={() => node.file && onFileClick(node.file)}
    >
      <span className="ws-icon">
        <FileText size={13} />
      </span>
      <span className="ws-name">{node.name}</span>
      {node.file && <span className="ws-size">{fmtBytes(node.file.sizeBytes)}</span>}
    </button>
  );
}

export function WorkspacePanel({ folderPath, onClose }: Props) {
  const [ctx, setCtx] = useState<FolderContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<FolderFile | null>(null);

  useEffect(() => {
    let active = true;
    const t = setTimeout(() => {
      setLoading(true);
      setError(null);
      backend
        .readChatFolder(folderPath)
        .then((res) => {
          if (active) setCtx(res);
        })
        .catch((e) => {
          if (active) setError(String(e));
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 0);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [folderPath]);

  const folderName = folderPath.split(/[/\\]/).filter(Boolean).pop() ?? folderPath;
  const tree = ctx ? buildTree(ctx.files) : [];

  return (
    <div className="workspace-panel">
      <div className="workspace-header">
        <span className="workspace-title">
          <FolderOpen size={14} />
          <span>{folderName}</span>
        </span>
        <div className="workspace-header-actions">
          {ctx && (
            <span className="workspace-file-count">
              {ctx.totalFiles} file{ctx.totalFiles !== 1 ? "s" : ""}
              {ctx.truncated && " (truncated)"}
            </span>
          )}
          <button
            type="button"
            className="workspace-close"
            onClick={onClose}
            title="Close workspace panel"
            aria-label="Close workspace panel"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="workspace-tree">
        {loading && <div className="workspace-loading">Scanning folder…</div>}
        {error && (
          <div className="workspace-error">
            <AlertTriangle size={13} /> {error}
          </div>
        )}
        {!loading && !error && ctx && tree.length === 0 && (
          <div className="workspace-empty">No readable files found.</div>
        )}
        {!loading &&
          !error &&
          tree.map((node) => (
            <TreeItem key={node.path} node={node} depth={0} onFileClick={setSelectedFile} />
          ))}
      </div>

      {selectedFile && (
        <FileViewerModal file={selectedFile} onClose={() => setSelectedFile(null)} />
      )}
    </div>
  );
}
