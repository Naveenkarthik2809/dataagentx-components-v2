"use client";

import React, { useState, useCallback, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/ui/icon";
import { usePipelineGitStore } from "@/stores/pipeline-git-store";
import type { GitSidebarPanel, BranchInfo, ConflictSection, ConflictResolution, CommitHistoryItem, ChangedFile } from "@/stores/pipeline-git-store";

// ── Sidebar Shell ───────────────────────────────────────────────────────────

interface GitSidebarProps {
  panel: NonNullable<GitSidebarPanel>;
}

export function GitSidebar({ panel }: GitSidebarProps) {
  const closeSidebar = usePipelineGitStore((s) => s.closeSidebar);
  const [width, setWidth] = useState(380);

  const handleResizeStart = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      const startX = e.clientX;
      const startWidth = width;
      const handleMouseMove = (ev: MouseEvent) => {
        const delta = startX - ev.clientX;
        const newWidth = Math.min(Math.max(startWidth + delta, 300), 600);
        setWidth(newWidth);
      };
      const handleMouseUp = () => {
        document.removeEventListener("mousemove", handleMouseMove);
        document.removeEventListener("mouseup", handleMouseUp);
      };
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
    },
    [width]
  );

  return (
    <div
      className="absolute top-[64px] right-3 bottom-3 z-40 bg-surface-container-lowest/95 backdrop-blur-sm border border-outline/40 rounded-2xl shadow-lg overflow-hidden flex flex-col transition-all duration-200"
      style={{ width: `${width}px`, maxWidth: "50vw" }}
    >
      {/* Resize handle — left edge */}
      <div
        className="absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize opacity-0 hover:opacity-100 hover:bg-primary/30 active:opacity-100 active:bg-primary/50 z-10 transition-opacity rounded-l-2xl"
        onMouseDown={handleResizeStart}
      />

      {/* Header */}
      <SidebarHeader panel={panel} onClose={closeSidebar} />

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        {panel === "commit" && <CommitPanel />}
        {panel === "compare" && <ComparePanel />}
        {panel === "create-branch" && <CreateBranchPanel />}
        {panel === "conflicts" && <ConflictsPanel />}
        {panel === "history" && <CommitHistoryPanel />}
      </div>
    </div>
  );
}

// ── Header ──────────────────────────────────────────────────────────────────

const PANEL_TITLES: Record<NonNullable<GitSidebarPanel>, string> = {
  commit: "Commit Changes",
  compare: "Compare Changes",
  "create-branch": "Create Branch",
  conflicts: "Resolve Conflicts",
  history: "Commit History",
};

const PANEL_ICONS: Record<NonNullable<GitSidebarPanel>, string> = {
  commit: "commit",
  compare: "compare_arrows",
  "create-branch": "add_circle",
  conflicts: "warning",
  history: "history",
};

function SidebarHeader({ panel, onClose }: { panel: NonNullable<GitSidebarPanel>; onClose: () => void }) {
  return (
    <div className="flex items-center justify-between px-4 py-3 border-b border-outline-variant/30 shrink-0">
      <div className="flex items-center gap-2">
        <Icon name={PANEL_ICONS[panel]} size={18} className="text-primary" />
        <h3 className="text-sm font-semibold text-on-surface">{PANEL_TITLES[panel]}</h3>
      </div>
      <button
        type="button"
        onClick={onClose}
        className="p-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low rounded-lg transition-colors"
        aria-label="Close"
      >
        <Icon name="close" size={16} />
      </button>
    </div>
  );
}


// ── Commit Panel ────────────────────────────────────────────────────────────

