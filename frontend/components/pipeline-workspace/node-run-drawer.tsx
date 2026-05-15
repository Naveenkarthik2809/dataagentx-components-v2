"use client";

import { useCallback } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { usePipelineExecutionStore } from "@/stores/pipeline-execution-store";

// ── Component ───────────────────────────────────────────────────────────────

export function NodeRunDrawer() {
  const {
    nodeRunDrawerOpen,
    nodeRunDrawerHeight,
    nodeRunningNodeId,
    closeNodeRunDrawer,
    setNodeRunDrawerHeight,
    nodes,
  } = useWorkspaceStore();

  // Use pipeline-execution-store for real node run results
  const {
    nodeRunResult,
    loading: nodeRunLoading,
    clearNodeRunResult,
  } = usePipelineExecutionStore();

  // Derive status from execution store state
  const nodeRunStatus: "idle" | "running" | "success" | "error" = nodeRunLoading
    ? "running"
    : nodeRunResult?.error
      ? "error"
      : nodeRunResult
        ? "success"
        : "idle";

  // ── Drag-to-resize handle ───────────────────────────────────────────────
  const handleResizeStart = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const startY = e.clientY;
      const startHeight = nodeRunDrawerHeight;

      const handleMouseMove = (ev: MouseEvent) => {
        const delta = startY - ev.clientY;
        setNodeRunDrawerHeight(startHeight + delta);
      };

      const handleMouseUp = () => {
        window.removeEventListener("mousemove", handleMouseMove);
        window.removeEventListener("mouseup", handleMouseUp);
      };

      window.addEventListener("mousemove", handleMouseMove);
      window.addEventListener("mouseup", handleMouseUp);
    },
    [nodeRunDrawerHeight, setNodeRunDrawerHeight],
  );

  const handleClose = () => {
    clearNodeRunResult();
    closeNodeRunDrawer();
  };

  if (!nodeRunDrawerOpen) return null;

  // Get the node label for display
  const runningNode = nodes.find((n) => n.id === nodeRunningNodeId);
  const nodeLabel = runningNode?.label ?? "Unknown Node";

  // Format execution time
  const executionTime = nodeRunResult?.executionTimeMs
    ? `${(nodeRunResult.executionTimeMs / 1000).toFixed(2)}s`
    : "\u2014";

  return (
    <div
      className="border-t border-outline-variant bg-surface-container-lowest flex flex-col shrink-0 overflow-hidden shadow-brutalist"
      style={{ height: nodeRunDrawerHeight }}
    >
      {/* ── Drag handle (top edge) ─────────────────────────────────────── */}
      <div
        className="h-1.5 shrink-0 cursor-row-resize group flex items-center justify-center hover:bg-primary/10 active:bg-primary/20 transition-colors"
        onMouseDown={handleResizeStart}
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize node run drawer"
        aria-valuenow={nodeRunDrawerHeight}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp") {
            e.preventDefault();
            setNodeRunDrawerHeight(nodeRunDrawerHeight + 40);
          }
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setNodeRunDrawerHeight(nodeRunDrawerHeight - 40);
          }
        }}
      >
        <div className="w-8 h-0.5 bg-outline-variant group-hover:bg-primary group-active:bg-primary rounded-full transition-colors" />
      </div>

      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-outline-variant bg-surface-container-low shrink-0">
        <div className="flex items-center gap-3">
          {/* Status icon */}
          {nodeRunStatus === "running" && (
            <Icon name="sync" size={20} className="text-primary animate-spin" />
          )}
          {nodeRunStatus === "success" && (
            <Icon name="check_circle" size={20} filled className="text-tertiary" />
          )}
          {nodeRunStatus === "error" && (
            <Icon name="error" size={20} filled className="text-error" />
          )}
          {nodeRunStatus === "idle" && (
            <Icon name="table_chart" size={20} className="text-on-surface-variant" />
          )}

          <div>
            <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">
              {nodeLabel}
            </span>
            <div className="flex items-center gap-2 mt-0.5">
              {/* Status label */}
              <span
                className={`font-label text-[length:var(--text-label-sm)] ${
                  nodeRunStatus === "running"
                    ? "text-primary"
                    : nodeRunStatus === "success"
                      ? "text-tertiary"
                      : nodeRunStatus === "error"
                        ? "text-error"
                        : "text-on-surface-variant"
                }`}
              >
                {nodeRunStatus === "running"
                  ? "Running..."
                  : nodeRunStatus === "success"
                    ? "Completed"
                    : nodeRunStatus === "error"
                      ? "Failed"
                      : "Idle"}
              </span>

              {/* Execution time */}
              {nodeRunStatus !== "running" && nodeRunStatus !== "idle" && (
                <>
                  <span className="text-on-surface-variant">\u00b7</span>
                  <span className="font-mono text-[length:var(--text-label-sm)] text-on-surface-variant">
                    {executionTime}
                  </span>
                </>
              )}

              {/* Row count */}
              {nodeRunStatus === "success" && nodeRunResult && (
                <>
                  <span className="text-on-surface-variant">\u00b7</span>
                  <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                    {nodeRunResult.rowCount.toLocaleString()} row
                    {nodeRunResult.rowCount !== 1 ? "s" : ""}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Close button */}
        <button
          type="button"
          onClick={handleClose}
          className="p-1.5 hover:bg-surface-container-high transition-colors text-on-surface-variant"
          aria-label="Close node run drawer"
        >
          <Icon name="close" size={16} />
        </button>
      </div>

      {/* ── Body ───────────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-auto">
        {/* Loading state */}
        {nodeRunStatus === "running" && (
          <div className="flex items-center justify-center h-full">
            <div className="text-center">
              <Icon
                name="sync"
                size={32}
                className="mx-auto mb-2 text-primary animate-spin"
              />
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                Executing node...
              </span>
            </div>
          </div>
        )}

        {/* Error state */}
        {nodeRunStatus === "error" && (
          <div className="p-4">
            <div className="border border-error/30 bg-error/5 p-4">
              <div className="flex items-start gap-3">
                <Icon name="error" size={20} filled className="text-error shrink-0 mt-0.5" />
                <div>
                  <span className="font-headline text-sm text-error block mb-1">
                    Execution Failed
                  </span>
                  <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant block">
                    {nodeRunResult?.error ?? "An unknown error occurred during node execution."}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Success state — tabular preview */}
        {nodeRunStatus === "success" && nodeRunResult && (
          <div className="p-4">
            <div className="border border-outline-variant overflow-hidden">
              {/* Table header */}
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="bg-surface-container-high border-b border-outline-variant">
                      {nodeRunResult.columns.map((col) => (
                        <th
                          key={col}
                          className="px-3 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant whitespace-nowrap"
                        >
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {nodeRunResult.rows.map((row, rowIdx) => (
                      <tr
                        key={rowIdx}
                        className={`border-b border-outline-variant/50 last:border-b-0 ${
                          rowIdx % 2 === 1 ? "bg-surface-container-low/50" : ""
                        }`}
                      >
                        {nodeRunResult.columns.map((col) => (
                          <td
                            key={`${rowIdx}-${col}`}
                            className="px-3 py-2 font-mono text-sm text-on-surface whitespace-nowrap"
                          >
                            {String(row[col] ?? "")}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Idle state (shouldn't normally show, but handle gracefully) */}
        {nodeRunStatus === "idle" && (
          <div className="flex items-center justify-center h-full">
            <div className="text-center">
              <Icon
                name="table_chart"
                size={32}
                className="mx-auto mb-2 text-on-surface-variant/50"
              />
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                No execution results
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
