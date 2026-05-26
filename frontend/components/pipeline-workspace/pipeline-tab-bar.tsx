"use client";

import { useState, useRef, useEffect } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { CreatePipelineModal } from "./CreatePipelineModal";
import { PipelineTypeIndicator } from "./PipelineTypeIndicator";
import type { ViewMode } from "@/lib/pipeline-workspace/types";

/**
 * PipelineTabDropdown — Dropdown select for switching between open pipeline tabs.
 * Placed inline after the pipeline name editor and status badge in the topbar.
 */
export function PipelineTabDropdown() {
  const { tabs, closeTab, switchTab } = usePipelineBuilderStore();
  const [isOpen, setIsOpen] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const activeTab = tabs.find((t) => t.isActive);

  // Close dropdown on outside click
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  if (tabs.length === 0) {
    return (
      <>
        <button
          type="button"
          onClick={() => setIsCreateModalOpen(true)}
          className="flex items-center gap-1.5 px-2 py-1 rounded-lg border border-outline/30 bg-surface-container-lowest hover:bg-surface-container-low text-xs font-medium text-on-surface-variant transition-colors"
          aria-label="Add new pipeline"
        >
          <Icon name="add" size={14} />
          <span>New pipeline</span>
        </button>
        <CreatePipelineModal
          isOpen={isCreateModalOpen}
          onClose={() => setIsCreateModalOpen(false)}
        />
      </>
    );
  }

  return (
    <>
      <div className="relative" ref={dropdownRef}>
        {/* Trigger button */}
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="flex items-center gap-1.5 px-2 py-1 rounded-lg border border-outline/30 bg-surface-container-lowest hover:bg-surface-container-low text-xs font-medium text-on-surface transition-colors min-w-[100px] max-w-[160px]"
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-label="Switch pipeline tab"
        >
          {activeTab && <PipelineTypeIndicator pipelineType={activeTab.pipelineType} />}
          <span className="truncate flex-1 text-left">
            {activeTab?.label ?? "Select pipeline"}
          </span>
          {activeTab?.isDirty && (
            <span className="w-1.5 h-1.5 rounded-full bg-tertiary shrink-0" aria-label="Unsaved changes" />
          )}
          <Icon name="expand_more" size={14} className={`shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`} />
        </button>

        {/* Dropdown menu */}
        {isOpen && (
          <div className="absolute top-full left-0 mt-1 z-50 min-w-[200px] max-w-[280px] bg-surface-container-lowest border border-outline/40 rounded-xl shadow-lg py-1 animate-in fade-in slide-in-from-top-1 duration-150">
            {tabs.map((tab) => (
              <div
                key={tab.id}
                role="option"
                aria-selected={tab.isActive}
                className={`group flex items-center gap-2 px-3 py-2 cursor-pointer transition-colors ${
                  tab.isActive
                    ? "bg-primary/8 text-on-surface"
                    : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
                }`}
                onClick={() => {
                  switchTab(tab.id);
                  setIsOpen(false);
                }}
              >
                <PipelineTypeIndicator pipelineType={tab.pipelineType} />
                <span className="truncate flex-1 text-xs font-medium">{tab.label}</span>
                {tab.isDirty && (
                  <span className="w-1.5 h-1.5 rounded-full bg-tertiary shrink-0" aria-label="Unsaved changes" />
                )}
                {tab.isActive && (
                  <Icon name="check" size={12} className="text-primary shrink-0" />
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

            {/* Divider + Add new */}
            <div className="border-t border-outline/20 mt-1 pt-1">
              <button
                type="button"
                onClick={() => {
                  setIsCreateModalOpen(true);
                  setIsOpen(false);
                }}
                className="flex items-center gap-2 w-full px-3 py-2 text-xs font-medium text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low transition-colors"
              >
                <Icon name="add" size={14} />
                <span>New pipeline</span>
              </button>
            </div>
          </div>
        )}
      </div>

      <CreatePipelineModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
      />
    </>
  );
}

/**
 * ViewSwitcher — Graph/Files toggle, designed to be placed in the center of the topbar.
 */
export function ViewSwitcher() {
  const { viewMode, setViewMode } = useWorkspaceStore();

  return (
    <div className="flex items-center gap-0.5 p-0.5 h-10 bg-surface-container-lowest/95 backdrop-blur-sm border border-outline/40 rounded-xl shadow-sm">
      {(["canvas", "file-tree"] as ViewMode[]).map((mode) => (
        <button
          key={mode}
          type="button"
          onClick={() => setViewMode(mode)}
          className={`flex items-center gap-1 px-3 py-1.5 rounded-lg font-label text-xs font-medium transition-all duration-150 ${
            viewMode === mode
              ? "bg-primary text-on-primary shadow-sm"
              : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
          }`}
          aria-label={mode === "canvas" ? "Graph view" : "File view"}
        >
          <Icon name={mode === "canvas" ? "account_tree" : "folder_open"} size={13} />
          <span>{mode === "canvas" ? "Graph" : "Files"}</span>
        </button>
      ))}
    </div>
  );
}