function CommitPanel() {
  const config = usePipelineGitStore((s) => s.config);
  const push = usePipelineGitStore((s) => s.push);
  const fetchStatus = usePipelineGitStore((s) => s.fetchStatus);
  const discardChanges = usePipelineGitStore((s) => s.discardChanges);
  const changedFiles = usePipelineGitStore((s) => s.changedFiles);
  const changedFilesLoading = usePipelineGitStore((s) => s.changedFilesLoading);
  const operationInProgress = usePipelineGitStore((s) => s.operationInProgress);
  const closeSidebar = usePipelineGitStore((s) => s.closeSidebar);

  const [summary, setSummary] = useState("");
  const [description, setDescription] = useState("");
  const [descExpanded, setDescExpanded] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set());
  const [diffModal, setDiffModal] = useState<{ path: string; localContent: string; remoteContent: string } | null>(null);
  const summaryRef = useRef<HTMLInputElement>(null);

  const pipelineId = config?.pipelineId || "";
  const currentBranch = config?.currentBranch || "main";
  const isBusy = operationInProgress !== null;

  // Fetch changed files when panel opens (guarded to prevent double-invoke)
  const fetchedRef = useRef(false);
  useEffect(() => {
    if (pipelineId && !fetchedRef.current) {
      fetchedRef.current = true;
      fetchStatus(pipelineId);
    }
  }, [pipelineId, fetchStatus]);

  // Auto-select all files when changedFiles updates
  useEffect(() => {
    setSelectedFiles(new Set(changedFiles.map((f) => f.path)));
  }, [changedFiles]);

  useEffect(() => {
    summaryRef.current?.focus();
  }, []);

  const toggleFile = useCallback((path: string) => {
    setSelectedFiles((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  }, []);

  const selectAll = useCallback(() => {
    setSelectedFiles(new Set(changedFiles.map((f) => f.path)));
  }, [changedFiles]);

  const deselectAll = useCallback(() => {
    setSelectedFiles(new Set());
  }, []);

  const handleDiscard = useCallback(
    async (path: string) => {
      if (!pipelineId) return;
      await discardChanges(pipelineId, [path]);
      setSelectedFiles((prev) => {
        const next = new Set(prev);
        next.delete(path);
        return next;
      });
    },
    [pipelineId, discardChanges]
  );

  const handleDiscardAll = useCallback(async () => {
    if (!pipelineId || changedFiles.length === 0) return;
    await discardChanges(
      pipelineId,
      changedFiles.map((f) => f.path)
    );
    setSelectedFiles(new Set());
  }, [pipelineId, changedFiles, discardChanges]);

  const handleViewDiff = useCallback(
    async (path: string) => {
      if (!pipelineId) return;
      try {
        const { apiClient } = await import("@/lib/api/client");
        const currentBranch = config?.currentBranch || "main";
        const res = await apiClient.get<{ local: string; remote: string }>(
          `/pipeline-git/${encodeURIComponent(pipelineId)}/file-diff`,
          { path, branch: currentBranch }
        );
        if (res.success && res.data) {
          setDiffModal({
            path,
            localContent: res.data.local ?? "",
            remoteContent: res.data.remote ?? "",
          });
        }
      } catch {
        // Non-critical
      }
    },
    [pipelineId, config?.currentBranch]
  );

  const handleCommit = async () => {
    if (!summary.trim() || !pipelineId || selectedFiles.size === 0) return;
    const message = description.trim()
      ? `${summary.trim()}\n\n${description.trim()}`
      : summary.trim();
    // Save current canvas state to DB drafts BEFORE pushing
    try {
      const { usePipelineBuilderStore } = await import("@/stores/pipeline-builder-store");
      await usePipelineBuilderStore.getState().saveAllProgress();
    } catch {
      // Non-critical
    }
    await push(pipelineId, currentBranch, message);
    setSummary("");
    setDescription("");
    closeSidebar();
  };

  const canCommit = summary.trim().length > 0 && selectedFiles.size > 0 && changedFiles.length > 0 && !isBusy;

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {/* Branch context */}
        <div className="flex items-center gap-2 px-3 py-2 bg-surface-container-low rounded-lg">
          <Icon name="fork_right" size={14} className="text-on-surface-variant" />
          <span className="text-xs text-on-surface-variant">
            Committing to <span className="font-medium text-on-surface">{currentBranch}</span>
          </span>
        </div>

        {/* Summary input */}
        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-on-surface-variant uppercase tracking-wider">
            Summary <span className="text-error">*</span>
          </label>
          <input
            ref={summaryRef}
            type="text"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && canCommit) {
                e.preventDefault();
                handleCommit();
              }
            }}
            placeholder="Describe your changes..."
            maxLength={72}
            className="w-full px-3 py-2 text-sm border border-outline-variant/30 rounded-lg bg-surface-container-lowest text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
          />
          <div className="flex justify-between">
            <span className="text-[10px] text-on-surface-variant/60">Required, max 72 characters</span>
            <span className={`text-[10px] ${summary.length > 60 ? "text-error" : "text-on-surface-variant/60"}`}>
              {summary.length}/72
            </span>
          </div>
        </div>

        {/* Description (expandable) */}
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => setDescExpanded(!descExpanded)}
            className="flex items-center gap-1 text-xs font-medium text-on-surface-variant hover:text-on-surface transition-colors"
          >
            <Icon name={descExpanded ? "expand_less" : "expand_more"} size={14} />
            Description
            <span className="text-on-surface-variant/50 font-normal">(optional)</span>
          </button>
          {descExpanded && (
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add a more detailed description..."
              rows={4}
              className="w-full px-3 py-2 text-sm border border-outline-variant/30 rounded-lg bg-surface-container-lowest text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none resize-y min-h-[80px] transition-colors"
            />
          )}
        </div>

        {/* Changed files list */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-on-surface-variant uppercase tracking-wider">
              Changes
              {changedFiles.length > 0 && (
                <span className="ml-1.5 text-on-surface font-normal normal-case">
                  ({selectedFiles.size}/{changedFiles.length} selected)
                </span>
              )}
            </span>
            <div className="flex items-center gap-1">
              {changedFiles.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={selectedFiles.size === changedFiles.length ? deselectAll : selectAll}
                    className="text-[10px] font-medium text-primary hover:text-primary/80 px-1.5 py-0.5 rounded transition-colors"
                  >
                    {selectedFiles.size === changedFiles.length ? "Deselect All" : "Select All"}
                  </button>
                  <button
                    type="button"
                    onClick={handleDiscardAll}
                    disabled={isBusy}
                    className="text-[10px] font-medium text-error hover:text-error/80 px-1.5 py-0.5 rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    title="Discard all changes"
                  >
                    Discard All
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Loading state */}
          {changedFilesLoading && (
            <div className="flex items-center justify-center py-6">
              <svg className="animate-spin mr-2" width="14" height="14" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
              </svg>
              <span className="text-xs text-on-surface-variant">Detecting changes...</span>
            </div>
          )}

          {/* Empty state */}
          {!changedFilesLoading && changedFiles.length === 0 && (
            <div className="flex flex-col items-center justify-center py-6 text-center">
              <Icon name="check_circle" size={24} className="text-tertiary mb-1.5" />
              <p className="text-xs text-on-surface-variant">No changes to commit</p>
              <p className="text-[10px] text-on-surface-variant/60 mt-0.5">Your pipeline is up to date with remote</p>
            </div>
          )}

          {/* File list */}
          {!changedFilesLoading && changedFiles.length > 0 && (
            <div className="rounded-lg border border-outline-variant/20 overflow-hidden divide-y divide-outline-variant/10">
              {changedFiles.map((file) => (
                <ChangedFileRow
                  key={file.path}
                  file={file}
                  isSelected={selectedFiles.has(file.path)}
                  onToggle={() => toggleFile(file.path)}
                  onDiscard={() => handleDiscard(file.path)}
                  onViewDiff={() => handleViewDiff(file.path)}
                  disabled={isBusy}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Footer with action button */}
      <div className="border-t border-outline-variant/30 px-4 py-3 shrink-0">
        <button
          type="button"
          onClick={handleCommit}
          disabled={!canCommit}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-primary text-on-primary font-medium text-sm rounded-lg transition-colors hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {operationInProgress === "push" ? (
            <svg className="animate-spin" width="14" height="14" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
            </svg>
          ) : (
            <Icon name="cloud_upload" size={16} />
          )}
          Commit &amp; Push
          {selectedFiles.size > 0 && (
            <span className="text-on-primary/70 text-xs">
              ({selectedFiles.size} file{selectedFiles.size !== 1 ? "s" : ""})
            </span>
          )}
        </button>
      </div>

      {/* Diff modal */}
      {diffModal && (
        <FileDiffModal
          path={diffModal.path}
          localContent={diffModal.localContent}
          remoteContent={diffModal.remoteContent}
          onClose={() => setDiffModal(null)}
        />
      )}
    </div>
  );
}

// ── Changed File Row ────────────────────────────────────────────────────────

interface ChangedFileRowProps {
  file: { path: string; status: "added" | "modified" | "deleted"; additions: number; deletions: number };
  isSelected: boolean;
  onToggle: () => void;
  onDiscard: () => void;
  onViewDiff: () => void;
  disabled: boolean;
}

function ChangedFileRow({ file, isSelected, onToggle, onDiscard, onViewDiff, disabled }: ChangedFileRowProps) {
  const statusConfig: Record<string, { label: string; cls: string; icon: string }> = {
    added: { label: "A", cls: "bg-tertiary/20 text-tertiary", icon: "add" },
    modified: { label: "M", cls: "bg-primary/20 text-primary", icon: "edit" },
    deleted: { label: "D", cls: "bg-error/20 text-error", icon: "remove" },
  };
  const cfg = statusConfig[file.status] || { label: "?", cls: "bg-outline/20 text-on-surface-variant", icon: "help" };

  return (
    <div className="flex items-center gap-2 px-3 py-2 hover:bg-surface-container-low/50 transition-colors group">
      <input
        type="checkbox"
        checked={isSelected}
        onChange={onToggle}
        disabled={disabled}
        className="h-3.5 w-3.5 rounded border-outline-variant/50 text-primary focus:ring-primary shrink-0 disabled:opacity-50"
        aria-label={`Include ${file.path} in commit`}
      />
      <span className={`inline-flex items-center justify-center w-5 h-5 text-[10px] font-bold rounded shrink-0 ${cfg.cls}`}>
        {cfg.label}
      </span>
      <span className="text-xs text-on-surface truncate flex-1 font-mono" title={file.path}>
        {file.path}
      </span>
      <span className="text-[10px] text-on-surface-variant font-mono shrink-0">
        {file.additions > 0 && <span className="text-tertiary">+{file.additions}</span>}
        {file.deletions > 0 && <span className="text-error ml-1">-{file.deletions}</span>}
      </span>
      <button
        type="button"
        onClick={onViewDiff}
        className="opacity-0 group-hover:opacity-100 p-1 text-on-surface-variant hover:text-primary rounded transition-all shrink-0"
        title="View diff"
        aria-label={`View diff for ${file.path}`}
      >
        <Icon name="difference" size={13} />
      </button>
      <button
        type="button"
        onClick={onDiscard}
        disabled={disabled}
        className="opacity-0 group-hover:opacity-100 p-1 text-on-surface-variant hover:text-error rounded transition-all disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
        title="Discard this change"
        aria-label={`Discard changes to ${file.path}`}
      >
        <Icon name="undo" size={13} />
      </button>
    </div>
  );
}

// ── File Diff Modal ─────────────────────────────────────────────────────────

interface FileDiffModalProps {
  path: string;
  localContent: string;
  remoteContent: string;
  onClose: () => void;
}

function FileDiffModal({ path, localContent, remoteContent, onClose }: FileDiffModalProps) {
  // Close on Escape
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [onClose]);

  const MonacoEditor = React.useMemo(
    () =>
      require("next/dynamic").default(
        () => import("@monaco-editor/react").then((m: any) => m.default),
        { ssr: false, loading: () => <div className="flex h-full items-center justify-center text-xs text-on-surface-variant">Loading editor…</div> }
      ),
    []
  );

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-8 bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div
        className="relative w-full max-w-6xl h-[85vh] bg-surface rounded-2xl shadow-2xl border border-outline-variant/30 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-outline-variant/30 bg-surface-container-low shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Icon name="difference" size={18} className="text-primary shrink-0" />
            <h3 className="text-sm font-semibold text-on-surface shrink-0">File Diff</h3>
            <span className="text-xs font-mono text-on-surface-variant bg-surface-container-high px-2 py-0.5 rounded truncate">
              {path}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-container rounded-lg transition-colors shrink-0"
            aria-label="Close diff"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        {/* Side-by-side diff panels */}
        <div className="flex-1 grid grid-cols-2 gap-px bg-outline-variant/20 overflow-hidden min-h-0">
          {/* Remote (before) */}
          <div className="flex flex-col bg-surface-container-lowest overflow-hidden">
            <div className="flex items-center gap-1.5 px-3 py-2 border-b border-outline-variant/20 shrink-0">
              <Icon name="cloud" size={14} className="text-secondary" />
              <span className="text-[11px] font-label font-medium text-secondary">Remote (on branch)</span>
            </div>
            <div className="flex-1 min-h-0">
              <MonacoEditor
                height="100%"
                language="yaml"
                value={remoteContent || "// File does not exist on remote"}
                theme="vs-dark"
                options={{
                  readOnly: true,
                  minimap: { enabled: false },
                  lineNumbers: "on",
                  fontSize: 12,
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                  renderLineHighlight: "none",
                  domReadOnly: true,
                  wordWrap: "on",
                }}
              />
            </div>
          </div>

          {/* Local (after) */}
          <div className="flex flex-col bg-surface-container-lowest overflow-hidden">
            <div className="flex items-center gap-1.5 px-3 py-2 border-b border-outline-variant/20 shrink-0">
              <Icon name="computer" size={14} className="text-primary" />
              <span className="text-[11px] font-label font-medium text-primary">Local (your changes)</span>
            </div>
            <div className="flex-1 min-h-0">
              <MonacoEditor
                height="100%"
                language="yaml"
                value={localContent || "// File deleted locally"}
                theme="vs-dark"
                options={{
                  readOnly: true,
                  minimap: { enabled: false },
                  lineNumbers: "on",
                  fontSize: 12,
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                  renderLineHighlight: "none",
                  domReadOnly: true,
                  wordWrap: "on",
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

// ── Compare Panel ───────────────────────────────────────────────────────────

function ComparePanel() {
  const config = usePipelineGitStore((s) => s.config);
  const branches = usePipelineGitStore((s) => s.branches);
  const fetchBranches = usePipelineGitStore((s) => s.fetchBranches);
  const openDiff = usePipelineGitStore((s) => s.openDiff);
  const diffData = usePipelineGitStore((s) => s.diffData);
  const operationInProgress = usePipelineGitStore((s) => s.operationInProgress);
  const lastCommitSha = usePipelineGitStore((s) => s.lastCommitSha);

  const [compareBranch, setCompareBranch] = useState("");
  const pipelineId = config?.pipelineId || "";
  const currentBranch = config?.currentBranch || "main";

  useEffect(() => {
    if (pipelineId) {
      fetchBranches(pipelineId);
    }
  }, [pipelineId, fetchBranches]);

  const handleCompare = async () => {
    if (!pipelineId || !compareBranch) return;
    await openDiff(pipelineId, compareBranch, currentBranch);
  };

  const statusBadge = (status: string) => {
    const map: Record<string, { label: string; cls: string }> = {
      added: { label: "A", cls: "bg-tertiary/20 text-tertiary" },
      modified: { label: "M", cls: "bg-primary/20 text-primary" },
      deleted: { label: "D", cls: "bg-error/20 text-error" },
    };
    const cfg = map[status] || { label: "?", cls: "bg-outline/20 text-on-surface-variant" };
    return (
      <span className={`inline-flex items-center justify-center w-5 h-5 text-[10px] font-bold rounded ${cfg.cls}`}>
        {cfg.label}
      </span>
    );
  };

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-4 space-y-4">
        {/* Branch comparison dropdown */}
        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-on-surface-variant uppercase tracking-wider">
            Compare with branch
          </label>
          <div className="relative">
            <select
              value={compareBranch}
              onChange={(e) => setCompareBranch(e.target.value)}
              className="w-full appearance-none px-3 py-2 pr-8 text-sm border border-outline-variant/30 rounded-lg bg-surface-container-lowest text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="">Select a branch...</option>
              {branches
                .filter((b) => b.name !== currentBranch)
                .map((b) => (
                  <option key={b.name} value={b.name}>
                    {b.name}
                  </option>
                ))}
            </select>
            <Icon name="expand_more" size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant" />
          </div>
        </div>

        {/* Compare button */}
        <button
          type="button"
          onClick={handleCompare}
          disabled={!compareBranch || operationInProgress !== null}
          className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-primary/10 text-primary font-medium text-sm rounded-lg border border-primary/20 transition-colors hover:bg-primary/20 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Icon name="compare_arrows" size={16} />
          Compare
        </button>

        {/* Info */}
        {compareBranch && (
          <div className="flex items-center gap-2 px-3 py-2 bg-surface-container-low rounded-lg text-xs text-on-surface-variant">
            <Icon name="info" size={13} />
            <span>
              Comparing <span className="font-medium text-on-surface">{compareBranch}</span> → <span className="font-medium text-on-surface">{currentBranch}</span>
            </span>
          </div>
        )}
      </div>

      {/* File list with diff indicators */}
      {diffData && diffData.files.length > 0 && (
        <div className="flex-1 overflow-y-auto border-t border-outline-variant/20">
          <div className="px-4 py-2 bg-surface-container-low/50">
            <span className="text-[10px] font-medium text-on-surface-variant uppercase tracking-wider">
              {diffData.files.length} file{diffData.files.length !== 1 ? "s" : ""} changed
            </span>
          </div>
          <div className="divide-y divide-outline-variant/10">
            {diffData.files.map((file) => (
              <div
                key={file.path}
                className="flex items-center gap-2 px-4 py-2.5 hover:bg-surface-container-low/50 transition-colors cursor-pointer"
              >
                {statusBadge(file.status)}
                <span className="text-xs text-on-surface truncate flex-1 font-mono">{file.path}</span>
                <span className="text-[10px] text-on-surface-variant font-mono shrink-0">
                  {file.additions > 0 && <span className="text-tertiary">+{file.additions}</span>}
                  {file.deletions > 0 && <span className="text-error ml-1">-{file.deletions}</span>}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {diffData && diffData.files.length === 0 && (
        <div className="flex-1 flex flex-col items-center justify-center px-4 text-center">
          <Icon name="check_circle" size={32} className="text-tertiary mb-2" />
          <p className="text-sm font-medium text-on-surface">No differences</p>
          <p className="text-xs text-on-surface-variant mt-1">Both branches are identical.</p>
        </div>
      )}
    </div>
  );
}

// ── Create Branch Panel ─────────────────────────────────────────────────────

function CreateBranchPanel() {
  const config = usePipelineGitStore((s) => s.config);
  const createBranch = usePipelineGitStore((s) => s.createBranch);
  const operationInProgress = usePipelineGitStore((s) => s.operationInProgress);
  const closeSidebar = usePipelineGitStore((s) => s.closeSidebar);

  const [branchName, setBranchName] = useState("");
  const [validationError, setValidationError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const pipelineId = config?.pipelineId || "";
  const currentBranch = config?.currentBranch || "main";
  const isBusy = operationInProgress !== null;

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Git ref validation
  const validateBranchName = (name: string): string => {
    if (!name.trim()) return "";
    if (/\s/.test(name)) return "Branch name cannot contain spaces";
    if (/\.\./.test(name)) return "Cannot contain consecutive dots (..)";
    if (/[~^:?*\[\\]/.test(name)) return "Contains invalid characters (~^:?*[\\)";
    if (name.startsWith("-")) return "Cannot start with a hyphen";
    if (name.endsWith(".")) return "Cannot end with a dot";
    if (name.endsWith(".lock")) return "Cannot end with .lock";
    if (name.startsWith("/") || name.endsWith("/")) return "Cannot start/end with a slash";
    if (/\/\//.test(name)) return "Cannot contain consecutive slashes";
    return "";
  };

  const handleNameChange = (value: string) => {
    setBranchName(value);
    setValidationError(validateBranchName(value));
  };

  const handleCreate = async () => {
    if (!branchName.trim() || !pipelineId || validationError) return;
    await createBranch(pipelineId, currentBranch, branchName.trim());
    setBranchName("");
    closeSidebar();
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 px-4 py-4 space-y-4">
        {/* Source branch indicator */}
        <div className="flex items-center gap-2 px-3 py-2 bg-surface-container-low rounded-lg">
          <Icon name="fork_right" size={14} className="text-on-surface-variant" />
          <span className="text-xs text-on-surface-variant">
            From: <span className="font-medium text-on-surface">{currentBranch}</span>
          </span>
        </div>

        {/* Branch name input */}
        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-on-surface-variant uppercase tracking-wider">
            Branch name
          </label>
          <input
            ref={inputRef}
            type="text"
            value={branchName}
            onChange={(e) => handleNameChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleCreate();
              }
            }}
            placeholder="feature/my-new-branch"
            className={`w-full px-3 py-2 text-sm border rounded-lg bg-surface-container-lowest text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none transition-colors ${
              validationError
                ? "border-error focus:border-error"
                : "border-outline-variant/30 focus:border-primary"
            }`}
          />
          {validationError && (
            <p className="text-xs text-error flex items-center gap-1">
              <Icon name="error" size={12} />
              {validationError}
            </p>
          )}
          {branchName.trim() && !validationError && (
            <p className="text-xs text-tertiary flex items-center gap-1">
              <Icon name="check_circle" size={12} />
              Valid branch name
            </p>
          )}
        </div>
      </div>

      {/* Footer with action button */}
      <div className="border-t border-outline-variant/30 px-4 py-3 shrink-0">
        <button
          type="button"
          onClick={handleCreate}
          disabled={!branchName.trim() || !!validationError || isBusy}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-primary text-on-primary font-medium text-sm rounded-lg transition-colors hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isBusy ? (
            <svg className="animate-spin" width="14" height="14" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
            </svg>
          ) : (
            <Icon name="add_circle" size={16} />
          )}
          Create Branch
        </button>
      </div>
    </div>
  );
}

// ── Conflicts Panel ─────────────────────────────────────────────────────────

function ConflictsPanel() {
  const config = usePipelineGitStore((s) => s.config);
  const conflicts = usePipelineGitStore((s) => s.conflicts);
  const resolveConflicts = usePipelineGitStore((s) => s.resolveConflicts);
  const cancelConflictResolution = usePipelineGitStore((s) => s.cancelConflictResolution);
  const operationInProgress = usePipelineGitStore((s) => s.operationInProgress);
  const closeSidebar = usePipelineGitStore((s) => s.closeSidebar);

  const pipelineId = config?.pipelineId || "";
  const isBusy = operationInProgress !== null;

  const [resolutions, setResolutions] = useState<Record<string, "ours" | "theirs" | "manual">>({});

  const setResolution = (conflictId: string, resolution: "ours" | "theirs" | "manual") => {
    setResolutions((prev) => ({ ...prev, [conflictId]: resolution }));
  };

  const allResolved = conflicts.every((c) => resolutions[c.id]);

  const handleResolveAll = async () => {
    if (!pipelineId || !allResolved) return;
    const resolvedList: ConflictResolution[] = conflicts.map((c) => ({
      conflictId: c.id,
      resolution: resolutions[c.id] || "ours",
    }));
    await resolveConflicts(pipelineId, resolvedList);
    closeSidebar();
  };

  const handleCancel = () => {
    cancelConflictResolution();
    closeSidebar();
  };

  if (conflicts.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center px-4 text-center">
        <Icon name="check_circle" size={32} className="text-tertiary mb-2" />
        <p className="text-sm font-medium text-on-surface">No conflicts</p>
        <p className="text-xs text-on-surface-variant mt-1">All changes merged cleanly.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        {/* Conflict count badge */}
        <div className="flex items-center gap-2 px-3 py-2 bg-error/10 border border-error/20 rounded-lg">
          <Icon name="warning" size={14} className="text-error" />
          <span className="text-xs font-medium text-error">
            {conflicts.length} conflict{conflicts.length !== 1 ? "s" : ""} detected
          </span>
        </div>

        {/* Conflict list */}
        {conflicts.map((conflict) => (
          <div
            key={conflict.id}
            className="border border-outline-variant/30 rounded-lg overflow-hidden"
          >
            <div className="px-3 py-2 bg-surface-container-low/50 border-b border-outline-variant/20">
              <p className="text-xs font-mono text-on-surface truncate">{conflict.filePath}</p>
              <p className="text-[10px] text-on-surface-variant">{conflict.sectionName}</p>
            </div>
            <div className="px-3 py-2 flex items-center gap-2">
              <ResolutionToggle
                label="Keep Current"
                active={resolutions[conflict.id] === "ours"}
                onClick={() => setResolution(conflict.id, "ours")}
              />
              <ResolutionToggle
                label="Accept Incoming"
                active={resolutions[conflict.id] === "theirs"}
                onClick={() => setResolution(conflict.id, "theirs")}
              />
              <ResolutionToggle
                label="Manual Edit"
                active={resolutions[conflict.id] === "manual"}
                onClick={() => setResolution(conflict.id, "manual")}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Footer */}
      <div className="border-t border-outline-variant/30 px-4 py-3 shrink-0 space-y-2">
        <button
          type="button"
          onClick={handleResolveAll}
          disabled={!allResolved || isBusy}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-primary text-on-primary font-medium text-sm rounded-lg transition-colors hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isBusy ? (
            <svg className="animate-spin" width="14" height="14" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
            </svg>
          ) : (
            <Icon name="done_all" size={16} />
          )}
          Resolve All &amp; Commit
        </button>
        <button
          type="button"
          onClick={handleCancel}
          className="w-full px-4 py-2 text-sm font-medium text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low rounded-lg transition-colors"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

// ── Resolution Toggle ───────────────────────────────────────────────────────

function ResolutionToggle({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex-1 px-2 py-1.5 text-[10px] font-medium rounded-md border transition-colors ${
        active
          ? "bg-primary/10 text-primary border-primary/30"
          : "bg-surface-container-lowest text-on-surface-variant border-outline-variant/30 hover:bg-surface-container-low"
      }`}
    >
      {label}
    </button>
  );
}


// ── Commit History Panel ────────────────────────────────────────────────────

function CommitHistoryPanel() {
  const config = usePipelineGitStore((s) => s.config);
  const commitHistory = usePipelineGitStore((s) => s.commitHistory);
  const commitHistoryLoading = usePipelineGitStore((s) => s.commitHistoryLoading);
  const fetchCommitHistory = usePipelineGitStore((s) => s.fetchCommitHistory);

  const pipelineId = config?.pipelineId || "";
  const currentBranch = config?.currentBranch || "main";

  useEffect(() => {
    if (pipelineId) {
      fetchCommitHistory(pipelineId, currentBranch);
    }
  }, [pipelineId, currentBranch, fetchCommitHistory]);

  /** Format relative time (e.g., "2 hours ago", "3 days ago") */
  const formatRelativeTime = (dateStr: string): string => {
    try {
      const date = new Date(dateStr);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffMins = Math.floor(diffMs / 60000);
      const diffHours = Math.floor(diffMs / 3600000);
      const diffDays = Math.floor(diffMs / 86400000);

      if (diffMins < 1) return "just now";
      if (diffMins < 60) return `${diffMins}m ago`;
      if (diffHours < 24) return `${diffHours}h ago`;
      if (diffDays < 30) return `${diffDays}d ago`;
      return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
    } catch {
      return dateStr;
    }
  };

  /** Truncate commit message to first line */
  const getCommitTitle = (message: string): string => {
    const firstLine = message.split("\n")[0] || message;
    return firstLine.length > 72 ? firstLine.slice(0, 72) + "…" : firstLine;
  };

  /** Get commit description (lines after the first) */
  const getCommitDescription = (message: string): string | null => {
    const lines = message.split("\n");
    if (lines.length <= 1) return null;
    return lines.slice(1).join("\n").trim() || null;
  };

  return (
    <div className="flex flex-col h-full">
      {/* Branch context */}
      <div className="px-4 py-3 border-b border-outline-variant/20">
        <div className="flex items-center gap-2 px-3 py-2 bg-surface-container-low rounded-lg">
          <Icon name="fork_right" size={14} className="text-on-surface-variant" />
          <span className="text-xs text-on-surface-variant">
            History for <span className="font-medium text-on-surface">{currentBranch}</span>
          </span>
        </div>
      </div>

      {/* Loading state */}
      {commitHistoryLoading && (
        <div className="flex items-center justify-center py-8 text-on-surface-variant gap-2">
          <svg className="animate-spin" width="16" height="16" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
          </svg>
          <span className="text-xs">Loading commit history…</span>
        </div>
      )}

      {/* Empty state */}
      {!commitHistoryLoading && commitHistory.length === 0 && (
        <div className="flex-1 flex flex-col items-center justify-center px-4 text-center">
          <Icon name="history" size={32} className="text-on-surface-variant/30 mb-2" />
          <p className="text-sm font-medium text-on-surface">No commits yet</p>
          <p className="text-xs text-on-surface-variant mt-1">
            This branch has no commit history.
          </p>
        </div>
      )}

      {/* Commit list */}
      {!commitHistoryLoading && commitHistory.length > 0 && (
        <div className="flex-1 overflow-y-auto">
          <div className="divide-y divide-outline-variant/10">
            {commitHistory.map((commit, idx) => (
              <div key={commit.sha} className="px-4 py-3 hover:bg-surface-container-low/50 transition-colors">
                {/* Commit timeline dot */}
                <div className="flex items-start gap-3">
                  <div className="flex flex-col items-center shrink-0 mt-1">
                    <div className={`w-2.5 h-2.5 rounded-full ${idx === 0 ? "bg-primary" : "bg-outline-variant/50"}`} />
                    {idx < commitHistory.length - 1 && (
                      <div className="w-px flex-1 bg-outline-variant/30 mt-1 min-h-[20px]" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    {/* Commit message */}
                    <p className="text-xs font-medium text-on-surface leading-snug">
                      {getCommitTitle(commit.message)}
                    </p>
                    {getCommitDescription(commit.message) && (
                      <p className="text-[10px] text-on-surface-variant mt-0.5 line-clamp-2">
                        {getCommitDescription(commit.message)}
                      </p>
                    )}
                    {/* Meta info */}
                    <div className="flex items-center gap-2 mt-1.5">
                      <span className="text-[10px] text-on-surface-variant font-medium">
                        {commit.author}
                      </span>
                      <span className="text-[10px] text-on-surface-variant/50">•</span>
                      <span className="text-[10px] text-on-surface-variant/70">
                        {formatRelativeTime(commit.date)}
                      </span>
                      <span className="text-[10px] text-on-surface-variant/50">•</span>
                      <span className="text-[10px] font-mono text-on-surface-variant/60">
                        {commit.sha.slice(0, 7)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
