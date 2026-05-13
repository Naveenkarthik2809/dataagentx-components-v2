"use client";

/**
 * Exit Persistence Hook — Ensures pipeline state is saved when the user
 * navigates away or closes the browser tab.
 *
 * Handles two exit scenarios:
 * 1. Browser tab close / page refresh → beforeunload event
 * 2. Next.js client-side route change → router events
 *
 * On exit, the hook:
 *   - Calls pipeline-components-store.syncToBackend() to batch-sync accumulated node code
 *   - Calls pipelines-store.saveDrafts() to persist the current canvas state
 *
 * Requirements: 4.2, 7.5
 */

import { useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";

import { usePipelineComponentsStore } from "@/stores/pipeline-components-store";
import { usePipelinesStore } from "@/stores/pipelines-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import type { PipelineDraft } from "@/lib/pipeline-workspace/types";

// ── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Serializes the current workspace canvas state into a PipelineDraft.
 */
function serializeCanvasToDraft(): PipelineDraft {
  const { nodes, connections } = useWorkspaceStore.getState();
  return {
    id: `draft-${Date.now()}`,
    name: "Auto-save",
    nodes,
    connections,
    savedAt: new Date().toISOString(),
    nodeCount: nodes.length,
    connectionCount: connections.length,
    status: "draft",
  };
}

// ── Hook ────────────────────────────────────────────────────────────────────

export function useExitPersistence() {
  const router = useRouter();
  const isSyncingRef = useRef(false);

  /**
   * Core persistence logic — syncs components and saves drafts.
   * Uses fire-and-forget for beforeunload (cannot await in that handler),
   * but awaits for route changes where possible.
   */
  const persistState = useCallback(async () => {
    if (isSyncingRef.current) return;
    isSyncingRef.current = true;

    try {
      const pipelineId = usePipelineBuilderStore.getState().currentPipelineId;
      if (!pipelineId) return;

      const componentsStore = usePipelineComponentsStore.getState();
      const pipelinesStore = usePipelinesStore.getState();

      // Sync accumulated components to backend
      const syncPromise = componentsStore.dirty
        ? componentsStore.syncToBackend(pipelineId)
        : Promise.resolve();

      // Save current canvas state as a draft
      const draft = serializeCanvasToDraft();
      const savePromise = pipelinesStore.saveDrafts(pipelineId, [draft]);

      await Promise.allSettled([syncPromise, savePromise]);
    } finally {
      isSyncingRef.current = false;
    }
  }, []);

  // ── beforeunload handler (browser close / refresh) ──────────────────────

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      const pipelineId = usePipelineBuilderStore.getState().currentPipelineId;
      if (!pipelineId) return;

      const componentsStore = usePipelineComponentsStore.getState();
      const hasDirtyComponents = componentsStore.dirty;
      const hasNodes = useWorkspaceStore.getState().nodes.length > 0;

      if (!hasDirtyComponents && !hasNodes) return;

      // Fire-and-forget — beforeunload cannot reliably await async operations.
      // Use sendBeacon or synchronous XHR as a best-effort persistence.
      // For now, trigger the async calls (browser may allow them to complete).
      persistState();

      // Show browser's native "unsaved changes" dialog
      event.preventDefault();
      // Chrome requires returnValue to be set
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [persistState]);

  // ── Next.js route change handler ────────────────────────────────────────

  useEffect(() => {
    // Next.js App Router doesn't expose router events like Pages Router.
    // We intercept navigation by patching the router's push/replace methods
    // and listening for popstate (back/forward navigation).

    const originalPush = router.push;
    const originalReplace = router.replace;

    const wrappedPush: typeof router.push = async (...args) => {
      await persistState();
      return originalPush.apply(router, args);
    };

    const wrappedReplace: typeof router.replace = async (...args) => {
      await persistState();
      return originalReplace.apply(router, args);
    };

    // Patch router methods
    (router as { push: typeof router.push }).push = wrappedPush;
    (router as { replace: typeof router.replace }).replace = wrappedReplace;

    // Handle browser back/forward navigation
    const handlePopState = () => {
      persistState();
    };

    window.addEventListener("popstate", handlePopState);

    return () => {
      // Restore original router methods
      (router as { push: typeof router.push }).push = originalPush;
      (router as { replace: typeof router.replace }).replace = originalReplace;
      window.removeEventListener("popstate", handlePopState);
    };
  }, [router, persistState]);
}
