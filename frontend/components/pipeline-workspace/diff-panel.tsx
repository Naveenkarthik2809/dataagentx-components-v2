"use client";

import { useState, useMemo, useEffect, useCallback } from "react";
import { usePipelineGitStore, DiffFile } from "@/stores/pipeline-git-store";
import { Icon } from "@/components/ui/icon";
import Editor from "@monaco-editor/react";

/**
 * Diff Panel — Full-screen modal overlay showing file-level changes
 * with Monaco editor displaying the unified diff patch content.
 *
 * Triggered by the "Compare Changes" flow which calls
 * `openDiff(pipelineId, baseRef, headRef)`.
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

  // Close on Escape key
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedFile(null);
        closeDiff();
      }
    },
    [closeDiff]
  );

  useEffect(() => {
    if (diffPanelOpen) {
      document.addEventListener("keydown", handleKeyDown);
      // Prevent body scroll while modal is open
      document.body.style.overflow = "hidden";
    }
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
    };
  }, [diffPanelOpen, handleKeyDown]);

  if (!diffPanelOpen || !diffData) return null;

  const handleClose = () => {
    setSelectedFile(null);
    closeDiff();
  };

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      handleClose();
    }
  };

  const handleFileSelect = (file: DiffFile) => {
    setSelectedFile(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/50 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={handleBackdropClick}
      role="dialog"
      aria-modal="true"
      aria-label="Compare Changes"
    >
      <div className="relative w-full max-w-5xl h-[85vh] bg-surface rounded-2xl shadow-2xl border border-outline-variant/30 flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-outline-variant/30 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center">
              <Icon name="compare_arrows" size={20} className="text-primary" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-on-surface">Compare Changes</h2>
              <p className="text-xs text-on-surface-variant mt-0.5">
                {diffData.baseRef} → {diffData.headRef}
              </p>
            </div>
          </div>

          {/* Change summary badges */}
          <div className="flex items-center gap-2">
            {changeCounts.added > 0 && (
              <span className="flex items-center gap-1 text-xs font-medium text-green-700 bg-green-100 px-2.5 py-1 rounded-full">
                <Icon name="add_circle" size={12} />
                {changeCounts.added} added
              </span>
            )}
            {changeCounts.modified > 0 && (
              <span className="flex items-center gap-1 text-xs font-medium text-blue-700 bg-blue-100 px-2.5 py-1 rounded-full">
                <Icon name="edit" size={12} />
                {changeCounts.modified} modified
              </span>
            )}
            {changeCounts.deleted > 0 && (
              <span className="flex items-center gap-1 text-xs font-medium text-red-700 bg-red-100 px-2.5 py-1 rounded-full">
                <Icon name="remove_circle" size={12} />
                {changeCounts.deleted} deleted
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="p-2 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low transition-colors"
            aria-label="Close"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        {/* Body — split layout: file list on left, diff viewer on right */}
        <div className="flex-1 min-h-0 flex">
          {/* File list panel */}
          <div className="w-[280px] shrink-0 border-r border-outline-variant/20 flex flex-col">
            <div className="px-4 py-2.5 border-b border-outline-variant/20 bg-surface-container-low/50">
              <span className="text-[11px] font-medium text-on-surface-variant uppercase tracking-wider">
                {diffData.files.length} file{diffData.files.length !== 1 ? "s" : ""} changed
              </span>
            </div>
            <div className="flex-1 overflow-y-auto">
              {diffData.files.length === 0 && (
                <div className="flex flex-col items-center justify-center h-full text-on-surface-variant gap-2 px-4">
                  <Icon name="check_circle" size={28} className="opacity-40" />
                  <p className="text-xs text-center">No changes found between these branches</p>
                </div>
              )}
              {diffData.files.map((file) => (
                <FileListItem
                  key={file.path}
                  file={file}
                  isSelected={selectedFile?.path === file.path}
                  onSelect={() => handleFileSelect(file)}
                />
              ))}
            </div>
          </div>

          {/* Diff viewer panel */}
          <div className="flex-1 min-w-0 flex flex-col">
            {selectedFile ? (
              <DiffViewer file={selectedFile} />
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-on-surface-variant gap-3">
                <Icon name="description" size={40} className="opacity-30" />
                <p className="text-sm">Select a file to view changes</p>
                <p className="text-xs opacity-60">Click any file from the list on the left</p>
              </div>
            )}
          </div>
        </div>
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
        flex items-center gap-2 w-full px-4 py-2.5 text-left text-xs transition-colors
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
 * Renders the diff patch content using Monaco Editor with line-level
 * green/red background highlighting for added/deleted lines (GitHub Desktop style).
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

  // Apply green/red line decorations when the editor mounts
  const handleEditorMount = useCallback((editor: any, monaco: any) => {
    if (!file.patch) return;

    const lines = file.patch.split("\n");
    const addedDecorations: any[] = [];
    const deletedDecorations: any[] = [];

    lines.forEach((line: string, index: number) => {
      const lineNumber = index + 1;
      if (line.startsWith("+") && !line.startsWith("+++")) {
        addedDecorations.push({
          range: new monaco.Range(lineNumber, 1, lineNumber, 1),
          options: {
            isWholeLine: true,
            className: "diff-line-added",
            glyphMarginClassName: "diff-glyph-added",
          },
        });
      } else if (line.startsWith("-") && !line.startsWith("---")) {
        deletedDecorations.push({
          range: new monaco.Range(lineNumber, 1, lineNumber, 1),
          options: {
            isWholeLine: true,
            className: "diff-line-deleted",
            glyphMarginClassName: "diff-glyph-deleted",
          },
        });
      }
    });

    editor.deltaDecorations([], [...addedDecorations, ...deletedDecorations]);
  }, [file.patch]);

  return (
    <div className="flex flex-col h-full">
      {/* Inline styles for diff line highlighting */}
      <style>{`
        .diff-line-added { background-color: rgba(46, 160, 67, 0.15) !important; }
        .diff-line-deleted { background-color: rgba(248, 81, 73, 0.15) !important; }
        .diff-glyph-added { background-color: rgba(46, 160, 67, 0.4) !important; border-left: 3px solid #2ea043 !important; }
        .diff-glyph-deleted { background-color: rgba(248, 81, 73, 0.4) !important; border-left: 3px solid #f85149 !important; }
      `}</style>

      {/* File header */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-surface-container-low border-b border-outline-variant/20 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Icon name="description" size={14} className="text-on-surface-variant shrink-0" />
          <span className="text-xs font-mono text-on-surface truncate">
            {file.path}
          </span>
        </div>
        <div className="flex items-center gap-3 shrink-0 text-[11px]">
          {fileLanguage && (
            <span className="text-on-surface-variant uppercase font-medium">{fileLanguage}</span>
          )}
          <span className="text-green-600 font-mono">+{file.additions}</span>
          <span className="text-red-600 font-mono">-{file.deletions}</span>
        </div>
      </div>

      {/* Monaco editor showing the patch with line highlights */}
      <div className="flex-1 min-h-0">
        <Editor
          key={file.path}
          height="100%"
          language="plaintext"
          value={file.patch || "// No diff content available"}
          theme="vs-dark"
          onMount={handleEditorMount}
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
            glyphMargin: true,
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
