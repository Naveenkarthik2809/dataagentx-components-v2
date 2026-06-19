"use client";

import { useState, useMemo } from "react";
import { usePipelineGitStore, DiffFile } from "@/stores/pipeline-git-store";
import { Icon } from "@/components/ui/icon";
import Editor from "@monaco-editor/react";

/**
 * Diff Panel — slides in from the right to show file-level changes
 * with Monaco editor displaying the unified diff patch content.
 *
 * Triggered by the "Compare Changes" button in the Git Toolbar which calls
 * `openDiff(pipelineId, lastCommitSha, "HEAD")`.
 *
 * Requirements: 9.1, 9.2, 9.3, 9.4
 */
export function DiffPanel() {
  const diffPanelOpen = usePipelineGitStore((s) => s.diffPanelOpen);
  const diffData = usePipelineGitStore((s) => s.diffData);
  const closeDiff = usePipelineGitStore((s) => s.closeDiff);

  const [selectedFile, setSelectedFile] = useState<DiffFile | null>(null);

  // Compute change counts
  const changeCounts = useMemo(() => {
    if (!diffData) return { added: 0, modified: 0, deleted: 0 };
    return diffData.files.reduce(
      (acc, file) => {
        acc[file.status]++;
        return acc;
      },
      { added: 0, modified: 0, deleted: 0 }
    );
  }, [diffData]);

  if (!diffPanelOpen || !diffData) return null;

  const handleClose = () => {
    setSelectedFile(null);
    closeDiff();
  };

  const handleFileSelect = (file: DiffFile) => {
    setSelectedFile(file);
  };

  return (
    <div
      className="fixed top-0 right-0 h-full w-[500px] z-40 flex flex-col border-l border-outline-variant/30 bg-surface shadow-xl animate-in slide-in-from-right duration-200"
      role="complementary"
      aria-label="Diff panel"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-outline-variant/30 shrink-0">
        <div className="flex items-center gap-2">
          <Icon name="compare_arrows" size={18} className="text-primary" />
          <div>
            <h3 className="text-sm font-semibold text-on-surface">Compare Changes</h3>
            <p className="text-[11px] text-on-surface-variant">
              {diffData.baseRef} → {diffData.headRef}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleClose}
          className="p-1.5 rounded-md text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low transition-colors"
          aria-label="Close diff panel"
        >
          <Icon name="close" size={18} />
        </button>
      </div>

      {/* Change summary badges */}
      <div className="flex items-center gap-3 px-4 py-2 border-b border-outline-variant/20 shrink-0">
        {changeCounts.added > 0 && (
          <span className="flex items-center gap-1 text-xs font-medium text-green-700 bg-green-100 px-2 py-0.5 rounded-full">
            <Icon name="add_circle" size={12} />
            {changeCounts.added} added
          </span>
        )}
        {changeCounts.modified > 0 && (
          <span className="flex items-center gap-1 text-xs font-medium text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full">
            <Icon name="edit" size={12} />
            {changeCounts.modified} modified
          </span>
        )}
        {changeCounts.deleted > 0 && (
          <span className="flex items-center gap-1 text-xs font-medium text-red-700 bg-red-100 px-2 py-0.5 rounded-full">
            <Icon name="remove_circle" size={12} />
            {changeCounts.deleted} deleted
          </span>
        )}
        {diffData.files.length === 0 && (
          <span className="text-xs text-on-surface-variant">No changes found</span>
        )}
      </div>

      {/* File list */}
      <div className="shrink-0 max-h-[240px] overflow-y-auto border-b border-outline-variant/20">
        {diffData.files.map((file) => (
          <FileListItem
            key={file.path}
            file={file}
            isSelected={selectedFile?.path === file.path}
            onSelect={() => handleFileSelect(file)}
          />
        ))}
      </div>

      {/* Diff viewer */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {selectedFile ? (
          <DiffViewer file={selectedFile} />
        ) : (
          <div className="flex flex-col items-center justify-center h-full text-on-surface-variant gap-2">
            <Icon name="description" size={32} className="opacity-40" />
            <p className="text-xs">Select a file to view changes</p>
          </div>
        )}
      </div>
    </div>
  );
}


// ── File List Item ────────────────────────────────────────────────────────

interface FileListItemProps {
  file: DiffFile;
  isSelected: boolean;
  onSelect: () => void;
}

/** Status badge color mapping */
const STATUS_CONFIG: Record<
  DiffFile["status"],
  { label: string; badgeClass: string; iconName: string }
