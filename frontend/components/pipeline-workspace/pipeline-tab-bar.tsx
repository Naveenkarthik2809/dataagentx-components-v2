"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { CreatePipelineModal } from "./CreatePipelineModal";
import { PipelineTypeIndicator } from "./PipelineTypeIndicator";
import type { ViewMode } from "@/lib/pipeline-workspace/types";

/**
 * PipelineTabBar — Secondary bar rendered below the Top Bar.
 * Layout: View Switch (file/graph toggle) on the far left, then Chrome-style
 * pipeline tabs immediately after with overflow scrolling and an add-tab button
 * at the end of the tab list. All content is left-aligned.
 *
 * Note: Tab renaming is handled via the topbar pipeline name editor.
 * Tabs display the pipeline name as read-only labels.
 */
export function PipelineTabBar() {
  const { viewMode, setViewMode } = useWorkspaceStore();
  const { tabs, closeTab, switchTab } = usePipelineBuilderStore();
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  return (
    <div className="h-9 flex items-center justify-start gap-2 border-b border-outline-variant bg-surface-container-low px-2">
      {/* ── View Switch ────────────────────────────────────────────────── */}
      <div className="flex items-center shrink-0">
        <div className="flex border border-outline-variant">
          {(["canvas", "file-tree"] as ViewMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setViewMode(mode)}
              className={`flex items-center gap-1 px-2 py-0.5 font-label text-[10px] uppercase tracking-widest transition-colors ${
                viewMode === mode
                  ? "bg-primary text-on-primary"
                  : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high"
              }`}
              aria-label={mode === "canvas" ? "Graph view" : "File view"}
            >
              <Icon name={mode === "canvas" ? "account_tree" : "folder_open"} size={14} />
              <span>{mode === "canvas" ? "Graph" : "Files"}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ── Pipeline Tabs (only shown in canvas mode) ── */}
      {viewMode === "canvas" && (
      <div className="flex items-center gap-0.5 min-w-0 overflow-x-auto">
        {tabs.map((tab) => (
          <div
            key={tab.id}
            role="tab"
            aria-selected={tab.isActive}
            className={`group flex items-center gap-1.5 px-3 py-1 font-label text-[11px] tracking-wide cursor-pointer transition-colors select-none max-w-[160px] ${
              tab.isActive
                ? "bg-surface-container-lowest text-on-surface border-b-2 border-primary"
                : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high"
            }`}
            onClick={() => switchTab(tab.id)}
          >
            {/* Pipeline type indicator */}
            <PipelineTypeIndicator pipelineType={tab.pipelineType} />

            {/* Tab label (read-only — rename via topbar) */}
            <span className="truncate">{tab.label}</span>

            {/* Dirty indicator */}
            {tab.isDirty && (
              <span
                className="w-1.5 h-1.5 rounded-full bg-tertiary shrink-0"
                aria-label="Unsaved changes"
              />
            )}

            {/* Close button */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                closeTab(tab.id);
              }}
              className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 text-on-surface-variant hover:text-error transition-opacity shrink-0"
              aria-label={`Close ${tab.label}`}
            >
              <Icon name="close" size={12} />
            </button>
          </div>
        ))}

        {/* Add tab button */}
        <button
          type="button"
          onClick={() => setIsCreateModalOpen(true)}
          className="flex items-center justify-center w-6 h-6 text-on-surface-variant hover:text-primary hover:bg-surface-container-high transition-colors shrink-0"
          aria-label="Add new tab"
        >
          <Icon name="add" size={16} />
        </button>
      </div>
      )}

      {/* Create Pipeline Modal */}
      <CreatePipelineModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
      />
    </div>
  );
}
