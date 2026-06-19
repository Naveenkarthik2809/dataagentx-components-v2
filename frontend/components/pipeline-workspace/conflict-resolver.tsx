"use client";

import { useState, useMemo, useCallback } from "react";
import dynamic from "next/dynamic";
import { usePipelineGitStore, ConflictResolution, ConflictSection } from "@/stores/pipeline-git-store";
import { Icon } from "@/components/ui/icon";

// Lazy-load Monaco to avoid SSR issues
const MonacoEditor = dynamic(() => import("@monaco-editor/react").then((m) => m.default), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center bg-surface-container-lowest">
      <span className="font-label text-[length:var(--text-label-md)] text-on-surface-variant animate-pulse">
        Loading editor…
      </span>
    </div>
  ),
});

export interface ConflictResolverProps {
  pipelineId: string;
}

/**
 * Full-width overlay panel for resolving merge conflicts detected during a pull.
 *
 * Replaces the canvas temporarily and displays per-conflict cards with:
 * - File path and section name
 * - Side-by-side read-only views of "Ours (local)" vs "Theirs (remote)"
 * - Toggle buttons: "Keep Ours" / "Accept Theirs" / "Manual Edit"
 * - Expandable Monaco editor for manual resolution
 *
 * Footer provides "Resolve All & Commit" (enabled when all conflicts resolved)
 * and "Cancel" (restores pre-pull state).
 *
 * Requirements: 10.1, 10.2, 10.3, 10.4, 10.5
 */
export function ConflictResolver({ pipelineId }: ConflictResolverProps) {
  const conflicts = usePipelineGitStore((s) => s.conflicts);
  const resolveConflicts = usePipelineGitStore((s) => s.resolveConflicts);
  const cancelConflictResolution = usePipelineGitStore((s) => s.cancelConflictResolution);
  const operationInProgress = usePipelineGitStore((s) => s.operationInProgress);

  // Local state: Map<conflictId, ConflictResolution>
  const [resolutions, setResolutions] = useState<Map<string, ConflictResolution>>(new Map());

  const isResolving = operationInProgress === "resolve-conflicts";

  // Count remaining unresolved conflicts
  const remainingCount = useMemo(() => {
    return conflicts.length - resolutions.size;
  }, [conflicts.length, resolutions.size]);

  // Check if all conflicts are resolved and manual edits have content
  const canSubmit = useMemo(() => {
    if (resolutions.size !== conflicts.length) return false;
    for (const resolution of resolutions.values()) {
      if (resolution.resolution === "manual" && !resolution.manualContent?.trim()) {
        return false;
      }
    }
    return true;
  }, [resolutions, conflicts.length]);

  const setResolution = useCallback(
    (conflictId: string, resolution: "ours" | "theirs" | "manual", manualContent?: string) => {
      setResolutions((prev) => {
        const next = new Map(prev);
        next.set(conflictId, { conflictId, resolution, manualContent });
        return next;
      });
    },
    []
  );

  const updateManualContent = useCallback((conflictId: string, content: string) => {
    setResolutions((prev) => {
      const next = new Map(prev);
      const existing = next.get(conflictId);
      if (existing) {
        next.set(conflictId, { ...existing, manualContent: content });
      }
      return next;
    });
  }, []);

  const handleResolveAll = async () => {
    if (!canSubmit || isResolving) return;
    const resolutionList = Array.from(resolutions.values());
    await resolveConflicts(pipelineId, resolutionList);
  };

  const handleCancel = () => {
    if (isResolving) return;
    cancelConflictResolution();
  };

  return (
    <div className="absolute inset-0 z-40 flex flex-col bg-white dark:bg-surface-container">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-4 border-b border-outline-variant/30 bg-surface-container-low">
        <div className="flex items-center gap-3">
          <Icon name="merge_type" size={22} className="text-error" />
          <h2 className="text-base font-title font-semibold text-on-surface">
            Resolve Conflicts
            <span className="ml-2 text-sm font-body font-normal text-on-surface-variant">
              ({remainingCount} remaining)
            </span>
          </h2>
        </div>
        <button
          type="button"
          onClick={handleCancel}
          disabled={isResolving}
          className="p-2 rounded-lg text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          aria-label="Close conflict resolver"
        >
          <Icon name="close" size={20} />
        </button>
      </header>

      {/* Scrollable conflict cards */}
      <main className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
        {conflicts.map((conflict) => (
          <ConflictCard
            key={conflict.id}
            conflict={conflict}
            resolution={resolutions.get(conflict.id)}
            onSetResolution={setResolution}
            onUpdateManualContent={updateManualContent}
          />
        ))}
      </main>

      {/* Sticky footer */}
      <footer className="flex items-center justify-end gap-3 px-6 py-4 border-t border-outline-variant/30 bg-surface-container-low">
        <button
          type="button"
          onClick={handleCancel}
          disabled={isResolving}
          className="px-4 py-2 rounded-lg text-sm font-label font-medium text-on-surface-variant hover:bg-surface-container transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleResolveAll}
          disabled={!canSubmit || isResolving}
          className={`
            flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-label font-medium transition-colors
            ${canSubmit && !isResolving
              ? "bg-primary text-on-primary hover:bg-primary/90"
              : "bg-on-surface/12 text-on-surface/38 cursor-not-allowed"
            }
          `}
          aria-label="Resolve all conflicts and commit"
        >
          {isResolving ? (
            <>
              <InlineButtonLoader />
              <span>Resolving…</span>
            </>
          ) : (
            <>
              <Icon name="check_circle" size={16} />
              <span>Resolve All & Commit</span>
            </>
          )}
        </button>
      </footer>
    </div>
  );
}

