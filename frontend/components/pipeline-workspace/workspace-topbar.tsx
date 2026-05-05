"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import type { ViewMode, SidebarTab, RuntimeEnvironment } from "@/lib/pipeline-workspace/types";
import { RUNTIME_CONFIGS } from "@/lib/pipeline-workspace/types";

/** Toolbar items — clicking opens the respective sidebar tab */
const toolbarItems: { icon: string; label: string; sidebarTab: SidebarTab; iconColor?: string }[] = [
  { icon: "swap_horiz", label: "Source / Target", sidebarTab: "source-target" },
  { icon: "transform", label: "Transform", sidebarTab: "transform" },
  { icon: "circle", label: "Prepare", sidebarTab: "prepare", iconColor: "text-purple-600" },
  { icon: "favorite", label: "Join / Parse", sidebarTab: "join", iconColor: "text-purple-600" },
  { icon: "account_tree", label: "Logic", sidebarTab: "logic", iconColor: "text-blue-600" },
  { icon: "gavel", label: "Rules", sidebarTab: "rules", iconColor: "text-amber-600" },
  { icon: "warning", label: "Report", sidebarTab: "report", iconColor: "text-orange-600" },
  { icon: "view_in_ar", label: "Semantic Models", sidebarTab: "semantic-models" },
  { icon: "account_tree", label: "Domain Models", sidebarTab: "domain-models" },
  { icon: "pentagon", label: "Custom", sidebarTab: "custom", iconColor: "text-pink-600" },
];

