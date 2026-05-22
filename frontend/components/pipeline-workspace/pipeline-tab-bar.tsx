"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { CreatePipelineModal } from "./CreatePipelineModal";
import { PipelineTypeIndicator } from "./PipelineTypeIndicator";
import type { ViewMode } from "@/lib/pipeline-workspace/types";

/**
 * PipelineTabBar — Two separate floating elements:
 * 1. View switcher (Graph/Files)
 * 2. Pipeline tabs
 */
export function PipelineTabBar() {
  const { viewMode, setViewMode } = useWorkspaceStore();
  const { tabs, closeTab, switchTab } = usePipelineBuilderStore();
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  return (
    <>
      {/* Pipeline Tabs — separate floating pill */}
      {viewMode === "canvas" && (
        <div className="flex items-center gap-0.5 px-1.5 py-1 bg-surface-container-lowest border border-outline/40 rounded-xl shadow-sm overflow-x-auto">
          {tabs.map((tab) => (
            <div
              key={tab.id}
              role="tab"
              aria-selected={tab.isActive}
              className={`group flex items-center gap-1.5 px-2.5 py-1 font-medium text-xs cursor-pointer rounded-lg transition-colors select-none max-w-[140px] whitespace-nowrap ${
                tab.isActive
                  ? "bg-surface-container-low text-on-surface"
                  : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low/60"
              }`}
              onClick={() => switchTab(tab.id)}
            >
              <PipelineTypeIndicator pipelineType={tab.pipelineType} />
              <span className="truncate">{tab.label}</span>

              {tab.isDirty && (
                <span
                  className="w-1.5 h-1.5 rounded-full bg-tertiary shrink-0"
                  aria-label="Unsaved changes"
                />
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  closeTab(tab.id);
                }}
                className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 text-on-surface-variant hover:text-error rounded transition-opacity shrink-0"
                aria-label={`Close ${tab.label}`}
              >
                <Icon name="close" size={11} />
              </button>
            </div>
          ))}

          <button
            type="button"
            onClick={() => setIsCreateModalOpen(true)}
            className="flex items-center justify-center w-6 h-6 text-on-surface-variant/60 hover:text-on-surface rounded-md transition-colors shrink-0"
            aria-label="Add new tab"
          >
            <Icon name="add" size={14} />
          </button>
        </div>
      )}

      {/* View Switcher — at the right end */}
      <div className="ml-auto flex items-center gap-0.5 p-0.5 bg-surface-container-lowest border border-outline/40 rounded-xl shadow-sm">
        {(["canvas", "file-tree"] as ViewMode[]).map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() => setViewMode(mode)}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-label text-xs font-medium transition-all duration-150 ${
              viewMode === mode
                ? "bg-surface-container-low text-on-surface shadow-sm"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
            aria-label={mode === "canvas" ? "Graph view" : "File view"}
          >
            <Icon name={mode === "canvas" ? "account_tree" : "folder_open"} size={13} />
            <span>{mode === "canvas" ? "Graph" : "Files"}</span>
          </button>
        ))}
      </div>

      <CreatePipelineModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
      />
    </>
  );
}
