"use client";

/**
 * Pipeline URL Sync Hook — Bidirectional sync between URL params and workspace state.
 *
 * On mount: parses URL params (id, node, tab, view) and restores workspace state.
 * On state change: updates URL params (debounced 300ms) to reflect current pipeline,
 * selected node, open panel, and view mode.
 *
 * Handles page refresh by fetching the pipeline from the backend, restoring canvas
 * from drafts, and applying node/tab params.
 *
 * Requirements: Design — URL Routing Components 26–30
 */

import { useCallback, useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import type { ViewMode, SidebarTab } from "@/lib/pipeline-workspace/types";

// ── URL Param Keys ──────────────────────────────────────────────────────────

const PARAM_ID = "id";
const PARAM_NODE = "node";
const PARAM_TAB = "tab";
const PARAM_VIEW = "view";

// ── Valid values for URL params ─────────────────────────────────────────────

const VALID_VIEWS: ViewMode[] = ["canvas", "file-tree"];

const VALID_TABS: string[] = [
  "config",
  "inspector",
  "add-node",
  "sidebar",
  "source",
  "transform",
  "prepare",
  "join",
  "parse",
  "logic",
  "rules",
  "report",
  "target",
  "source-target",
  "semantic-models",
  "domain-models",
  "test",
  "snapshot",
  "custom",
  "ai-transform",
  "browse",
  "schemas",
];

// ── Helpers ─────────────────────────────────────────────────────────────────

function isValidUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function isValidView(value: string): value is ViewMode {
  return VALID_VIEWS.includes(value as ViewMode);
}

function isValidTab(value: string): boolean {
  return VALID_TABS.includes(value);
}

// ── Hook ────────────────────────────────────────────────────────────────────

export function usePipelineUrlSync() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isRestoringRef = useRef(false);
  const initializedRef = useRef(false);

  // ── Restore state from URL on mount ─────────────────────────────────────

  const restoreFromUrl = useCallback(async () => {
    if (isRestoringRef.current) return;
    isRestoringRef.current = true;

    try {
      const id = searchParams.get(PARAM_ID);
      const node = searchParams.get(PARAM_NODE);
      const tab = searchParams.get(PARAM_TAB);
      const view = searchParams.get(PARAM_VIEW);

      // Restore view mode
      if (view && isValidView(view)) {
        useWorkspaceStore.getState().setViewMode(view);
      }

      // Restore pipeline by ID (fetch from backend if needed)
      if (id && isValidUuid(id)) {
        const builderStore = usePipelineBuilderStore.getState();

        // Only open if not already the current pipeline
        if (builderStore.currentPipelineId !== id) {
          await builderStore.openPipeline(id);
        }

        // After pipeline is loaded, apply node selection
        if (node) {
          const ws = useWorkspaceStore.getState();
          const nodeExists = ws.nodes.some((n) => n.id === node);
          if (nodeExists) {
            ws.selectNode(node);
          }
        }

        // Apply tab/panel state
        if (tab && isValidTab(tab)) {
          const ws = useWorkspaceStore.getState();
          if (tab === "config" || tab === "inspector") {
            // Open inspector for the selected node
            const targetNode = node || ws.selectedNodeIds.values().next().value;
            if (targetNode) {
              ws.toggleInspector(targetNode);
            }
          } else if (tab === "add-node") {
            if (!ws.addNodeSidebarOpen) {
              ws.toggleAddNodeSidebar();
            }
          } else {
            // It's a sidebar tab
            ws.setSidebarTab(tab as SidebarTab);
          }
        }
      }
    } finally {
      isRestoringRef.current = false;
    }
  }, [searchParams]);

  // ── Update URL from workspace state (debounced 300ms) ───────────────────

  const syncToUrl = useCallback(() => {
    if (isRestoringRef.current) return;

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    debounceRef.current = setTimeout(() => {
      const builderState = usePipelineBuilderStore.getState();
      const wsState = useWorkspaceStore.getState();

      const params = new URLSearchParams();

      // Pipeline ID
      if (builderState.currentPipelineId) {
        params.set(PARAM_ID, builderState.currentPipelineId);
      }

      // Selected node (first selected)
      const selectedNodes = Array.from(wsState.selectedNodeIds);
      if (selectedNodes.length === 1) {
        params.set(PARAM_NODE, selectedNodes[0]);
      }

      // Active tab/panel
      if (wsState.inspectorOpen && wsState.inspectorNodeId) {
        params.set(PARAM_TAB, "inspector");
      } else if (wsState.addNodeSidebarOpen) {
        params.set(PARAM_TAB, "add-node");
      } else if (wsState.sidebarOpen && wsState.sidebarTab) {
        params.set(PARAM_TAB, wsState.sidebarTab);
      }

      // View mode (only set if not default)
      if (wsState.viewMode !== "canvas") {
        params.set(PARAM_VIEW, wsState.viewMode);
      }

      const qs = params.toString();
      const newUrl = qs ? `?${qs}` : window.location.pathname;

      // Only update if URL actually changed
      const currentQs = window.location.search.replace(/^\?/, "");
      if (qs !== currentQs) {
        router.replace(newUrl, { scroll: false });
      }
    }, 300);
  }, [router]);

  // ── Subscribe to store changes for bidirectional sync ───────────────────

  useEffect(() => {
    // Restore state from URL on initial mount
    if (!initializedRef.current) {
      initializedRef.current = true;
      restoreFromUrl();
    }

    // Subscribe to pipeline-builder-store changes
    const unsubBuilder = usePipelineBuilderStore.subscribe((state, prevState) => {
      if (state.currentPipelineId !== prevState.currentPipelineId) {
        syncToUrl();
      }
    });

    // Subscribe to workspace-store changes
    const unsubWorkspace = useWorkspaceStore.subscribe((state, prevState) => {
      const changed =
        state.selectedNodeIds !== prevState.selectedNodeIds ||
        state.viewMode !== prevState.viewMode ||
        state.inspectorOpen !== prevState.inspectorOpen ||
        state.inspectorNodeId !== prevState.inspectorNodeId ||
        state.addNodeSidebarOpen !== prevState.addNodeSidebarOpen ||
        state.sidebarOpen !== prevState.sidebarOpen ||
        state.sidebarTab !== prevState.sidebarTab;

      if (changed) {
        syncToUrl();
      }
    });

    return () => {
      unsubBuilder();
      unsubWorkspace();
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, [restoreFromUrl, syncToUrl]);

  // ── Handle popstate (browser back/forward) ──────────────────────────────

  useEffect(() => {
    const onPopState = () => {
      restoreFromUrl();
    };

    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [restoreFromUrl]);
}