export function WorkspaceTopBar() {
  const {
    pipelineName, setPipelineName, isDraft,
    viewMode, setViewMode,
    branch,
    selectedNodeIds,
    startExecution,
    setSidebarTab,
    sidebarOpen,
    sidebarTab,
    runtimeEnvironment,
    setRuntimeEnvironment,
    setTemplateMode,
  } = useWorkspaceStore();

  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState(pipelineName);
  const [toast, setToast] = useState<string | null>(null);
  const [runtimeDropdownOpen, setRuntimeDropdownOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const runtimeDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (editing && inputRef.current) inputRef.current.focus();
  }, [editing]);

  // Auto-dismiss toast
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  // Close runtime dropdown on click outside
  useEffect(() => {
    if (!runtimeDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (runtimeDropdownRef.current && !runtimeDropdownRef.current.contains(e.target as Node)) {
        setRuntimeDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [runtimeDropdownOpen]);

  const handleRuntimeSelect = useCallback((env: RuntimeEnvironment) => {
    setRuntimeEnvironment(env);
    if (env === "databricks" || env === "snowflake") {
      setTemplateMode("sql");
    }
    setRuntimeDropdownOpen(false);
  }, [setRuntimeEnvironment, setTemplateMode]);

  const showComingSoon = useCallback(
    (feature: string) => setToast(`${feature} — Coming soon`),
    [],
  );

  const handleNameSubmit = () => {
    if (editValue.trim()) setPipelineName(editValue.trim());
    setEditing(false);
  };

  const handleToolbarClick = useCallback((tab: SidebarTab) => {
    setSidebarTab(tab);
  }, [setSidebarTab]);

  const selectedCount = selectedNodeIds.size;

  return (
    <div className="shrink-0">
      {/* ── Row 1: Main topbar ──────────────────────────────────────────── */}
      <div className="h-11 md:h-12 lg:h-14 flex items-center justify-between px-2 md:px-4 lg:px-6 border-b border-outline-variant bg-surface-container-lowest">
        {/* Left section */}
        <div className="flex items-center gap-2 md:gap-3 lg:gap-4 min-w-0">
          {/* Back to Pipelines */}
          <button
            type="button"
            onClick={() => usePipelineBuilderStore.getState().closePipeline()}
            className="p-1 md:p-1.5 text-on-surface-variant hover:text-primary transition-colors shrink-0"
            aria-label="Back to Pipelines"
          >
            <Icon name="arrow_back" size={18} />
          </button>

          {/* View toggle */}
          <div className="flex border border-outline-variant shrink-0">
            {(["canvas", "file-tree"] as ViewMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`flex items-center gap-1 px-2 py-0.5 md:px-2.5 md:py-1 lg:px-3 lg:py-1.5 font-label text-[10px] md:text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
                  viewMode === mode
                    ? "bg-primary text-on-primary"
                    : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high"
                }`}
              >
                <Icon name={mode === "canvas" ? "account_tree" : "folder_open"} size={14} />
                <span className="hidden sm:inline">{mode === "canvas" ? "Graph" : "Files"}</span>
              </button>
            ))}
          </div>

          {/* Pipeline name */}
          <div className="flex items-center gap-2 min-w-0">
            {editing ? (
              <input
                ref={inputRef}
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                onBlur={handleNameSubmit}
                onKeyDown={(e) => { if (e.key === "Enter") handleNameSubmit(); if (e.key === "Escape") setEditing(false); }}
                className="bg-transparent border-b-2 border-primary px-1 py-0.5 font-headline text-sm md:text-[length:var(--text-title-md)] text-on-surface outline-none w-40 md:w-64"
              />
            ) : (
              <button
                type="button"
                onClick={() => { setEditValue(pipelineName); setEditing(true); }}
                className="font-headline text-sm md:text-[length:var(--text-title-md)] text-on-surface hover:text-primary transition-colors truncate max-w-[120px] md:max-w-none"
              >
                {pipelineName}
              </button>
            )}
            {isDraft && (
              <span className="px-1.5 py-0.5 bg-tertiary-container text-on-surface font-label text-[10px] md:text-[length:var(--text-label-sm)] uppercase tracking-widest shrink-0">
                Draft
              </span>
            )}
          </div>
        </div>

        {/* Right section */}
        <div className="flex items-center gap-1.5 md:gap-2 lg:gap-3 shrink-0">
          {/* Schemas button */}
          <button
            type="button"
            onClick={() => setSidebarTab("schemas")}
            className={`flex items-center gap-1 md:gap-1.5 px-1.5 py-0.5 md:px-2.5 md:py-1 lg:px-3 lg:py-1.5 border font-label text-[10px] md:text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
              sidebarOpen && sidebarTab === "schemas"
                ? "border-primary bg-primary/10 text-primary"
                : "border-outline-variant text-on-surface-variant hover:text-on-surface hover:border-primary"
            }`}
          >
            <Icon name="storage" size={14} />
            <span className="hidden md:inline">Schemas</span>
          </button>

          {/* Runtime Environment selector */}
          <div className="relative" ref={runtimeDropdownRef}>
            <button
              type="button"
              onClick={() => setRuntimeDropdownOpen(!runtimeDropdownOpen)}
              className="flex items-center gap-1 md:gap-1.5 px-1.5 py-0.5 md:px-2.5 md:py-1 lg:px-3 lg:py-1.5 border border-outline-variant font-label text-[10px] md:text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-on-surface hover:border-primary transition-colors"
            >
              <Icon name={RUNTIME_CONFIGS[runtimeEnvironment].icon} size={14} />
              <span className="hidden md:inline">{RUNTIME_CONFIGS[runtimeEnvironment].label}</span>
              <Icon name="expand_more" size={14} />
            </button>
            {runtimeDropdownOpen && (
              <div className="absolute top-full right-0 mt-1 z-50 min-w-[200px] border border-outline-variant bg-surface-container-lowest shadow-brutalist-soft">
                {(Object.keys(RUNTIME_CONFIGS) as RuntimeEnvironment[]).map((env) => {
                  const config = RUNTIME_CONFIGS[env];
                  return (
                    <button
                      key={env}
                      type="button"
                      onClick={() => handleRuntimeSelect(env)}
                      className={`w-full flex items-center gap-2 px-3 py-2 font-label text-[length:var(--text-label-sm)] transition-colors ${
                        runtimeEnvironment === env
                          ? "bg-primary/10 text-primary"
                          : "text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
                      }`}
                    >
                      <Icon name={config.icon} size={16} />
                      <span>{config.label}</span>
                      {runtimeEnvironment === env && (
                        <Icon name="check" size={14} className="ml-auto" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Branch selector — disabled */}
          <div className="relative hidden md:block">
            <button
              type="button"
              className="flex items-center gap-1.5 px-2.5 py-1 lg:px-3 lg:py-1.5 border border-outline-variant font-label text-[length:var(--text-label-sm)] tracking-widest text-on-surface-variant/50 cursor-not-allowed"
            >
              <Icon name="fork_right" size={14} />
              {branch}
              <Icon name="expand_more" size={14} />
            </button>
          </div>

          {/* Dry Run */}
          <button
            type="button"
            onClick={() => startExecution("dry-run")}
            className="flex items-center gap-1 md:gap-1.5 px-2 py-1 md:px-3 md:py-1.5 lg:px-4 lg:py-2 border border-outline-variant font-label text-[10px] md:text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-on-surface hover:border-primary transition-colors"
          >
            <Icon name="science" size={14} />
            <span className="hidden sm:inline">Dry Run</span>
          </button>

          {/* Run */}
          <button
            type="button"
            onClick={() => startExecution("run")}
            className="flex items-center gap-1 md:gap-1.5 px-2 py-1 md:px-3 md:py-1.5 lg:px-4 lg:py-2 bg-primary text-on-primary font-label text-[10px] md:text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
          >
            <Icon name="play_arrow" size={14} />
            Run{selectedCount > 0 ? ` (${selectedCount})` : ""}
          </button>

          {/* Publish */}
          <button
            type="button"
            onClick={() => showComingSoon("Publish")}
            className="flex items-center gap-1 md:gap-1.5 px-2 py-1 md:px-3 md:py-1.5 lg:px-4 lg:py-2 border border-primary text-primary font-label text-[10px] md:text-[length:var(--text-label-sm)] uppercase tracking-widest hover:bg-primary hover:text-on-primary transition-colors"
          >
            <Icon name="cloud_upload" size={14} />
            <span className="hidden sm:inline">Publish</span>
          </button>
        </div>
      </div>

      {/* ── Row 2: Node-type toolbar (horizontally scrollable) ─────────── */}
      <div className="h-9 md:h-10 lg:h-12 flex items-center border-b border-outline-variant bg-surface-container-low">
        <div className="flex items-center gap-1 md:gap-1.5 lg:gap-2 px-2 md:px-4 lg:px-6 overflow-x-auto scrollbar-none">
          {toolbarItems.map((item) => (
            <button
              key={item.sidebarTab}
              type="button"
              onClick={() => handleToolbarClick(item.sidebarTab)}
              className={`flex items-center gap-1 md:gap-1.5 px-2 py-0.5 md:px-3 md:py-1 lg:px-3.5 lg:py-1.5 border border-outline-variant font-label text-[10px] md:text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors whitespace-nowrap shrink-0 ${
                sidebarOpen && sidebarTab === item.sidebarTab
                  ? "bg-primary text-on-primary"
                  : "bg-surface-container-lowest text-on-surface-variant hover:text-primary hover:border-primary"
              }`}
            >
              <Icon name={item.icon} size={14} className={item.iconColor} />
              {item.label}
            </button>
          ))}

          {/* Browse button */}
          <button
            type="button"
            onClick={() => setSidebarTab("browse")}
            className={`flex items-center gap-1 md:gap-1.5 px-2 py-0.5 md:px-3 md:py-1 lg:px-3.5 lg:py-1.5 font-label text-[10px] md:text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors whitespace-nowrap shrink-0 ${
              sidebarOpen && sidebarTab === "browse"
                ? "bg-primary text-on-primary"
                : "bg-primary text-on-primary hover:opacity-90"
            }`}
          >
            <Icon name="add" size={14} />
            Browse
          </button>
        </div>

        {/* Settings gear (right-aligned) */}
        <button
          type="button"
          className="ml-auto p-1 md:p-1.5 mr-2 md:mr-4 text-on-surface-variant hover:text-on-surface transition-colors shrink-0"
          aria-label="Workspace settings"
        >
          <Icon name="settings" size={18} />
        </button>
      </div>

      {/* Toast — portal to body so it's above everything */}
      {toast && typeof document !== "undefined" && createPortal(
        <div className="fixed top-5 right-6 z-[99999] flex items-center gap-2 px-5 py-3 bg-primary text-on-primary shadow-brutalist">
          <Icon name="info" size={16} className="shrink-0" />
          <span className="font-label text-sm whitespace-nowrap">{toast}</span>
        </div>,
        document.body,
      )}
    </div>
  );
}
