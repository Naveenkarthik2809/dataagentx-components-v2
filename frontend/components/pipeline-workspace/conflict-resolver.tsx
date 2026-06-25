"use client";

import { useState, useMemo, useCallback } from "react";
import { usePipelineGitStore, ConflictResolution, ConflictSection } from "@/stores/pipeline-git-store";
import { Icon } from "@/components/ui/icon";

// Lazy-load Monaco (kept for potential future use)
// const MonacoEditor = dynamic(() => import("@monaco-editor/react").then((m) => m.default), { ssr: false });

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
    <div className="flex flex-col h-full">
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

  const handleToggle = (choice: "ours" | "theirs") => {
    onSetResolution(conflict.id, choice);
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

      {/* Side-by-side panels with diff highlighting */}
      <div className="grid grid-cols-2 gap-px bg-outline-variant/20">
        {/* Ours (local) */}
        <div className="bg-surface-container-lowest">
          <div className="flex items-center gap-1.5 px-3 py-2 border-b border-outline-variant/20">
            <Icon name="person" size={14} className="text-primary" />
            <span className="text-[11px] font-label font-medium text-primary">Current (local)</span>
          </div>
          <div className="h-[180px] overflow-auto">
            <DiffLines content={conflict.ours} otherContent={conflict.theirs} side="local" />
          </div>
        </div>

        {/* Theirs (remote) */}
        <div className="bg-surface-container-lowest">
          <div className="flex items-center gap-1.5 px-3 py-2 border-b border-outline-variant/20">
            <Icon name="cloud" size={14} className="text-secondary" />
            <span className="text-[11px] font-label font-medium text-secondary">Incoming (remote)</span>
          </div>
          <div className="h-[180px] overflow-auto">
            <DiffLines content={conflict.theirs} otherContent={conflict.ours} side="remote" />
          </div>
        </div>
      </div>

      {/* Resolution toggle row */}
      <div className="flex items-center gap-2 px-4 py-3 border-t border-outline-variant/20">
        <span className="text-[11px] font-label text-on-surface-variant mr-1">Resolution:</span>
        <ResolutionToggle
          label="Keep Current"
          icon="person"
          isActive={currentResolution === "ours"}
          onClick={() => handleToggle("ours")}
        />
        <ResolutionToggle
          label="Accept Incoming"
          icon="cloud"
          isActive={currentResolution === "theirs"}
          onClick={() => handleToggle("theirs")}
        />
      </div>
    </div>
  );
}

// ── Diff Lines Component (green/red line highlighting) ────────────────────

interface DiffLinesProps {
  content: string;
  otherContent: string;
  side: "local" | "remote";
}

function DiffLines({ content, otherContent, side }: DiffLinesProps) {
  const lines = content.split("\n");
  const otherLines = new Set(otherContent.split("\n"));

  return (
    <pre className="text-[11px] font-mono leading-[1.6] px-1 py-2 m-0 min-h-full">
      {lines.map((line, idx) => {
        const isUnique = line.trim() !== "" && !otherLines.has(line);
        const bgClass = isUnique
          ? side === "local"
            ? "bg-red-500/15 border-l-2 border-red-400"
            : "bg-green-500/15 border-l-2 border-green-400"
          : "";
        return (
          <div key={idx} className={`flex ${bgClass}`}>
            <span className="w-8 shrink-0 text-right pr-2 text-on-surface-variant/40 select-none">
              {idx + 1}
            </span>
            <span className={`flex-1 px-1 whitespace-pre ${isUnique ? (side === "local" ? "text-red-300" : "text-green-300") : "text-on-surface-variant"}`}>
              {line || " "}
            </span>
          </div>
        );
      })}
    </pre>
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