> = {
  added: {
    label: "A",
    badgeClass: "bg-green-100 text-green-700 border-green-200",
    iconName: "note_add",
  },
  modified: {
    label: "M",
    badgeClass: "bg-blue-100 text-blue-700 border-blue-200",
    iconName: "edit_note",
  },
  deleted: {
    label: "D",
    badgeClass: "bg-red-100 text-red-700 border-red-200",
    iconName: "delete",
  },
};

function FileListItem({ file, isSelected, onSelect }: FileListItemProps) {
  const statusCfg = STATUS_CONFIG[file.status];

  // Extract just the filename from the path for display
  const fileName = file.path.split("/").pop() || file.path;
  const dirPath = file.path.includes("/")
    ? file.path.substring(0, file.path.lastIndexOf("/"))
    : "";

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`
        flex items-center gap-2 w-full px-4 py-2 text-left text-xs transition-colors
        ${isSelected
          ? "bg-primary/8 border-l-2 border-l-primary"
          : "hover:bg-surface-container-low border-l-2 border-l-transparent"
        }
      `}
      aria-label={`View diff for ${file.path}`}
      aria-selected={isSelected}
    >
      {/* File icon */}
      <Icon
        name={statusCfg.iconName}
        size={14}
        className="text-on-surface-variant shrink-0"
      />

      {/* File path */}
      <div className="flex-1 min-w-0">
        <span className="font-medium text-on-surface truncate block">{fileName}</span>
        {dirPath && (
          <span className="text-[10px] text-on-surface-variant truncate block">
            {dirPath}
          </span>
        )}
      </div>

      {/* Additions / Deletions */}
      <div className="flex items-center gap-1.5 shrink-0 text-[10px] font-mono">
        {file.additions > 0 && (
          <span className="text-green-600">+{file.additions}</span>
        )}
        {file.deletions > 0 && (
          <span className="text-red-600">-{file.deletions}</span>
        )}
      </div>

      {/* Status badge */}
      <span
        className={`
          shrink-0 w-5 h-5 flex items-center justify-center rounded text-[10px] font-bold border
          ${statusCfg.badgeClass}
        `}
        title={file.status}
      >
        {statusCfg.label}
      </span>
    </button>
  );
}


// ── Diff Viewer ───────────────────────────────────────────────────────────

interface DiffViewerProps {
  file: DiffFile;
}

/**
 * Renders the diff patch content using Monaco Editor with "diff" language mode.
 * The patch field contains unified diff format which Monaco highlights natively.
 *
 * For added files: shows the full patch as the new content.
 * For deleted files: shows the patch with deletion context.
 * For modified files: shows the unified diff with additions/deletions highlighted.
 */
function DiffViewer({ file }: DiffViewerProps) {
  // Determine language from file extension for syntax context in header
  const extension = file.path.split(".").pop()?.toLowerCase() || "";
  const languageMap: Record<string, string> = {
    ts: "typescript",
    tsx: "typescript",
    js: "javascript",
    jsx: "javascript",
    py: "python",
    json: "json",
    yaml: "yaml",
    yml: "yaml",
    sql: "sql",
    md: "markdown",
    css: "css",
    html: "html",
  };
  const fileLanguage = languageMap[extension] || extension;

  return (
    <div className="flex flex-col h-full">
      {/* File header */}
      <div className="flex items-center justify-between px-4 py-2 bg-surface-container-low border-b border-outline-variant/20 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Icon name="description" size={14} className="text-on-surface-variant shrink-0" />
          <span className="text-xs font-mono text-on-surface truncate">
            {file.path}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0 text-[10px]">
          {fileLanguage && (
            <span className="text-on-surface-variant uppercase">{fileLanguage}</span>
          )}
          <span className="text-green-600 font-mono">+{file.additions}</span>
          <span className="text-red-600 font-mono">-{file.deletions}</span>
        </div>
      </div>

      {/* Monaco editor showing the patch */}
      <div className="flex-1 min-h-0">
        <Editor
          height="100%"
          language="plaintext"
          value={file.patch || "// No diff content available"}
          theme="vs-dark"
          options={{
            readOnly: true,
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            lineNumbers: "off",
            renderWhitespace: "boundary",
            fontSize: 12,
            wordWrap: "on",
            contextmenu: false,
            folding: false,
            glyphMargin: false,
            lineDecorationsWidth: 0,
            lineNumbersMinChars: 0,
            overviewRulerLanes: 0,
            hideCursorInOverviewRuler: true,
            overviewRulerBorder: false,
            scrollbar: {
              vertical: "auto",
              horizontal: "auto",
              verticalScrollbarSize: 8,
              horizontalScrollbarSize: 8,
            },
          }}
        />
      </div>
    </div>
  );
}