// ── Conflict Card ─────────────────────────────────────────────────────────

interface ConflictCardProps {
  conflict: ConflictSection;
  resolution: ConflictResolution | undefined;
  onSetResolution: (conflictId: string, resolution: "ours" | "theirs" | "manual", manualContent?: string) => void;
  onUpdateManualContent: (conflictId: string, content: string) => void;
}

function ConflictCard({
  conflict,
  resolution,
  onSetResolution,
  onUpdateManualContent,
}: ConflictCardProps) {
  const currentResolution = resolution?.resolution;
  const isManualEdit = currentResolution === "manual";

  const handleToggle = (choice: "ours" | "theirs" | "manual") => {
    if (choice === "manual") {
      // Pre-populate manual content with ours content as starting point
      onSetResolution(conflict.id, "manual", resolution?.manualContent || conflict.ours);
    } else {
      onSetResolution(conflict.id, choice);
    }
  };

  return (
    <div className="rounded-xl border border-outline-variant/30 bg-surface-container-lowest overflow-hidden">
      {/* Card header: file path + section name */}
      <div className="flex items-center gap-2 px-4 py-3 bg-surface-container-low border-b border-outline-variant/20">
        <Icon name="description" size={16} className="text-on-surface-variant shrink-0" />
        <span className="text-xs font-mono text-on-surface truncate">{conflict.filePath}</span>
        <span className="text-xs text-on-surface-variant">•</span>
        <span className="text-xs font-label font-medium text-on-surface-variant truncate">
          {conflict.sectionName}
        </span>
        {currentResolution && (
          <span className="ml-auto shrink-0 flex items-center gap-1 text-[10px] font-label font-medium text-tertiary bg-tertiary/10 px-2 py-0.5 rounded-full">
            <Icon name="check" size={10} />
            Resolved
          </span>
        )}
      </div>

      {/* Side-by-side panels */}
      <div className="grid grid-cols-2 gap-px bg-outline-variant/20">
        {/* Ours (local) */}
        <div className="bg-surface-container-lowest">
          <div className="flex items-center gap-1.5 px-3 py-2 border-b border-outline-variant/20">
            <Icon name="person" size={14} className="text-primary" />
            <span className="text-[11px] font-label font-medium text-primary">Ours (local)</span>
          </div>
          <div className="h-[180px]">
            <MonacoEditor
              height="100%"
              language="yaml"
              value={conflict.ours}
              theme="vs-dark"
              options={{
                readOnly: true,
                minimap: { enabled: false },
                lineNumbers: "on",
                fontFamily: "var(--font-mono)",
                fontSize: 12,
                scrollBeyondLastLine: false,
                automaticLayout: true,
                padding: { top: 8 },
                renderLineHighlight: "none",
                domReadOnly: true,
              }}
            />
          </div>
        </div>

        {/* Theirs (remote) */}
        <div className="bg-surface-container-lowest">
          <div className="flex items-center gap-1.5 px-3 py-2 border-b border-outline-variant/20">
            <Icon name="cloud" size={14} className="text-secondary" />
            <span className="text-[11px] font-label font-medium text-secondary">Theirs (remote)</span>
          </div>
          <div className="h-[180px]">
            <MonacoEditor
              height="100%"
              language="yaml"
              value={conflict.theirs}
              theme="vs-dark"
              options={{
                readOnly: true,
                minimap: { enabled: false },
                lineNumbers: "on",
                fontFamily: "var(--font-mono)",
                fontSize: 12,
                scrollBeyondLastLine: false,
                automaticLayout: true,
                padding: { top: 8 },
                renderLineHighlight: "none",
                domReadOnly: true,
              }}
            />
          </div>
        </div>
      </div>

      {/* Resolution toggle row */}
      <div className="flex items-center gap-2 px-4 py-3 border-t border-outline-variant/20">
        <span className="text-[11px] font-label text-on-surface-variant mr-1">Resolution:</span>
        <ResolutionToggle
          label="Keep Ours"
          icon="person"
          isActive={currentResolution === "ours"}
          onClick={() => handleToggle("ours")}
        />
        <ResolutionToggle
          label="Accept Theirs"
          icon="cloud"
          isActive={currentResolution === "theirs"}
          onClick={() => handleToggle("theirs")}
        />
        <ResolutionToggle
          label="Manual Edit"
          icon="edit"
          isActive={currentResolution === "manual"}
          onClick={() => handleToggle("manual")}
        />
      </div>

      {/* Manual edit: expandable Monaco editor */}
      {isManualEdit && (
        <div className="px-4 pb-4">
          <div className="rounded-lg border border-outline-variant/30 overflow-hidden">
            <div className="flex items-center gap-1.5 px-3 py-2 bg-surface-container-low border-b border-outline-variant/20">
              <Icon name="edit_note" size={14} className="text-on-surface-variant" />
              <span className="text-[11px] font-label font-medium text-on-surface-variant">
                Manual Resolution
              </span>
            </div>
            <div className="h-[220px]">
              <MonacoEditor
                height="100%"
                language="yaml"
                value={resolution?.manualContent || ""}
                onChange={(val) => onUpdateManualContent(conflict.id, val || "")}
                theme="vs-dark"
                options={{
                  readOnly: false,
                  minimap: { enabled: false },
                  lineNumbers: "on",
                  fontFamily: "var(--font-mono)",
                  fontSize: 12,
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                  padding: { top: 8 },
                  renderLineHighlight: "gutter",
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Resolution Toggle Button ──────────────────────────────────────────────

interface ResolutionToggleProps {
  label: string;
  icon: string;
  isActive: boolean;
  onClick: () => void;
}

function ResolutionToggle({ label, icon, isActive, onClick }: ResolutionToggleProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`
        flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-label font-medium transition-colors
        ${isActive
          ? "bg-primary/12 text-primary border border-primary/30"
          : "bg-surface-container-low text-on-surface-variant border border-outline-variant/20 hover:bg-surface-container hover:text-on-surface"
        }
      `}
      aria-pressed={isActive}
      aria-label={label}
    >
      <Icon name={icon} size={13} />
      <span>{label}</span>
    </button>
  );
}

// ── Inline Button Loader ──────────────────────────────────────────────────

function InlineButtonLoader() {
  return (
    <svg
      className="animate-spin"
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
      />
    </svg>
  );
}
