"use client";

/**
 * Exit Persistence Hook — Ensures all pipeline state is saved when the user
 * navigates away or closes the browser tab.
 *
 * Handles two exit scenarios:
 * 1. Browser tab close / page refresh → beforeunload event
 * 2. Next.js client-side route change → router events
 *
 * On exit, the hook calls saveAllProgress() which:
 *   - Saves drafts (canvas state) for ALL open pipeline tabs
 *   - Batch-syncs accumulated node components for all dirty pipelines
 *
 * Requirements: 4.2, 7.5
 */

import { useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";

import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";

// ── Hook ────────────────────────────────────────────────────────────────────

export function useExitPersistence() {
  const router = useRouter();
  const isSyncingRef = useRef(false);

  /**
   * Core persistence logic — saves all progress for all open pipeline tabs.
   */
  const persistState = useCallback(async () => {
    if (isSyncingRef.current) return;
    isSyncingRef.current = true;

    try {
      const { currentPipelineId, tabs } = usePipelineBuilderStore.getState();
      // Only persist if there are pipeline tabs open
      if (!currentPipelineId && tabs.every((t) => !t.pipelineId)) return;

      await usePipelineBuilderStore.getState().saveAllProgress();
    } finally {
      isSyncingRef.current = false;
    }
  }, []);

  // ── beforeunload handler (browser close / refresh) ──────────────────────

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      const { currentPipelineId } = usePipelineBuilderStore.getState();
      if (!currentPipelineId) return;

      const hasNodes = useWorkspaceStore.getState().nodes.length > 0;
      if (!hasNodes) return;

      // Fire-and-forget — beforeunload cannot reliably await async operations.
      persistState();

      // Show browser's native "unsaved changes" dialog
      event.preventDefault();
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
